# Référence API

## Authentification

Toutes les routes protégées requièrent un header `X-API-Key`.

| Type | Format | Obtention |
|------|--------|-----------|
| Clé client | `dip_<uuid>` | Créée par l'admin via `POST /api/v1/api-keys` |
| Clé admin | Valeur libre | Variable d'environnement `ADMIN_API_KEY` |

```bash
curl -H "X-API-Key: dip_xxxxxxxx-..." http://localhost:3000/api/v1/entries
```

Les clés clients ont accès uniquement à leurs propres données. La clé admin a accès à tout et est exemptée des quotas.

---

## Rate limiting

| Scope | Limite | Header de réponse |
|-------|--------|-------------------|
| Toutes les routes `/api/v1/*` | 120 req/min (configurable) | `RateLimit-*` |
| `POST /api/v1/verify` | 10 req/min | `RateLimit-*` |

En cas de dépassement : HTTP 429. Attendre la valeur de `RateLimit-Reset`.

---

## Format des réponses

**Succès** : corps enveloppé dans `data`
```json
{ "data": { ... } }
```

**Erreur** : corps avec `error`
```json
{ "error": "Message d'erreur" }
```

---

## Codes HTTP utilisés

| Code | Signification dans ce contexte |
|------|-------------------------------|
| 200 | Succès (GET, DELETE) |
| 201 | Ressource créée (POST) |
| 400 | Validation échouée (corps malformé, paramètre manquant) |
| 401 | Clé API absente ou invalide |
| 402 | Quota mensuel d'écritures épuisé |
| 403 | Opération réservée à l'admin, ou accès à une ressource d'un autre client |
| 404 | Ressource introuvable |
| 409 | Conflit (clé déjà existante, ancrage en cours) |
| 429 | Rate limit dépassé |
| 503 | Base de données indisponible |

---

## Entrées

### `POST /api/v1/entries` — Créer une entrée

**Auth** : clé client ou admin

**Corps** :
```json
{
  "client_id": "acme-corp",
  "payload": { "document": "facture-001", "montant": 1500 },
  "tags": ["financier", "urgent"]
}
```

| Champ | Type | Requis | Contraintes |
|-------|------|--------|-------------|
| `client_id` | string | Oui | Min 1 car. — doit correspondre à la clé utilisée (sauf admin) |
| `payload` | object | Oui | JSON non-null arbitraire |
| `tags` | string[] | Non | Max 20 tags, max 50 car. chacun, dédupliqués en minuscules |

**Réponse 201** :
```json
{
  "data": {
    "id": "f8e7415c-98f9-497d-b75d-86c900e9df62",
    "client_id": "acme-corp",
    "payload": { "document": "facture-001", "montant": 1500 },
    "data_hash": "0x40094f83...",
    "tags": ["financier", "urgent"],
    "sequence_number": 1,
    "created_at": "2026-04-16T07:26:31.821Z",
    "status": "pending",
    "first_anchor_l2_id": null,
    "latest_anchor_l2_id": null
  }
}
```

**Erreur 402** (quota épuisé) :
```json
{ "error": "Quota mensuel d'ecritures depasse : 10000/10000 ecritures utilisees ce mois-ci." }
```

---

### `GET /api/v1/entries` — Lister les entrées

**Auth** : clé client (filtrée sur son `client_id`) ou admin (toutes)

**Query params** :

| Paramètre | Type | Défaut | Description |
|-----------|------|--------|-------------|
| `client_id` | string | — | Filtre par client (admin uniquement) |
| `status` | `pending\|anchored_l2\|anchored_l1` | — | Filtre par statut |
| `tags` | CSV | — | Ex: `financier,urgent` |
| `tags_mode` | `and\|or` | `and` | Tous les tags (AND) ou l'un d'eux (OR) |
| `limit` | int 1-200 | 50 | Nombre de résultats |
| `cursor` | int | — | Curseur de pagination (sequence_number) |
| `order` | `asc\|desc` | `asc` | Tri par `sequence_number` : `asc` = plus anciennes d'abord, `desc` = plus récentes d'abord |

**Réponse 200** :
```json
{
  "data": {
    "entries": [...],
    "next_cursor": 42,
    "has_more": true
  }
}
```

---

### `GET /api/v1/entries/:id` — Consulter une entrée

**Auth** : clé client (propre entrée uniquement) ou admin

