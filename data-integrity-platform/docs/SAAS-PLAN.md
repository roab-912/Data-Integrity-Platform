# Plan — SaaS Frontend pour la Data Integrity Platform

> Objectif : ajouter une couche SaaS (inscription, abonnements payants, dashboards,
> génération de preuves, vérification publique + exe) au-dessus de l'API d'intégrité
> existante, **sans modifier le cœur métier d'ancrage**.

## Décisions actées

| Sujet | Choix |
|-------|-------|
| Stack front + BFF | **Next.js 15 (App Router) fullstack** — service `web` |
| Paiement | **Stripe** (Checkout + webhooks), via une abstraction `PaymentProvider` |
| Vérificateur téléchargeable | **Application Python (GUI Tkinter)** packagée en `.exe` Windows (PyInstaller) |
| Données SaaS | **Nouvelles tables dans le Postgres existant** (`integrity`) |

---

## 1. Contraintes issues de l'API existante

- L'API ne connaît que `x-api-key` : une **clé admin statique** (accès total) et des
  **clés client** (`dip_<uuid>`, hashées, liées à un `client_id`). Pas d'utilisateur,
  pas d'email, pas de paiement.
- Le quota est **déjà** géré côté API : `api_keys.monthly_write_limit` +
  `api_key_usage` (compteur mensuel), `402` au dépassement.
