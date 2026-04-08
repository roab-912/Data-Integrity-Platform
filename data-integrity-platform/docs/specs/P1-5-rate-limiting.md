# P1-5 : Rate Limiting

## Contexte

Sans rate limiting, une seule cle API peut saturer la base de donnees en ecrivant des milliers d'entries par seconde, ou abuser des endpoints d'ancrage/verification qui sont couteux en ressources.

## Objectif

Implementer un rate limiting par cle API, configurable par scope/endpoint, pour proteger l'instance contre les abus intentionnels ou accidentels.

## Strategie

### Limites par defaut

| Endpoint | Limite | Fenetre |
|----------|--------|---------|
| `POST /entries` (write) | 100 req | 1 minute |
| `GET /entries`, `GET /entries/:id` (read) | 300 req | 1 minute |
| `POST /anchors/l2/trigger` | 10 req | 1 heure |
| `POST /anchors/l1/trigger` | 5 req | 1 heure |
| `POST /verify` | 60 req | 1 minute |
| `GET /entries/:id/proof` | 60 req | 1 minute |
| `POST /admin/*` | 30 req | 1 minute |

### Algorithme : Sliding Window Counter

Utilise un compteur en memoire avec fenetre glissante. Simple, efficace, sans dependance externe (pas besoin de Redis pour le on-premise).

## Implementation

### Middleware

Fichier : `services/api/src/middleware/rate-limit.ts`

```typescript
interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
}

interface RateLimitEntry {
  count: number;
  windowStart: number;
}

const store = new Map<string, RateLimitEntry>();

export function rateLimit(config: RateLimitConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    // Cle : apiKeyId + route pattern
    const key = `${req.auth?.apiKeyId || req.ip}:${req.route?.path || req.path}`;
    const now = Date.now();
    const entry = store.get(key);

    if (!entry || now - entry.windowStart > config.windowMs) {
      store.set(key, { count: 1, windowStart: now });
      setRateLimitHeaders(res, config.maxRequests, config.maxRequests - 1, config.windowMs);
      return next();
    }

    entry.count++;

    if (entry.count > config.maxRequests) {
      const retryAfter = Math.ceil((entry.windowStart + config.windowMs - now) / 1000);
      res.setHeader("Retry-After", retryAfter);
      setRateLimitHeaders(res, config.maxRequests, 0, config.windowMs);
      res.status(429).json({
        error: "Too many requests",
        retry_after_seconds: retryAfter,
      });
      return;
    }

    setRateLimitHeaders(res, config.maxRequests, config.maxRequests - entry.count, config.windowMs);
    next();
  };
}

function setRateLimitHeaders(res: Response, limit: number, remaining: number, windowMs: number) {
  res.setHeader("X-RateLimit-Limit", limit);
  res.setHeader("X-RateLimit-Remaining", Math.max(0, remaining));
  res.setHeader("X-RateLimit-Reset", Math.ceil((Date.now() + windowMs) / 1000));
}
```

### Nettoyage periodique du store

Un `setInterval` (toutes les 5 minutes) purge les entrees expirees pour eviter les fuites memoire.

### Application aux routes

```typescript
// entries
router.post("/", requireAuth("write"), rateLimit({ windowMs: 60_000, maxRequests: 100 }), ...);
router.get("/", requireAuth("read"), rateLimit({ windowMs: 60_000, maxRequests: 300 }), ...);

// anchors triggers
router.post("/l2/trigger", requireAuth("anchor"), rateLimit({ windowMs: 3_600_000, maxRequests: 10 }), ...);
```

## Configuration

Les limites sont configurables via variables d'environnement :

| Variable | Description | Default |
|----------|-------------|---------|
| `RATE_LIMIT_WRITE` | Max writes/min | `100` |
| `RATE_LIMIT_READ` | Max reads/min | `300` |
| `RATE_LIMIT_ANCHOR` | Max anchor triggers/heure | `10` |
| `RATE_LIMIT_VERIFY` | Max verify/min | `60` |
| `RATE_LIMIT_DISABLED` | Desactive le rate limit (dev) | `false` |

## Headers de reponse

Chaque reponse inclut les headers standards :

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 87
X-RateLimit-Reset: 1712584800
```

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/middleware/rate-limit.ts` | **Nouveau** -- middleware rate limiting |
| `services/api/src/index.ts` | Branchement du middleware |
| `services/api/src/routes/entries.ts` | Application par route |
| `services/api/src/routes/anchors.ts` | Application par route |
| `services/api/src/routes/verify.ts` | Application par route |
| `services/api/src/config.ts` | Config rate limits |