**Réponse 200** : objet entrée complet (même format que la création).

---

## Ancrages

Toutes les routes d'ancrage sont **réservées à l'admin**.

### `POST /api/v1/anchors/l2/trigger` — Déclencher l'ancrage L2

Regroupe toutes les entrées `pending` dans un arbre de Merkle et soumet la racine sur la blockchain L2.

**Réponse 200** (ancre créée) :
```json
{
  "data": {
    "anchored": true,
    "anchor": {
      "id": "e669ce04-90cc-4bdf-af42-769e3ff1c998",
      "merkle_root": "0x36cde066...",
      "tree_size": 32,
      "entries_count": 32,
      "chain": "ethereum sepolia",
      "anchored_at": "2026-04-16T07:30:00.000Z",
      "status": "confirmed"
    }
  }
}
```

**Réponse 200** (rien à ancrer) :
```json
{ "data": { "anchored": false, "message": "No pending entries to anchor" } }
```

**Réponse 409** : ancrage L2 déjà en cours.

---

### `POST /api/v1/anchors/l1/trigger` — Déclencher l'ancrage L1

Regroupe toutes les ancres L2 non encore incluses en L1 dans un second arbre de Merkle.

**Réponse 200** :
```json
{
  "data": {
    "anchored": true,
    "anchor": {
      "id": "07533566-a556-4a7a-8b5c-7427b7aabe72",
      "merkle_root": "0x609554d0...",
      "tree_size": 8,
      "l2_anchors_count": 8,
      "chain": "ethereum mainnet",
      "anchored_at": "2026-04-16T03:00:00.000Z",
      "status": "confirmed"
    }
  }
}
```

---

### `GET /api/v1/anchors/l2` — Lister les ancres L2

**Query params** : `limit` (1-200, défaut 50), `cursor` (base64url)

**Réponse 200** :
```json
{
  "data": {
    "anchors": [
      {
        "id": "...",
        "merkle_root": "0x...",
        "tree_size": 32,
        "entries_count": 32,
        "chain": "ethereum sepolia",
        "tx_hash": "0x...",
        "anchored_at": "...",
        "status": "confirmed"
      }
    ],
    "next_cursor": "eyJhdCI6Ii4uLiIsImlkIjoiLi4uIn0",
    "has_more": false
  }
}
```

---

### `GET /api/v1/anchors/l2/:id` — Consulter une ancre L2

**Réponse 200** : objet ancre L2 avec `entries_count`.

---

### `GET /api/v1/anchors/l1` — Lister les ancres L1

Même format que L2, avec `l2_anchors_count` à la place de `entries_count`.

---

### `GET /api/v1/anchors/l1/:id` — Consulter une ancre L1

**Réponse 200** : objet ancre L1 avec `l2_anchors_count`.

---

### `GET /api/v1/anchors/blockchain/status` — Statut blockchain

Retourne l'état des files de transactions par couche.

**Réponse 200** :
```json
{
  "data": {
    "l2": { "pending": 0, "submitted": 1, "confirmed": 42, "failed": 0 },
    "l1": { "pending": 0, "submitted": 0, "confirmed": 5, "failed": 0 }
  }
}
```

---

### `POST /api/v1/anchors/blockchain/retry` — Relancer les transactions échouées

**Query params** : `layer` (`l2` ou `l1`, optionnel — toutes les couches si absent)

**Réponse 200** :
```json
{ "data": { "retried": 3 } }
```

---

## Preuves

### `POST /api/v1/proofs/generate` — Demander la génération d'une preuve

**Auth** : clé client (propre `client_id`) ou admin

Au moins un filtre est requis.

**Corps** :
```json
{
  "client_id": "acme-corp",
  "from": "2026-01-01T00:00:00.000Z",
  "to": "2026-12-31T23:59:59.999Z",
  "tags": ["financier"],
  "tags_mode": "and"
}
```

| Champ | Type | Description |
|-------|------|-------------|
| `client_id` | string | Requis pour l'admin, auto-rempli pour le client |
| `from` | ISO 8601 | Date de début |
| `to` | ISO 8601 | Date de fin (≥ from) |
| `tags` | string[] | Filtre par tags |
| `tags_mode` | `and\|or` | Mode de filtrage des tags |
| `entry_ids` | UUID[] | Sélection d'entrées spécifiques |

