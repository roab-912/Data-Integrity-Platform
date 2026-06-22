# Journalisation (logs)

Système de log unifié pour les trois services (`api`, `anchoring`, `web`), conçu
pour répondre à la question « **qu'est-ce qui n'a pas marché, et à quel moment
exactement ?** ».

## Format

Chaque ligne de fichier suit le standard **heure en tête** :

```
2026-06-22T11:07:51.743Z ERROR [api] écriture échouée (services/entry.service.js:62) {"err":{"type":"Error","message":"connexion DB perdue","stack":"Error: ...\n at ..."},"clientId":"usr_x"}
```

| Champ | Exemple | Rôle |
|-------|---------|------|
| Horodatage ISO | `2026-06-22T11:07:51.743Z` | quand, à la milliseconde |
| Niveau | `ERROR` | `TRACE/DEBUG/INFO/WARN/ERROR/FATAL` |
| Service | `[api]` | `api`, `anchoring` ou `web` |
| Message | `écriture échouée` | description |
| Emplacement | `(services/entry.service.js:62)` | **portion de code** (fichier:ligne) |
| Contexte | `{"err":{...},"clientId":...}` | champs structurés, dont la **stack** complète des erreurs |

La console garde un affichage coloré et lisible en développement, et du JSON
brut en production (capté par Docker / un agrégateur).

## Fichiers et rotation

Écrits dans `./logs/<service>/` (monté en volume) :

- `<service>.log` — tous les évènements (≥ `LOG_LEVEL`)
- `<service>.error.log` — **uniquement** les erreurs, pour aller droit au but

Rotation via `rotating-file-stream` (standard) :

- par **taille** (`LOG_MAX_SIZE`, défaut `10M`) **et** par **intervalle** (`LOG_INTERVAL`, défaut `1d`) ;
- compression gzip des fichiers tournés (`LOG_COMPRESS`) ;
- rétention des N derniers (`LOG_MAX_FILES`, défaut `14`).

## Configuration

Variables d'environnement (voir `.env.example`) :
`LOG_LEVEL`, `LOG_MAX_SIZE`, `LOG_INTERVAL`, `LOG_MAX_FILES`, `LOG_COMPRESS`.
`LOG_DIR` est fixé à `/var/log/app` dans les conteneurs (volume → `./logs/<service>`).

## Bonnes pratiques côté code

```ts
import { logger } from "./utils/logger"; // (web : "@/lib/logger")

logger.info({ clientId }, "écriture créée");
// Toujours passer l'erreur dans le champ `err` pour capturer la stack :
logger.error({ err, clientId }, "écriture échouée");
```

L'emplacement (fichier:ligne) est ajouté automatiquement ; pas besoin de le
préciser. Les secrets et PII (`x-api-key`, cookies, IP) sont masqués côté `api`.

## Consulter les logs

```bash
# Suivre les erreurs d'un service en direct
tail -f logs/api/api.error.log

# Tout l'historique d'un service (logs tournés inclus)
zcat -f logs/anchoring/anchoring.log*

# Via Docker (console)
docker compose logs -f api
```
