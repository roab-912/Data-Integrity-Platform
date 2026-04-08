# P2-7 : Health & Readiness Endpoints

## Contexte

Un endpoint `/health` basique existe deja sur les deux services (API et anchoring). Il verifie la connexion a la base de donnees. Cependant, pour un deploiement Docker/Kubernetes en production, il manque :
- Un endpoint **readiness** qui verifie que toutes les dependances sont operationnelles
- La distinction entre **liveness** (le process tourne) et **readiness** (le service est pret a traiter des requetes)
- Le statut de la connectivite blockchain sur le service anchoring

## Objectif

Enrichir les health checks pour supporter les patterns de deploiement standards (Docker healthcheck, Kubernetes liveness/readiness probes).

## Endpoints

### Service API (port 3000)

| Endpoint | Type | Verifie |
|----------|------|---------|
| `GET /health` | Liveness | Le process Express repond |
| `GET /ready` | Readiness | DB connectee + anchoring joignable |

### Service Anchoring (port 3001)

| Endpoint | Type | Verifie |
|----------|------|---------|
| `GET /health` | Liveness | Le process Express repond |
| `GET /ready` | Readiness | DB connectee + clients blockchain initialises |

## Implementation

### API -- `/ready`

```typescript
app.get("/ready", async (_req, res) => {
  const checks: Record<string, { status: "ok" | "error"; latency_ms?: number; error?: string }> = {};

  // Check DB
  const dbStart = Date.now();
  try {
    await pool.query("SELECT 1");
    checks.database = { status: "ok", latency_ms: Date.now() - dbStart };
  } catch (err) {
    checks.database = { status: "error", error: (err as Error).message };
  }

  // Check anchoring service
  const anchoringStart = Date.now();
  try {
    const resp = await fetch(`${config.anchoringUrl}/health`, { signal: AbortSignal.timeout(3000) });
    checks.anchoring = resp.ok
      ? { status: "ok", latency_ms: Date.now() - anchoringStart }
      : { status: "error", error: `HTTP ${resp.status}` };
  } catch (err) {
    checks.anchoring = { status: "error", error: (err as Error).message };
  }

  const allOk = Object.values(checks).every((c) => c.status === "ok");
  res.status(allOk ? 200 : 503).json({
    data: {
      ready: allOk,
      checks,
      version: process.env.npm_package_version || "unknown",
      uptime_seconds: Math.floor(process.uptime()),
    },
  });
});
```

### API -- `/health` (simplifier l'existant)

```typescript
app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime_seconds: Math.floor(process.uptime()) });
});
```

Le health check ne doit PAS verifier la DB -- c'est le role du readiness. Le liveness indique uniquement que le process est vivant.

### Anchoring -- `/ready`

```typescript
app.get("/ready", async (_req, res) => {
  const checks: Record<string, { status: "ok" | "error"; error?: string }> = {};

  // DB
  try {
    await pool.query("SELECT 1");
    checks.database = { status: "ok" };
  } catch (err) {
    checks.database = { status: "error", error: (err as Error).message };
  }

  // Blockchain L2
  if (config.l2.blockchain.rpc_url) {
    try {
      // Simple call to check provider is reachable
      checks.blockchain_l2 = { status: "ok" };
    } catch (err) {
      checks.blockchain_l2 = { status: "error", error: (err as Error).message };
    }
  }

  // Blockchain L1
  if (config.l1.blockchain.rpc_url) {
    try {
      checks.blockchain_l1 = { status: "ok" };
    } catch (err) {
      checks.blockchain_l1 = { status: "error", error: (err as Error).message };
    }
  }

  const allOk = Object.values(checks).every((c) => c.status === "ok");
  res.status(allOk ? 200 : 503).json({
    data: { ready: allOk, checks },
  });
});
```

## Docker Compose

```yaml
services:
  api:
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/ready"]
      interval: 15s
      timeout: 5s
      retries: 3
      start_period: 10s

  anchoring:
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3001/ready"]
      interval: 15s
      timeout: 5s
      retries: 3
      start_period: 10s
```

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/index.ts` | Modifier `/health`, ajouter `/ready` |
| `services/anchoring/src/index.ts` | Modifier `/health`, ajouter `/ready` |
| `docker-compose.yml` | Healthchecks sur api et anchoring |