**Réponse 201** :
```json
{
  "data": {
    "job_id": "d4e5f6a7-...",
    "status": "pending",
    "created_at": "2026-04-16T07:31:00.000Z",
    "filters": { "from": "...", "to": "..." }
  }
}
```

---

### `GET /api/v1/proofs/jobs` — Lister les jobs de preuve

**Auth** : clé client (propres jobs) ou admin

**Query params** : `client_id` (admin), `status`, `limit` (1-100, défaut 20), `cursor` (UUID)

**Réponse 200** :
```json
{
  "data": {
    "jobs": [
      {
        "job_id": "d4e5f6a7-...",
        "client_id": "acme-corp",
        "status": "ready",
        "filters": {...},
        "entries_count": 42,
        "file_size_bytes": 18432,
        "file_hash": "0x...",
        "created_at": "...",
        "completed_at": "..."
      }
    ],
    "next_cursor": "...",
    "has_more": false
  }
}
```

---

### `GET /api/v1/proofs/jobs/:id` — Consulter un job

**Auth** : clé client (propre job) ou admin

**Réponse 200** : objet job complet avec `error` si `status=failed`.

---

### `GET /api/v1/proofs/jobs/:id/download` — Télécharger la preuve

**Auth** : clé client (propre job, `status=ready`) ou admin

**Réponse 200** :
```
Content-Type: application/json
Content-Disposition: attachment; filename="proof_acme-corp_<id>.json"
```

**Erreur 409** : job non encore prêt (`status != ready`).

---

## Vérification

### `POST /api/v1/verify` — Vérifier une preuve

**Auth** : aucune — route publique

**Limit** : 10 req/min, fichier max 50 Mo.

**Corps** : fichier JSON de preuve (body direct ou champ `data`)

**Réponse 200** :
```json
{
  "data": {
    "valid": true,
    "type": "client_proof",
    "client_id": "acme-corp",
    "entries_total": 42,
    "entries_verified": 42,
    "l2_anchors_verified": 3,
    "l1_anchors_verified": 1,
    "blockchain_verified": true,
    "integrity_errors": []
  }
}
```

| Champ | Description |
|-------|-------------|
| `valid` | `true` si toutes les vérifications passent |
| `blockchain_verified` | `true` = racine confirmée on-chain, `false` = non trouvée, `null` = service inaccessible |
| `integrity_errors` | Liste des entrées ou ancres qui échouent à la vérification |

---

## Gestion des clés API

Toutes les routes sont **réservées à l'admin**.

### `POST /api/v1/api-keys` — Créer une clé

**Corps** :
```json
{
  "client_id": "acme-corp",
  "monthly_write_limit": 10000
}
```

| Champ | Type | Requis | Défaut |
|-------|------|--------|--------|
| `client_id` | string | Oui | — |
| `monthly_write_limit` | int positif | Non | 10000 |

**Réponse 201** :
```json
{
  "data": {
    "client_id": "acme-corp",
    "api_key": "dip_xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "monthly_write_limit": 10000
  }
}
```

> La clé brute (`api_key`) est affichée **une seule fois** à la création. Elle n'est jamais stockée en clair.

---

### `GET /api/v1/api-keys` — Lister les clés

**Query params** : `limit` (1-200, défaut 50), `cursor` (ISO 8601)

**Réponse 200** :
```json
{
  "data": {
    "keys": [
      {
        "client_id": "acme-corp",
        "created_at": "2026-04-16T07:00:00.000Z",
        "last_used_at": "2026-04-16T07:26:31.000Z",
        "monthly_write_limit": 10000,
        "writes_this_month": 342
      }
    ],
    "next_cursor": null,
    "has_more": false
  }
}
```

---

### `DELETE /api/v1/api-keys/:client_id` — Révoquer une clé

**Réponse 200** :
```json
{ "data": { "message": "Cle API supprimee", "client_id": "acme-corp" } }
```

La suppression efface également l'historique d'usage (`api_key_usage`) via `ON DELETE CASCADE`.

---

## Documentation intégrée

| URL | Contenu | Auth |
|-----|---------|------|
| `GET /docs/api` | Swagger UI interactif | Aucune |
| `GET /openapi.json` | Spécification OpenAPI 3.0 | Aucune |
| `GET /docs/algorithm` | Spécification algorithmique formelle | Aucune |
| `GET /health` | Statut de l'API et de la base de données | Aucune |
