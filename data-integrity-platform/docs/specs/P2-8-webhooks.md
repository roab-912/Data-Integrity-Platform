# P2-8 : Webhooks (notifications asynchrones)

## Contexte

Actuellement, un client qui soumet des entrees n'a aucun moyen d'etre notifie quand l'ancrage est termine. Il doit interroger l'API periodiquement (polling) pour decouvrir le changement de statut. C'est inefficace et introduit un delai entre l'ancrage et la prise de connaissance.

## Objectif

Permettre aux clients d'enregistrer des URLs de callback (webhooks) pour etre notifies automatiquement lors d'evenements cles : ancrage L2 confirme, ancrage L1 confirme, transaction blockchain confirmee.

## Modele de donnees

### Table `webhooks`

```sql
CREATE TABLE webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    url TEXT NOT NULL,
    events TEXT[] NOT NULL,
    secret CHAR(64) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhooks_client_id ON webhooks(client_id);
CREATE INDEX idx_webhooks_events ON webhooks USING GIN(events);
```

### Table `webhook_deliveries`

```sql
CREATE TABLE webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    webhook_id UUID NOT NULL REFERENCES webhooks(id),
    event VARCHAR(50) NOT NULL,
    payload JSONB NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'delivered', 'failed')),
    attempts INT NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ,
    last_status_code INT,
    last_error TEXT,
    next_retry_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_webhook_deliveries_status ON webhook_deliveries(status, next_retry_at);
CREATE INDEX idx_webhook_deliveries_webhook ON webhook_deliveries(webhook_id);
```

## Evenements

| Evenement | Declencheur | Payload |
|-----------|------------|---------|
| `anchor.l2.completed` | Fin de `performAnchorL2()` | anchor_id, merkle_root, entries_count, entries_ids |
| `anchor.l1.completed` | Fin de `performAnchorL1()` | anchor_id, merkle_root, l2_anchors_count |
| `blockchain.tx.confirmed` | Transaction confirmee on-chain | layer, anchor_id, tx_hash, block_number |
| `blockchain.tx.failed` | Transaction echouee apres retries | layer, anchor_id, error |

## Format de livraison

```
POST {webhook_url}
Content-Type: application/json
X-Webhook-Id: {delivery_id}
X-Webhook-Event: anchor.l2.completed
X-Webhook-Signature: sha256={hmac_hex}
X-Webhook-Timestamp: 1712584800

{
  "event": "anchor.l2.completed",
  "timestamp": "2026-04-08T14:30:00Z",
  "data": {
    "anchor_id": "uuid",
    "merkle_root": "0x...",
    "entries_count": 42,
    "entry_ids": ["uuid1", "uuid2", ...]
  }
}
```

### Signature HMAC

La signature permet au client de verifier l'authenticite du webhook :

```typescript
const payload = `${timestamp}.${JSON.stringify(body)}`;
const signature = createHmac("sha256", webhook.secret).update(payload).digest("hex");
// Header: X-Webhook-Signature: sha256={signature}
```

## Implementation

### Service de dispatch

Fichier : `services/anchoring/src/services/webhook.service.ts`

