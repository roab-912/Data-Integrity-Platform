# Déploiement et configuration

## Prérequis

- Docker Engine ≥ 24 avec Docker Compose v2
- Accès à un nœud RPC Ethereum (Infura, Alchemy, ou nœud propre) pour L2 et L1
- Clé privée Ethereum avec des fonds sur L2 (gas fees)
- Optionnel : accès à une TSA compatible RFC 3161 (freetsa.org gratuit, ou TSA qualifiée)

---

## Variables d'environnement

Copier `.env.example` vers `.env` et renseigner les valeurs.

### Obligatoires

| Variable | Description | Exemple |
|----------|-------------|---------|
| `ADMIN_API_KEY` | Clé maître d'administration. Doit être forte et aléatoire en production. Ne jamais utiliser `admin-dev-key`. | `openssl rand -base64 48` |

### Blockchain L2 (Ancrage horaire)

| Variable | Description | Défaut |
|----------|-------------|--------|
| `L2_RPC_URL` | URL du nœud RPC L2 | — |
| `L2_PRIVATE_KEY` | Clé privée du compte payeur (avec `0x`) | — |
| `L2_CHAIN` | Nom lisible du réseau | `ethereum sepolia` |
| `L2_CHAIN_ID` | Chain ID EVM | `11155111` |
| `L2_CONTRACT_ADDRESS` | Adresse du smart contract d'ancrage L2 | — |
| `L2_CRON_ENABLED` | Activer le cron L2 automatique | `true` |
| `L2_CRON_SCHEDULE` | Planning cron (syntaxe cron) | `0 * * * *` (toutes les heures) |

### Blockchain L1 (Ancrage journalier)

| Variable | Description | Défaut |
|----------|-------------|--------|
| `L1_RPC_URL` | URL du nœud RPC L1 | — |
| `L1_PRIVATE_KEY` | Clé privée du compte payeur | — |
| `L1_CHAIN` | Nom lisible du réseau | `ethereum mainnet` |
| `L1_CHAIN_ID` | Chain ID EVM | `1` |
| `L1_CONTRACT_ADDRESS` | Adresse du smart contract d'ancrage L1 | — |
| `L1_CRON_ENABLED` | Activer le cron L1 automatique | `true` |
| `L1_CRON_SCHEDULE` | Planning cron | `0 3 * * *` (3h UTC) |

### Optionnelles

| Variable | Description | Défaut |
|----------|-------------|--------|
| `HASH_ALGORITHM` | Algorithme de hachage : `keccak-256` ou `sha-256` | `keccak-256` |
| `CORS_ALLOWED_ORIGINS` | Origines CORS autorisées (CSV). Vide = CORS désactivé. | — |
| `ANCHORING_INTERNAL_SECRET` | Secret partagé entre l'API et le service Anchoring | — |
| `RATE_LIMIT_MAX` | Requêtes max par minute sur `/api/v1/*` | `120` |
| `MAX_UPLOAD_SIZE_MB` | Taille max du fichier uploadé sur `/verify` (en Mo) | `50` |
| `TSA_ENABLED` | Activer les horodatages RFC 3161 | `true` |
| `TSA_URL` | URL de la TSA | `https://freetsa.org/tsr` |
| `TSA_TIMEOUT_MS` | Timeout de la requête TSA (ms) | `15000` |
| `TSA_RETRY_COUNT` | Nombre de tentatives TSA | `3` |

---

## Commandes Docker Compose

### Démarrer la plateforme

```bash
docker compose up -d
```

### Vérifier l'état des services

```bash
docker compose ps
curl http://localhost:3000/health
```

### Consulter les logs

```bash
# Tous les services
docker compose logs -f

# Service spécifique
docker compose logs -f api
docker compose logs -f anchoring
docker compose logs -f db
```

### Arrêter la plateforme

```bash
docker compose down
```

> Pour conserver les données PostgreSQL (volume `pgdata`), ne pas utiliser `docker compose down -v`.

### Rebuild après modification du code

```bash
docker compose up -d --build --no-deps api
# ou
docker compose up -d --build --no-deps anchoring
```

> `--build` est **obligatoire** après modification du code TypeScript. Un simple `restart` ne recompile pas l'image.

### Appliquer une nouvelle migration SQL

```bash
# Copier le fichier SQL dans le container et l'exécuter
docker compose exec db psql -U integrity -d integrity -f /dev/stdin < services/db/init/NN-nouvelle-migration.sql
```

---

## Premier démarrage

Au premier lancement, Docker Compose exécute automatiquement tous les fichiers `services/db/init/*.sql` dans l'ordre numérique. Le schéma et les tables sont créés sans intervention manuelle.

Si la base de données existait déjà (volume `pgdata` présent), les scripts d'init ne sont **pas** relancés. Pour appliquer une migration sur une base existante, utiliser la commande `psql` ci-dessus.

---

## Production — checklist sécurité

- [ ] `ADMIN_API_KEY` : valeur forte générée via `openssl rand -base64 48`
- [ ] `ANCHORING_INTERNAL_SECRET` : secret fort (même commande)
- [ ] `CORS_ALLOWED_ORIGINS` : renseigné avec les domaines autorisés uniquement
- [ ] `L2_PRIVATE_KEY` / `L1_PRIVATE_KEY` : stockées dans un secret manager (AWS Secrets Manager, HashiCorp Vault…), pas dans un `.env` sur disque
- [ ] Port 3001 (anchoring) **non exposé** à l'extérieur — vérifier `docker-compose.yml`
- [ ] Port 5432 (PostgreSQL) **non exposé** à l'extérieur
- [ ] Volume `pgdata` sauvegardé régulièrement (pg_dump ou snapshot volume)
- [ ] `TSA_URL` : utiliser une TSA qualifiée eIDAS pour une conformité légale complète (ex : DigiCert, Sectigo)

---

## Variables internes (non configurables)

Ces variables sont fixées dans `docker-compose.yml` et ne doivent pas être modifiées sans revoir le schéma :

| Variable | Valeur | Service |
|----------|--------|---------|
| `DATABASE_URL` | `postgresql://integrity:integrity@db:5432/integrity` | api, anchoring |
| `PORT` | `3000` (api), `3001` (anchoring) | api, anchoring |
| `ANCHORING_URL` | `http://anchoring:3001` | api |

---

## Monitoring

Le service API expose un endpoint de santé :

```bash
GET /health
# 200 → {"data":{"status":"ok","database":"connected"}}
# 503 → {"error":"Database connection failed"}
```

Le service Anchoring expose également :

```bash
GET http://anchoring:3001/health  (accès interne uniquement)
# {"status":"ok","database":"connected","pending_proof_jobs":0,"failed_proof_jobs":0}
```

Pour la supervision blockchain :

```bash
curl -H "X-API-Key: $ADMIN_KEY" http://localhost:3000/api/v1/anchors/blockchain/status
```

---

## Volumes Docker

| Volume | Contenu | Critique |
|--------|---------|---------|
| `pgdata` | Données PostgreSQL | Oui — sauvegarder régulièrement |
| `proof-data` | Fichiers de preuve JSON générés | Oui — référencés par `proof_jobs.file_path` |
