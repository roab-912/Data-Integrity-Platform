# P1-4: API Key Authentication - Design Spec

## Goal

Add API key authentication to the data-integrity-platform so that each client gets a unique key, entries are scoped to that key's client_id, and an admin key can access everything and manage client keys.

## Architecture

- API keys are passed via `X-API-Key` header
- Keys are stored hashed (SHA-256) in a `api_keys` table; the raw key is only shown once at creation
- A predefined admin key (env var `ADMIN_API_KEY`) bypasses client scoping and is the only key allowed to create new client keys
- An Express middleware on all `/api/v1/*` routes enforces authentication and attaches `clientId` / `isAdmin` to the request

## Key Format

Keys are prefixed UUIDs: `dip_<uuid-v4>` (e.g., `dip_550e8400-e29b-41d4-a716-446655440000`)

## Database

```sql
CREATE TABLE api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL UNIQUE,
    key_hash CHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- `client_id` is unique: one key per client
- `key_hash` is SHA-256 hex of the raw key (no `0x` prefix, 64 chars)

## Admin Key

- Defined via `ADMIN_API_KEY` environment variable
- Not stored in database
- Recognized directly by the auth middleware
- Grants access to all entries regardless of client_id
- Only key that can call `POST /api/v1/api-keys`

## Middleware Behavior

1. Read `X-API-Key` header
2. If absent -> 401 `{"error": "API key required"}`
3. If matches `ADMIN_API_KEY` env var -> `req.isAdmin = true`, `req.clientId = null`
4. Otherwise -> SHA-256 hash the key, lookup in `api_keys` table
5. If found -> `req.isAdmin = false`, `req.clientId = <client_id from DB>`
6. If not found -> 401 `{"error": "Invalid API key"}`

## Route Scoping

| Route | Admin | Client |
|---|---|---|
| `POST /api/v1/entries` | Creates with body's client_id | Creates only if body's client_id matches key's client_id |
| `GET /api/v1/entries` | All entries | Auto-filtered to own client_id |
| `GET /api/v1/entries/:id` | Any entry | Only own entries |
| `GET /api/v1/entries/:id/proof` | Any proof | Only own proofs |
| `GET /api/v1/entries/proofs/by-client/:client_id` | Any client | Only own client_id |
| `POST /api/v1/api-keys` | Allowed | 403 Forbidden |
| Anchors, verify, health, docs | Open | Open |

## API Key Management Route

`POST /api/v1/api-keys` (admin only):
- Body: `{"client_id": "acme-corp"}`
- Response 201: `{"data": {"client_id": "acme-corp", "api_key": "dip_..."}}`
- If client_id already exists: 409 Conflict

## Config Changes

- Add `ADMIN_API_KEY` to `config.ts` and `docker-compose.yml`