- `POST /api/v1/verify` est **public** (monté avant le middleware d'auth).
- Les routes `anchors/*` et `api-keys/*` sont **admin-only**.
- **La clé admin ne doit jamais atteindre le navigateur** → toute opération privilégiée
  passe par le serveur Next (BFF).

### Manques à combler côté API (nouveaux endpoints)
1. `PATCH /api/v1/api-keys/:client_id` → mettre à jour `monthly_write_limit`
   (changement de plan). *Aujourd'hui seulement create/list/delete.*
2. `GET /api/v1/admin/stats` → agrégats pour le dashboard admin
   (nb entries par statut, totaux, nb proofs par statut). *Aujourd'hui inexistant.*
3. (option) `GET /api/v1/usage` → usage du mois courant pour le client authentifié
   (déjà calculable via la liste api-keys côté admin, mais pratique côté client).

---

## 2. Architecture cible

```
                         ┌──────────────────────────────┐
   Navigateur  ────────▶ │   web  (Next.js :3002)       │
   (user/admin)          │   - UI React (SSR/CSR)       │
                         │   - BFF: API routes / actions │
                         │   - Auth sessions (cookies)   │
                         │   - Stripe Checkout/webhooks  │
                         │   - détient ADMIN_API_KEY     │
                         └───────┬───────────────┬───────┘
                                 │ x-api-key      │ SQL (users,
                                 │ (admin + client│  subscriptions…)
                                 ▼                ▼
                    ┌────────────────┐    ┌──────────────┐
                    │  api  :3000    │───▶│  Postgres    │
                    │  (inchangée*)  │    │  :5432        │
                    └───────┬────────┘    └──────────────┘
                            ▼
                    ┌────────────────┐
                    │ anchoring:3001 │
                    └────────────────┘
   * + 2-3 nouveaux endpoints admin/PATCH

   Public (sans compte) :
   /verify (page en ligne)  ─▶ web ─▶ api POST /verify
   /download (exe + sources) ─▶ fichiers statiques
```

Le service `web` est ajouté au `docker-compose.yml`. Il reçoit :
`DATABASE_URL` (mêmes credentials), `API_BASE_URL=http://api:3000`,
`ADMIN_API_KEY` (server-only), `STRIPE_*`, `SESSION_SECRET`, `APP_ENCRYPTION_KEY`.

---

## 3. Modèle de données SaaS (nouveau script `services/db/init/11-saas.sql`)

```sql
-- Plans d'abonnement (catalogue)
CREATE TABLE plans (
    id              VARCHAR(50) PRIMARY KEY,          -- 'free','starter','pro','enterprise'
    name            VARCHAR(100) NOT NULL,
    monthly_write_limit INT NOT NULL,                 -- alimente api_keys.monthly_write_limit
    price_cents     INT NOT NULL DEFAULT 0,
    currency        CHAR(3) NOT NULL DEFAULT 'eur',
    stripe_price_id VARCHAR(255),                     -- null pour 'free'
    features        JSONB NOT NULL DEFAULT '{}',
    is_active       BOOLEAN NOT NULL DEFAULT TRUE
);

-- Utilisateurs (auth email/mot de passe)
CREATE TABLE users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           CITEXT UNIQUE NOT NULL,           -- citext = insensible à la casse
    password_hash   TEXT NOT NULL,                    -- argon2id
    role            VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    client_id       VARCHAR(255) UNIQUE,              -- = identité côté API (ex 'usr_<uuid>')
    email_verified_at TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lien chiffré user -> clé API client (la BFF appelle l'API au nom du user)
CREATE TABLE user_api_credentials (
    user_id         UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    client_id       VARCHAR(255) NOT NULL,
    api_key_enc     TEXT NOT NULL,                    -- dip_... chiffré (AES-256-GCM)
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Abonnements
CREATE TABLE subscriptions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id         VARCHAR(50) NOT NULL REFERENCES plans(id),
    status          VARCHAR(30) NOT NULL,             -- 'active','past_due','canceled','trialing'
    stripe_customer_id     VARCHAR(255),
    stripe_subscription_id VARCHAR(255),
    current_period_end     TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_subscriptions_user ON subscriptions(user_id);

-- Sessions (si auth maison ; alternative: JWT signés)
CREATE TABLE sessions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotence des webhooks Stripe
CREATE TABLE stripe_events (
    id          VARCHAR(255) PRIMARY KEY,             -- event.id Stripe
    type        VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

> Note : `CITEXT` nécessite `CREATE EXTENSION IF NOT EXISTS citext;` en tête de script.

---

## 4. Flux clés

### 4.1 Inscription
1. `POST /signup` (server action) → validation, hash argon2id, insert `users`.
2. Génération immédiate d'un `client_id = usr_<uuid>` stocké sur le user.
3. Aucune clé API tant qu'il n'y a pas d'abonnement (ou plan `free` provisionné direct).
4. (option) email de vérification.

### 4.2 Souscription / paiement (Stripe)
1. Page **Pricing** → l'utilisateur choisit un plan → server action crée une
   **Stripe Checkout Session** (`stripe_price_id` du plan) → redirection Stripe.
2. **Webhook** `checkout.session.completed` / `customer.subscription.updated` :
   - vérifie la signature, déduplique via `stripe_events` ;
   - upsert `subscriptions` (status, period_end, ids Stripe) ;
   - **provisionne la clé API** : appel BFF→API `POST /api/v1/api-keys`
     `{ client_id, monthly_write_limit: plan.monthly_write_limit }` (header admin) ;
   - récupère le `dip_...` **une seule fois**, le chiffre (AES-256-GCM) → `user_api_credentials`.
3. Changement de plan → `PATCH /api/v1/api-keys/:client_id` (nouvel endpoint) pour
   ajuster `monthly_write_limit`. Annulation → on garde l'accès jusqu'à `current_period_end`.

### 4.3 Écriture de données (dashboard user)
- L'utilisateur soumet un payload depuis l'UI → server action → BFF déchiffre sa clé
  client → `POST /api/v1/entries` avec `x-api-key` du client. Le **quota est appliqué
  par l'API** (402 remonté proprement dans l'UI).

### 4.4 Génération de preuve
- UI sélectionne filtres (dates/tags/entries) → `POST /api/v1/proofs/generate` (job).
- Polling `GET /proofs/jobs/:id` jusqu'à `ready` → bouton **Télécharger** qui passe par
  `GET /proofs/jobs/:id/download` (proxifié par la BFF, jamais la clé exposée).

### 4.5 Vérification publique
- Page `/verify` libre d'accès : upload d'un fichier `client_proof.json` → BFF →
  `POST /api/v1/verify` → affichage du résultat (valid, entries vérifiées, blockchain).
- Page `/download` : application `DataIntegrityVerifier.exe` (Windows, GUI) + lien vers
  le code source + instructions de vérification **offline**.

---

## 5. Pages & routes (Next.js App Router)

### Public
- `/` landing, `/pricing`, `/login`, `/signup`
- `/verify` — vérif en ligne (upload JSON)
- `/download` — exe + sources + doc de l'algo (réutilise `/docs/algorithm`)

### Espace utilisateur (auth requise)
- `/app` — **Dashboard** : quota du mois (used/limit), répartition des écritures par
  statut (`pending` / `anchored_l2` / `anchored_l1`), dernières entries, abonnement actif.
- `/app/entries` — liste filtrable (statut, tags, dates) + détail d'une entry.
- `/app/entries/new` — formulaire d'écriture (payload JSON + tags).
- `/app/proofs` — génération + suivi des jobs + téléchargements.
- `/app/billing` — plan courant, changement de plan, portail Stripe, factures.
- `/app/api-keys` — afficher/régénérer sa clé API (pour usage programmatique direct).
- `/app/settings` — profil, mot de passe.

### Espace admin (role=admin)
- `/admin` — **Dashboard global** : nb utilisateurs, répartition par plan/abonnement,
  nb total d'écritures + par statut, nb de preuves générées + par statut, MRR estimé.
- `/admin/users` — liste users + plan + usage + actions (suspendre, ajuster limite).
- `/admin/anchors` — état L2/L1, déclenchement manuel (`/anchors/l2/trigger`…),
  statut blockchain (`/anchors/blockchain/status`), retry.
- `/admin/audit` — journal `admin_audit_log`.

---

## 6. Vérificateur graphique (`tools/verifier-gui/`)

- Application **Python autonome avec interface graphique (Tkinter)**, distribuée en
  `.exe` Windows (`DataIntegrityVerifier.exe`, PyInstaller `--onefile --windowed`,
  aucune installation requise). keccak-256 et Ed25519 sont implémentés en pur Python
  (aucune dépendance pip ; ECDSA P-256 via `cryptography` optionnel).
- **réimplémente** : recalcul `data_hash` (keccak-256 / sha-256 selon le proof),
  reconstruction des racines Merkle L2 puis L1 à partir des `siblings`, comparaison
  aux racines ancrées, et vérification de la **signature** de la preuve.
- Vérification **offline** par défaut (intégrité cryptographique). La vérification
  **on-chain est directe via RPC** (`eth_call` sur `getAnchor(bytes32)`), sans passer
  par l'API : chaque ancre est interrogée sur le RPC de sa chaîne
  (L2 → Arbitrum Sepolia, L1 → Ethereum Sepolia).
- Build : `tools/verifier-gui/build.bat` → artefact publié dans
  `web/public/download/`. Référence de format : `services/api/src/utils/verification.ts`
  et `schemas/verify.schema.ts`.
- (L'ancien CLI Go `tools/verifier/` a été remplacé par cette application.)

---

## 7. Sécurité

- Mots de passe : **argon2id**. Sessions httpOnly+Secure+SameSite, ou JWT signés courts.
- `ADMIN_API_KEY` et clés clients : **server-only**, jamais envoyées au client.
  Clés clients **chiffrées au repos** (AES-256-GCM, `APP_ENCRYPTION_KEY`).
- CORS : activer `CORS_ALLOWED_ORIGINS` sur l'API pour l'origine du `web`.
- Webhooks Stripe : vérification de signature + idempotence (`stripe_events`).
- Rate limiting sur `/login`, `/signup`, `/verify` (déjà limité côté API : 10/min).
- Séparation stricte des rôles ; les routes `/admin/*` exigent `role=admin` côté serveur.

---

## 8. Découpage en phases

**Phase 0 — Fondations API**
- Ajouter `PATCH /api/v1/api-keys/:client_id` + `GET /api/v1/admin/stats`.
- Script `11-saas.sql` (+ `citext`), seed des `plans`.
- Scaffold service `web` (Next.js) + entrée docker-compose + variables d'env.

**Phase 1 — Auth & comptes**
- Signup/login/logout, sessions, `users`, génération `client_id`, page settings.

**Phase 2 — Abonnements & paiement**
- Stripe Checkout + webhooks, provisioning de la clé API, page billing + portail.

**Phase 3 — Espace utilisateur**
- Dashboard, entries (liste/détail/création), proofs (génération/téléchargement),
  page « ma clé API ».

**Phase 4 — Vérification publique**
- Page `/verify` en ligne, application GUI `DataIntegrityVerifier.exe`, page `/download`.

**Phase 5 — Espace admin**
- Dashboard global (via `/admin/stats` + tables SaaS), gestion users, anchors, audit.

**Phase 6 — Finitions**
- Emails (vérification, reçus), tests e2e, durcissement sécurité, docs déploiement.

---

## 9. Impact sur l'existant

- **Aucune modification** du service `anchoring` ni de la logique d'ancrage.
- API `api` : **uniquement additif** (2-3 endpoints), aucune rupture.
- DB : **uniquement additif** (nouveau script d'init), tables `entries/anchors_*` intactes.
- `docker-compose.yml` : ajout d'un service `web` (port 3002) + ses variables.
