# Guide de développement

## Prérequis

- Node.js ≥ 20 (LTS)
- Docker Desktop ≥ 24 avec Docker Compose v2
- Un éditeur avec support TypeScript (VS Code recommandé)

---

## Structure du projet

```
data-integrity-platform/
├── .env.example              # Template de configuration
├── .env                      # Configuration locale (ne pas committer)
├── docker-compose.yml        # Orchestration des services
├── contracts/                # Smart contracts Ethereum
├── shared/                   # Code partagé (hash, types)
├── docs/                     # Documentation
└── services/
    ├── api/                  # Service API REST (port 3000)
    │   ├── src/
    │   │   ├── __tests__/    # Tests (unit + E2E + perf)
    │   │   ├── middleware/   # Auth, error handler
    │   │   ├── routes/       # Handlers Express par domaine
    │   │   ├── services/     # Logique métier
    │   │   ├── utils/        # Utilitaires
    │   │   ├── db/           # Client PostgreSQL (pool)
    │   │   ├── config.ts     # Configuration depuis env vars
    │   │   └── index.ts      # Point d'entrée Express
    │   ├── package.json
    │   └── tsconfig.json
    ├── anchoring/            # Service d'ancrage (port 3001, interne)
    │   ├── src/
    │   │   ├── blockchain/   # Client + processor Ethereum
    │   │   ├── merkle/       # Construction arbres de Merkle
    │   │   ├── services/     # Ancrage, jobs de preuve, TSA
    │   │   ├── cron.ts       # Jobs planifiés
    │   │   └── index.ts      # Point d'entrée
    │   └── package.json
    └── db/
        └── init/             # Migrations SQL (exécutées au premier démarrage)
```

---

## Démarrage en développement

### 1. Configurer l'environnement

```bash
cp .env.example .env
# Renseigner au minimum ADMIN_API_KEY
```

Pour les tests, ajouter dans `.env` :
```env
RATE_LIMIT_MAX=10000   # Désactive le rate limiting pendant les tests de perf
```

### 2. Lancer les services

```bash
docker compose up -d
```

### 3. Vérifier

```bash
curl http://localhost:3000/health
```

### 4. Mode watch (rechargement à chaud, sans Docker)

Pour développer l'API sans rebuilder l'image Docker à chaque changement :

```bash
cd services/api
npm install
npm run dev
# → tsx watch src/index.ts (rechargement automatique)
```

> La base de données doit être accessible. Si elle tourne dans Docker, elle est disponible sur `localhost:5432`.

---

## Tests

### Tests unitaires

```bash
# API — tests de hachage (hash.test.ts)
cd services/api
npm run test:build

# Anchoring — tests de l'arbre de Merkle (tree.test.ts)
cd services/anchoring
npm run test:build
```

### Tests E2E — Cycle de vie complet

Le test E2E (`lifecycle.test.ts`) exécute le flux complet :
1. Création d'un client via API key
2. Écriture de 3 entrées
3. Déclenchement et attente de l'ancrage L2 (transaction on-chain)
4. Déclenchement et attente de l'ancrage L1
5. Génération d'un fichier de preuve
6. Téléchargement du fichier
7. Vérification via l'API publique
8. Suppression de la clé client

```bash
# Prérequis : services Docker en cours d'exécution
# avec L2 et L1 blockchain configurés et fonctionnels
cd services/api
npm run test:e2e
```

Variables d'environnement lues depuis `../../.env` (racine du projet).

> Le test E2E attend les confirmations blockchain réelles (peut prendre plusieurs minutes selon le réseau).

### Tests de performance

Mesure le débit d'écritures à différents niveaux de concurrence (1, 10, 50) :

```bash
# Recommandé : désactiver le rate limiting d'abord
# RATE_LIMIT_MAX=10000 dans .env + rebuild du container
docker compose up -d --build --no-deps api

cd services/api
npm run test:perf
```

Variables de configuration du test perf (via `.env` ou shell) :

| Variable | Défaut | Description |
|----------|--------|-------------|
| `PERF_TOTAL_REQUESTS` | 200 | Requêtes par round |
| `PERF_WARMUP` | 10 | Requêtes de chauffe |
| `PERF_CONCURRENCIES` | `1,10,50` | Niveaux de concurrence (CSV) |

