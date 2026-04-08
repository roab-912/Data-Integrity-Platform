# P1-4 : Authentification API (API keys)

## Contexte

Actuellement, l'API est ouverte sans aucune authentification. Toute personne ayant acces au port 3000 peut creer des entrees, declencher des ancrages et telecharger des preuves. C'est acceptable en developpement mais inacceptable pour un deploiement on-premise ou SaaS.

## Objectif

Implementer un systeme d'authentification par cles API avec gestion des scopes et association au `client_id`, de sorte que :
1. Chaque appel API requiert une cle valide
2. Chaque cle est liee a un `client_id` (isolation des donnees)
3. Les permissions sont controlees par scopes
4. Les cles peuvent expirer et etre revoquees

## Modele de donnees

### Table `api_keys`

```sql
CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    key_hash CHAR(64) NOT NULL UNIQUE,
    key_prefix CHAR(8) NOT NULL,
    client_id VARCHAR(255) NOT NULL,
    scopes TEXT[] NOT NULL DEFAULT '{read}',
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by VARCHAR(255) NOT NULL DEFAULT 'system'
);

CREATE INDEX idx_api_keys_key_hash ON api_keys(key_hash);
CREATE INDEX idx_api_keys_client_id ON api_keys(client_id);
```

### Format de la cle

```
dip_live_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
└──┘ └──┘ └──────────────────────────────────┘
prefix env           random (32 bytes hex)
```

- `dip_` : prefixe de l'application (Data Integrity Platform)
- `live_` / `test_` : environnement
- 32 bytes aleatoires encodes en hex (64 chars)

Seul le **hash SHA-256** de la cle est stocke en base. La cle en clair n'est affichee qu'une fois a la creation.

### Scopes

| Scope | Permissions |
|-------|------------|
| `read` | Lister entries, consulter ancres, telecharger preuves |
| `write` | Creer des entries |
| `anchor` | Declencher les ancrages L2/L1, retry |
| `admin` | Gerer les cles API, voir les stats |

## Middleware d'authentification

Fichier : `services/api/src/middleware/auth.ts`

```typescript
import { createHash } from "crypto";
import type { Request, Response, NextFunction } from "express";

export interface AuthContext {
  apiKeyId: string;
  clientId: string;
  scopes: string[];
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export function requireAuth(...requiredScopes: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ error: "Missing or invalid Authorization header" });
      return;
    }

    const apiKey = authHeader.slice(7);
    const keyHash = createHash("sha256").update(apiKey).digest("hex");

    // Lookup key in database
    const result = await pool.query(
      `SELECT id, client_id, scopes, expires_at, revoked_at
       FROM api_keys
       WHERE key_hash = $1`,
      [keyHash],
    );

    if (result.rows.length === 0) {
      res.status(401).json({ error: "Invalid API key" });
      return;
    }

    const key = result.rows[0];

    if (key.revoked_at) {
      res.status(401).json({ error: "API key has been revoked" });
      return;
    }

    if (key.expires_at && new Date(key.expires_at) < new Date()) {
      res.status(401).json({ error: "API key has expired" });
      return;
    }

    // Check scopes
    const hasScopes = requiredScopes.every((s) => key.scopes.includes(s));
    if (!hasScopes) {
      res.status(403).json({ error: "Insufficient permissions" });
      return;
    }

    // Update last_used_at (fire-and-forget)
    pool.query(
      "UPDATE api_keys SET last_used_at = NOW() WHERE id = $1",
      [key.id],
    ).catch(() => {});

    req.auth = {
      apiKeyId: key.id,
      clientId: key.client_id,
      scopes: key.scopes,
    };

    next();
  };
}
```

### Application aux routes

```typescript
// Lecture seule
app.use("/api/v1/entries", requireAuth("read"), entriesRouter);
// La creation d'entree necessite "write"
router.post("/", requireAuth("write"), async (req, res, next) => { ... });
// Ancrages
app.use("/api/v1/anchors", requireAuth("read"), anchorsRouter);
router.post("/l2/trigger", requireAuth("anchor"), ...);
router.post("/l1/trigger", requireAuth("anchor"), ...);
// Verification : scope "read" suffit
app.use("/api/v1/verify", requireAuth("read"), verifyRouter);
```

### Isolation par client_id

Quand un appel est authentifie, le `client_id` de la cle API est utilise pour filtrer les donnees :
- `POST /entries` : le `client_id` du body est **ignore** -- c'est celui de la cle qui est utilise
- `GET /entries` : seules les entrees du `client_id` de la cle sont retournees
- `GET /entries/:id/proof` : verifie que l'entree appartient au `client_id` de la cle

Pour les scopes `admin`, pas de filtrage par client_id (acces global).

## Routes d'administration des cles

Fichier : `services/api/src/routes/admin.ts`

```
POST   /api/v1/admin/api-keys          -- Creer une cle (scope: admin)
GET    /api/v1/admin/api-keys          -- Lister les cles (scope: admin)
DELETE /api/v1/admin/api-keys/:id      -- Revoquer une cle (scope: admin)
```

### Creation d'une cle

```json
// POST /api/v1/admin/api-keys
{
  "name": "Backend production",
  "client_id": "acme-corp",
  "scopes": ["read", "write"],
  "expires_in_days": 365
}

// Response (200) -- la cle en clair n'apparait qu'ici
{
  "data": {
    "id": "uuid",
    "name": "Backend production",
    "api_key": "dip_live_a1b2c3d4...",
    "key_prefix": "dip_live",
    "client_id": "acme-corp",
    "scopes": ["read", "write"],
    "expires_at": "2027-04-08T00:00:00Z"
  }
}
```

## Bootstrap : cle initiale

Au premier demarrage (table `api_keys` vide), une cle admin est generee automatiquement et affichee dans les logs :

```
[SETUP] No API keys found. Generating initial admin key...
[SETUP] Admin API key: dip_live_xxxx... (store this securely, it won't be shown again)
```

Ou bien, une variable d'environnement `INITIAL_ADMIN_KEY` permet de definir la cle admin au deploiement.

## Mode dev : bypass optionnel

En `NODE_ENV=development`, si `AUTH_DISABLED=true`, le middleware est desactive. Le `client_id` du body est utilise tel quel.

```typescript
if (config.nodeEnv === "development" && config.authDisabled) {
  // Skip auth, use client_id from body/query
  req.auth = { apiKeyId: "dev", clientId: "dev", scopes: ["read", "write", "anchor", "admin"] };
  return next();
}
```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `AUTH_DISABLED` | Desactive l'auth (dev only) | `false` |
| `INITIAL_ADMIN_KEY` | Cle admin predefinie au deploiement | - |

## Cache des cles

Pour eviter un SELECT a chaque requete, un cache en memoire (Map + TTL de 60s) est utilise. En cas de revocation, le cache est invalide au prochain TTL.

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/middleware/auth.ts` | **Nouveau** -- middleware d'authentification |
| `services/api/src/routes/admin.ts` | **Nouveau** -- CRUD cles API |
| `services/api/src/index.ts` | Branchement middleware + routes admin |
| `services/api/src/routes/entries.ts` | Utilisation de `req.auth.clientId` |
| `services/api/src/routes/anchors.ts` | Scopes anchor |
| `services/api/src/services/entry.service.ts` | Filtrage par client_id |
| `services/api/src/config.ts` | `authDisabled`, `initialAdminKey` |
| `services/db/init/05-api-keys.sql` | **Nouveau** -- table `api_keys` |
| `docker-compose.yml` | Env vars auth |
