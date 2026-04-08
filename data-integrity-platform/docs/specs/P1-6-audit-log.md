# P1-6 : Audit Log

## Contexte

Il n'y a aucune tracabilite des actions effectuees sur la plateforme. En cas d'incident ou d'audit de conformite, il est impossible de savoir qui a cree une entree, declenche un ancrage ou telecharge une preuve.

## Objectif

Logger chaque action significative dans une table append-only `audit_logs`, avec l'identite de l'appelant, l'action effectuee, et les metadonnees pertinentes.

## Modele de donnees

```sql
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    api_key_id UUID,
    client_id VARCHAR(255),
    action VARCHAR(50) NOT NULL,
    resource_type VARCHAR(30) NOT NULL,
    resource_id VARCHAR(255),
    ip_address INET,
    user_agent TEXT,
    status_code INT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);
CREATE INDEX idx_audit_logs_client_id ON audit_logs(client_id, timestamp);
CREATE INDEX idx_audit_logs_action ON audit_logs(action, timestamp);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);

-- Append-only : pas d'UPDATE ni DELETE
CREATE TRIGGER audit_logs_append_only
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_mutation();
```

## Actions tracees

| Action | Resource Type | Description |
|--------|--------------|-------------|
| `entry.create` | `entry` | Creation d'une entree |
| `entry.read` | `entry` | Consultation d'une entree |
| `entry.list` | `entry` | Listing des entrees |
| `entry.proof` | `proof` | Consultation/telechargement d'une preuve |
| `entry.proof.batch` | `proof` | Telechargement preuves par client |
| `anchor.trigger.l2` | `anchor_l2` | Declenchement ancrage L2 |
| `anchor.trigger.l1` | `anchor_l1` | Declenchement ancrage L1 |
| `anchor.list.l2` | `anchor_l2` | Listing ancrages L2 |
| `anchor.list.l1` | `anchor_l1` | Listing ancrages L1 |
| `anchor.proof.l2` | `proof` | Telechargement preuve L2 |
| `anchor.proof.l1` | `proof` | Telechargement preuve L1 |
| `verify` | `proof` | Verification d'une preuve |
| `apikey.create` | `api_key` | Creation d'une cle API |
| `apikey.revoke` | `api_key` | Revocation d'une cle API |
| `apikey.list` | `api_key` | Listing des cles API |
| `blockchain.retry` | `blockchain_tx` | Retry de transactions echouees |

## Implementation

### Middleware d'audit

Fichier : `services/api/src/middleware/audit.ts`

```typescript
import { pool } from "../db/client";
import type { Request, Response, NextFunction } from "express";

interface AuditEntry {
  action: string;
  resource_type: string;
  resource_id?: string;
  metadata?: Record<string, unknown>;
}

export function audit(entry: AuditEntry | ((req: Request, res: Response) => AuditEntry)) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Hook into response finish to capture status code
    const originalEnd = res.end;
    res.end = function (...args: Parameters<typeof originalEnd>) {
      const resolved = typeof entry === "function" ? entry(req, res) : entry;

      // Fire-and-forget audit log insertion
      pool.query(
        `INSERT INTO audit_logs (api_key_id, client_id, action, resource_type, resource_id, ip_address, user_agent, status_code, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          req.auth?.apiKeyId || null,
          req.auth?.clientId || null,
          resolved.action,
          resolved.resource_type,
          resolved.resource_id || null,
          req.ip,
          req.headers["user-agent"] || null,
          res.statusCode,
          JSON.stringify(resolved.metadata || {}),
        ],
      ).catch((err) => console.error("Audit log failed:", err));

      return originalEnd.apply(res, args);
    } as typeof originalEnd;

    next();
  };
}
```

### Application aux routes

```typescript
// Exemple sur entries
router.post(
  "/",
  requireAuth("write"),
  rateLimit({ windowMs: 60_000, maxRequests: 100 }),
  audit((req, res) => ({
    action: "entry.create",
    resource_type: "entry",
    metadata: { tags: req.body.tags },
  })),
  async (req, res, next) => { ... },
);

router.get(
  "/:id/proof",
  requireAuth("read"),
  audit((req) => ({
    action: "entry.proof",
    resource_type: "proof",
    resource_id: req.params.id,
    metadata: { download: req.query.download === "true" },
  })),
  async (req, res, next) => { ... },
);
```

## API de consultation des logs

Route : `GET /api/v1/admin/audit-logs` (scope: `admin`)

```typescript
const querySchema = z.object({
  client_id: z.string().optional(),
  action: z.string().optional(),
  resource_type: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  cursor: z.string().uuid().optional(),
});
```

Reponse :
```json
{
  "data": {
    "logs": [
      {
        "id": "uuid",
        "timestamp": "2026-04-08T14:30:00Z",
        "client_id": "acme-corp",
        "action": "entry.create",
        "resource_type": "entry",
        "resource_id": "uuid",
        "ip_address": "10.0.1.15",
        "status_code": 201,
        "metadata": { "tags": ["invoice"] }
      }
    ],
    "next_cursor": "uuid"
  }
}
```

## Retention des logs

Les audit logs sont conserves indefiniment par defaut. Une politique de retention peut etre ajoutee plus tard (P3-11).

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AUDIT_ENABLED` | Active/desactive l'audit log | `true` |
| `AUDIT_LOG_BODY` | Inclure le body dans metadata (dev) | `false` |

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/middleware/audit.ts` | **Nouveau** -- middleware d'audit |
| `services/api/src/routes/admin.ts` | Route `GET /admin/audit-logs` |
| `services/api/src/routes/entries.ts` | Ajout `audit()` sur chaque route |
| `services/api/src/routes/anchors.ts` | Ajout `audit()` sur chaque route |
| `services/api/src/routes/verify.ts` | Ajout `audit()` |
| `services/db/init/06-audit-log.sql` | **Nouveau** -- table + trigger |