```typescript
export class WebhookDispatcher {
  /**
   * Enqueue un evenement pour tous les webhooks concernes.
   */
  async dispatch(event: string, clientIds: string[], data: Record<string, unknown>): Promise<void> {
    // 1. Trouver tous les webhooks actifs pour ces clients et cet evenement
    const webhooks = await pool.query(
      `SELECT id, client_id, url, secret
       FROM webhooks
       WHERE active = TRUE AND client_id = ANY($1) AND $2 = ANY(events)`,
      [clientIds, event],
    );

    // 2. Creer une livraison pour chaque webhook
    for (const wh of webhooks.rows) {
      await pool.query(
        `INSERT INTO webhook_deliveries (webhook_id, event, payload)
         VALUES ($1, $2, $3)`,
        [wh.id, event, JSON.stringify({ event, data })],
      );
    }
  }

  /**
   * Worker de livraison : tourne en boucle, traite les deliveries pending.
   */
  async processDeliveries(): Promise<void> {
    const pending = await pool.query(
      `SELECT d.*, w.url, w.secret
       FROM webhook_deliveries d
       JOIN webhooks w ON w.id = d.webhook_id
       WHERE d.status = 'pending'
         AND (d.next_retry_at IS NULL OR d.next_retry_at <= NOW())
       ORDER BY d.created_at ASC
       LIMIT 50
       FOR UPDATE SKIP LOCKED`,
    );

    for (const delivery of pending.rows) {
      await this.deliver(delivery);
    }
  }

  private async deliver(delivery: WebhookDelivery): Promise<void> {
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.parse(delivery.payload);
    body.timestamp = new Date().toISOString();

    const signaturePayload = `${timestamp}.${JSON.stringify(body)}`;
    const signature = createHmac("sha256", delivery.secret)
      .update(signaturePayload)
      .digest("hex");

    try {
      const resp = await fetch(delivery.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Webhook-Id": delivery.id,
          "X-Webhook-Event": delivery.event,
          "X-Webhook-Signature": `sha256=${signature}`,
          "X-Webhook-Timestamp": String(timestamp),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });

      if (resp.ok) {
        await this.markDelivered(delivery.id, resp.status);
      } else {
        await this.markRetry(delivery.id, resp.status, `HTTP ${resp.status}`);
      }
    } catch (err) {
      await this.markRetry(delivery.id, null, (err as Error).message);
    }
  }
}
```

### Strategie de retry

| Tentative | Delai |
|-----------|-------|
| 1 | Immediat |
| 2 | 1 min |
| 3 | 5 min |
| 4 | 30 min |
| 5 | 2 heures |

Apres 5 tentatives echouees, le statut passe a `failed`. Le webhook est desactive apres 10 deliveries `failed` consecutives.

### Integration dans le flux d'ancrage

```typescript
// anchor.service.ts -- performAnchorL2()
// Apres le COMMIT :
const clientIds = [...new Set(entries.map((e) => e.client_id))];
await webhookDispatcher.dispatch("anchor.l2.completed", clientIds, {
  anchor_id: anchorId,
  merkle_root: anchor.merkle_root,
  entries_count: entries.length,
  entry_ids: entries.map((e) => e.id),
});
```

Note : le dispatch des webhooks se fait **apres** le commit de la transaction, pas dedans. Si le dispatch echoue, l'ancrage n'est pas impacte.

## API de gestion des webhooks

Routes : `services/api/src/routes/webhooks.ts`

```
POST   /api/v1/webhooks           -- Enregistrer un webhook (scope: write)
GET    /api/v1/webhooks           -- Lister ses webhooks (scope: read)
GET    /api/v1/webhooks/:id       -- Detail d'un webhook (scope: read)
PATCH  /api/v1/webhooks/:id       -- Modifier (url, events, active) (scope: write)
DELETE /api/v1/webhooks/:id       -- Supprimer (scope: write)
GET    /api/v1/webhooks/:id/deliveries -- Historique des livraisons (scope: read)
```

### Creation

```json
// POST /api/v1/webhooks
{
  "url": "https://acme.com/webhooks/integrity",
  "events": ["anchor.l2.completed", "anchor.l1.completed"]
}

// Response (201)
{
  "data": {
    "id": "uuid",
    "url": "https://acme.com/webhooks/integrity",
    "events": ["anchor.l2.completed", "anchor.l1.completed"],
    "secret": "whsec_a1b2c3d4...",
    "active": true
  }
}
```

Le `secret` n'est affiche qu'a la creation.

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `WEBHOOK_ENABLED` | Active le systeme de webhooks | `true` |
| `WEBHOOK_PROCESSOR_INTERVAL` | Intervalle du worker (ms) | `5000` |
| `WEBHOOK_MAX_RETRIES` | Nombre max de tentatives | `5` |
| `WEBHOOK_TIMEOUT_MS` | Timeout HTTP par livraison | `10000` |

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/services/webhook.service.ts` | **Nouveau** -- dispatcher + worker |
| `services/anchoring/src/services/anchor.service.ts` | Dispatch apres ancrage |
| `services/anchoring/src/index.ts` | Demarrage du worker webhook |
| `services/api/src/routes/webhooks.ts` | **Nouveau** -- CRUD webhooks |
| `services/api/src/index.ts` | Branchement routes webhooks |
| `services/db/init/07-webhooks.sql` | **Nouveau** -- tables webhooks |
| `docker-compose.yml` | Env vars webhook |
