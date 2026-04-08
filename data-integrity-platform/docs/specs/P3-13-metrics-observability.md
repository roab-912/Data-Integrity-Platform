# P3-13 : Metrics & Observabilite

## Contexte

Les deux services utilisent `console.log` pour le logging. Il n'y a aucune metrique exposee, aucun format de log structure, et aucun moyen de monitorer la sante operationnelle au-dela du health check.

Pour un deploiement on-premise en production, l'operateur a besoin de :
- Metriques exploitables (nombre d'entries, latence, erreurs)
- Logs structures pour l'indexation (ELK, Loki)
- Alertes sur les anomalies (transactions blockchain echouees, TSA injoignable)

## Objectif

Exposer des metriques Prometheus et structurer les logs, sans introduire de dependance lourde (pas de stack d'observabilite incluse, juste les endpoints et formats).

## Metriques Prometheus

### Endpoint

```
GET /metrics    -- Format Prometheus text exposition
```

Expose sur chaque service (API :3000 et anchoring :3001).

### Metriques du service API

| Metrique | Type | Labels | Description |
|----------|------|--------|-------------|
| `dip_http_requests_total` | Counter | `method`, `route`, `status` | Total requetes HTTP |
| `dip_http_request_duration_seconds` | Histogram | `method`, `route` | Latence des requetes |
| `dip_entries_created_total` | Counter | `client_id` | Entries creees |
| `dip_entries_total` | Gauge | `status` | Entries par statut |
| `dip_proofs_generated_total` | Counter | `type` | Preuves generees |
| `dip_verify_requests_total` | Counter | `result` (valid/invalid) | Verifications |
| `dip_rate_limit_rejected_total` | Counter | `route` | Requetes rejetees par rate limit |

### Metriques du service anchoring

| Metrique | Type | Labels | Description |
|----------|------|--------|-------------|
| `dip_anchors_total` | Counter | `layer`, `status` | Ancrages effectues |
| `dip_anchor_entries_count` | Histogram | `layer` | Nombre d'entries par ancrage |
| `dip_anchor_duration_seconds` | Histogram | `layer` | Duree d'un ancrage |
| `dip_blockchain_tx_total` | Counter | `layer`, `chain`, `status` | Transactions blockchain |
| `dip_blockchain_tx_duration_seconds` | Histogram | `layer`, `chain` | Duree de confirmation |
| `dip_blockchain_tx_pending` | Gauge | `layer`, `chain` | Transactions en attente |
| `dip_blockchain_tx_failed` | Gauge | `layer`, `chain` | Transactions echouees |
| `dip_rfc3161_requests_total` | Counter | `status` | Requetes TSA |
| `dip_rfc3161_duration_seconds` | Histogram | - | Latence TSA |
| `dip_webhook_deliveries_total` | Counter | `status` | Livraisons webhook |
| `dip_proof_files_size_bytes` | Histogram | `type` | Taille des fichiers de preuve |

## Implementation

### Library : prom-client

```json
{
  "dependencies": {
    "prom-client": "^15.0.0"
  }
}
```

### Middleware de metriques HTTP

Fichier : `services/api/src/middleware/metrics.ts`

```typescript
import { Registry, Counter, Histogram, collectDefaultMetrics } from "prom-client";

export const register = new Registry();
collectDefaultMetrics({ register });

export const httpRequestsTotal = new Counter({
  name: "dip_http_requests_total",
  help: "Total HTTP requests",
  labelNames: ["method", "route", "status"],
  registers: [register],
});

export const httpRequestDuration = new Histogram({
  name: "dip_http_request_duration_seconds",
  help: "HTTP request duration",
  labelNames: ["method", "route"],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 5],
  registers: [register],
});

export function metricsMiddleware(req: Request, res: Response, next: NextFunction) {
  const end = httpRequestDuration.startTimer({ method: req.method, route: req.route?.path || req.path });
  res.on("finish", () => {
    end();
    httpRequestsTotal.inc({
      method: req.method,
      route: req.route?.path || req.path,
      status: String(res.statusCode),
    });
  });
  next();
}
```

### Endpoint `/metrics`

```typescript
app.get("/metrics", async (_req, res) => {
  res.setHeader("Content-Type", register.contentType);
  res.send(await register.metrics());
});
```

## Logs structures

### Format : JSON (NDJSON)

Remplacer les `console.log` par un logger structure :

```typescript
// services/shared/logger.ts
export function log(level: "info" | "warn" | "error", message: string, meta?: Record<string, unknown>) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    service: process.env.SERVICE_NAME || "unknown",
    ...meta,
  };
  process.stdout.write(JSON.stringify(entry) + "\n");
}
```

### Exemples de logs

```json
{"timestamp":"2026-04-08T14:30:00Z","level":"info","service":"anchoring","message":"L2 anchor completed","anchor_id":"uuid","entries_count":42,"merkle_root":"0x...","duration_ms":230}
{"timestamp":"2026-04-08T14:30:01Z","level":"error","service":"anchoring","message":"Blockchain tx failed","tx_id":"uuid","chain":"polygon","error":"nonce too low","attempts":3}
{"timestamp":"2026-04-08T14:30:02Z","level":"info","service":"api","message":"HTTP request","method":"POST","path":"/api/v1/entries","status":201,"duration_ms":12,"client_id":"acme"}
```

### Integration Docker

Les logs JSON sont naturellement compatibles avec :
- **Docker logs** : `docker compose logs -f api`
- **Loki + Grafana** : scrape des logs containers
- **ELK** : Filebeat collecte les logs JSON
- **CloudWatch / Stackdriver** : format reconnu nativement

## Dashboard Grafana (optionnel)

Un fichier de provisioning Grafana est fourni pour un demarrage rapide :

```
data-integrity-platform/
├── monitoring/                    <-- Nouveau
│   ├── prometheus.yml             -- Config Prometheus
│   ├── grafana/
│   │   └── dashboards/
│   │       └── dip-overview.json  -- Dashboard pre-configure
│   └── docker-compose.monitoring.yml
```

### `docker-compose.monitoring.yml`

```yaml
services:
  prometheus:
    image: prom/prometheus:latest
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml
    ports:
      - "9090:9090"
    networks:
      - internal

  grafana:
    image: grafana/grafana:latest
    volumes:
      - ./monitoring/grafana/dashboards:/var/lib/grafana/dashboards
    ports:
      - "3100:3000"
    networks:
      - internal
```

Usage : `docker compose -f docker-compose.yml -f monitoring/docker-compose.monitoring.yml up`

Le stack de monitoring est **optionnel** et separe du compose principal.

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `METRICS_ENABLED` | Active l'endpoint /metrics | `true` |
| `LOG_FORMAT` | `json` ou `text` | `json` |
| `LOG_LEVEL` | `debug`, `info`, `warn`, `error` | `info` |
| `SERVICE_NAME` | Nom du service dans les logs | auto |

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/middleware/metrics.ts` | **Nouveau** -- metriques HTTP |
| `services/api/src/index.ts` | Middleware metrics + endpoint `/metrics` |
| `services/anchoring/src/metrics.ts` | **Nouveau** -- metriques anchoring |
| `services/anchoring/src/index.ts` | Endpoint `/metrics` |
| `services/anchoring/src/services/anchor.service.ts` | Increment compteurs |
| `services/anchoring/src/blockchain/processor.ts` | Metriques transactions |
| `shared/logger.ts` | **Nouveau** -- logger structure |
| `monitoring/` | **Nouveau** -- stack optionnelle |
| `package.json` (api + anchoring) | Dependance `prom-client` |
