# 06 — Monitoring & durcissement sécurité 🟡

Important avant d'ouvrir au public, non strictement bloquant.

## État actuel
- Endpoints de santé : `GET /api/health` (web), `GET /health` (api), `/health` (anchoring).
- Rate limiting **côté API** (`RATE_LIMIT_MAX`, défaut 120/min).
- Secrets chiffrés au repos (AES-256-GCM), mots de passe hachés, rôles séparés.

## À faire

### Observabilité
- [ ] **Suivi d'erreurs** (Sentry ou équivalent) sur le service `web` (et idéalement `api`/`anchoring`).
- [ ] **Uptime monitoring** externe sur `/api/health` + alertes (e-mail/Slack).
- [ ] Agrégation/rotation des logs (déjà écrits dans `./logs/*`) + alertes sur erreurs 5xx.
- [ ] Surveillance blockchain : `GET /api/v1/anchors/blockchain/status` + solde des comptes payeurs
      (voir fiche [04](04-blockchain-mainnet.md)).

### Durcissement applicatif
- [ ] **Rate limiting côté BFF** sur `/login`, `/signup`, `/verify`, `/forgot-password`
      (l'API limite déjà ses routes ; les routes web Next ne sont pas couvertes — à vérifier/ajouter).
- [ ] Politique de mots de passe et anti-bruteforce sur `/login`.
- [ ] En-têtes de sécurité (CSP, HSTS, X-Content-Type-Options) au niveau du proxy.
- [ ] Revue des dépendances (`npm audit`) avant lancement.

### Tests
- [ ] Tests e2e des parcours critiques (inscription → essai → écriture → preuve → vérification →
      abonnement). Phase « finitions » jamais finalisée d'après `docs/SAAS-PLAN.md`.

## Vérification
- [ ] Une erreur provoquée volontairement remonte bien dans l'outil de suivi.
- [ ] L'alerte uptime se déclenche quand le service est coupé.
- [ ] Trop de tentatives de login → throttling effectif.