---

## Ajouter une migration de base de données

1. Créer un fichier `services/db/init/NN-description.sql` (remplacer `NN` par le numéro suivant)
2. Écrire la migration en SQL pur (pas de `IF NOT EXISTS` — les scripts ne tournent qu'une fois à l'init)
3. Appliquer sur la base existante :

```bash
docker compose exec db psql -U integrity -d integrity \
  -f /dev/stdin < services/db/init/NN-description.sql
```

4. Rebuilder le service API si le schema change des types TypeScript :

```bash
docker compose up -d --build --no-deps api
```

---

## Ajouter une route API

1. Créer ou modifier un fichier dans `services/api/src/routes/`
2. Enregistrer la route dans `services/api/src/index.ts`
3. Mettre à jour le schéma OpenAPI dans `services/api/src/openapi.ts`
4. Ajouter les types nécessaires dans `services/api/src/types/`

Pattern standard d'une route :

```typescript
router.post(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.isAdmin) throw new AppError(403, "Admin only");

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.errors.map(e => e.message).join(", "));
      }

      const result = await myService(parsed.data);
      res.status(201).json({ data: result });
    } catch (err) {
      next(err);  // Toujours propager via next()
    }
  },
);
```

---

## Conventions de code

- **TypeScript strict** — pas de `any` implicite, tous les paramètres typés
- **Zod** pour toute validation des entrées (body, query params)
- **AppError** pour les erreurs métier (pas de `throw new Error()` dans les routes)
- **pool.query()** directement (pas d'ORM) — requêtes SQL explicites dans les routes ou services
- **Fire-and-forget** pour les opérations non-critiques (ex: `last_used_at`) via `.catch(() => {})`
- **Logs structurés** via Pino — ne pas utiliser `console.log` dans le code de production

---

## Debugging

### Connexion directe à la base

```bash
docker compose exec db psql -U integrity -d integrity
```

Requêtes utiles :

```sql
-- Voir les entrées récentes
SELECT id, client_id, status, created_at FROM entries ORDER BY created_at DESC LIMIT 10;

-- Voir les transactions blockchain en attente
SELECT layer, status, attempts, last_error FROM blockchain_transactions WHERE status != 'confirmed';

-- Voir les jobs de preuve
SELECT id, client_id, status, entries_count, error FROM proof_jobs ORDER BY created_at DESC LIMIT 10;

-- Voir l'usage des quotas du mois courant
SELECT k.client_id, k.monthly_write_limit, COALESCE(u.write_count, 0) AS writes_this_month
FROM api_keys k
LEFT JOIN api_key_usage u ON u.client_id = k.client_id
  AND u.year_month = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
```

### Logs des services

```bash
docker compose logs -f api       # Logs JSON Pino (API)
docker compose logs -f anchoring # Logs du service d'ancrage
```

### Tester un endpoint manuellement

```bash
ADMIN_KEY="<votre-ADMIN_API_KEY>"

# Créer une clé client
curl -s -X POST http://localhost:3000/api/v1/api-keys \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $ADMIN_KEY" \
  -d '{"client_id":"dev-test","monthly_write_limit":100}' | python3 -m json.tool

# Vérifier le statut blockchain
curl -s http://localhost:3000/api/v1/anchors/blockchain/status \
  -H "X-API-Key: $ADMIN_KEY" | python3 -m json.tool
```

---

## Scripts disponibles

### Service API (`services/api`)

| Script | Description |
|--------|-------------|
| `npm run build` | Compile TypeScript → `dist/` |
| `npm run dev` | Mode watch avec rechargement automatique |
| `npm start` | Lance le serveur compilé |
| `npm test` | Tests unitaires (hash) |
| `npm run test:build` | Compile + tests unitaires |
| `npm run test:e2e` | Tests E2E cycle de vie complet |
| `npm run test:perf` | Tests de performance |

### Service Anchoring (`services/anchoring`)

| Script | Description |
|--------|-------------|
| `npm run build` | Compile TypeScript → `dist/` |
| `npm run dev` | Mode watch |
| `npm start` | Lance le serveur compilé |
| `npm test` | Tests unitaires (Merkle tree) |
| `npm run test:build` | Compile + tests unitaires |
