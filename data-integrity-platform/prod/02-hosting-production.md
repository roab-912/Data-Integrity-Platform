# 02 — Hébergement production 🔴

**Bloquant.** Le `docker-compose.yml` actuel est orienté développement. Il faut un déploiement
sécurisé : domaine, HTTPS, secrets, sauvegardes, ports fermés.

## À faire

### Domaine & TLS
- [ ] Acheter le domaine et configurer le DNS.
- [ ] Reverse proxy avec HTTPS automatique : **Caddy** ou **Traefik** (Let's Encrypt) devant le service `web`.
- [ ] Rediriger HTTP → HTTPS, HSTS.
- [ ] Définir `APP_URL` sur le vrai domaine (impacte Stripe redirects, sitemap, robots, OpenGraph).
- [ ] Renseigner `NEXT_PUBLIC_API_URL` / `CORS_ALLOWED_ORIGINS` avec le domaine public.

### Secrets (ne pas laisser en clair dans un .env sur disque)
- [ ] `ADMIN_API_KEY`, `ANCHORING_INTERNAL_SECRET` : forts (`openssl rand -base64 48`).
- [ ] `SESSION_SECRET`, `APP_ENCRYPTION_KEY` (32 bytes base64) : générés et stockés en secret manager.
- [ ] Clés blockchain `L1_PRIVATE_KEY` / `L2_PRIVATE_KEY` : secret manager (AWS Secrets Manager, Vault…),
      jamais commitées. Voir fiche [04](04-blockchain-mainnet.md).

### Durcissement (cf. checklist `docs/DEPLOYMENT.md`)
- [ ] Ne **pas exposer** les ports `5432` (Postgres) ni `3001` (anchoring) à l'extérieur.
- [ ] `NODE_ENV=production` sur tous les services.
- [ ] En-têtes de sécurité (CSP, X-Frame-Options…) au niveau du proxy ou de Next.

### Sauvegardes & résilience
- [ ] Sauvegarde régulière du volume `pgdata` (pg_dump planifié ou snapshot) + test de restauration.
- [ ] Sauvegarde du volume `proof-data` (fichiers de preuve référencés par `proof_jobs.file_path`).
- [ ] Sauvegarde du volume `signing-keys` (clés de signature des preuves).
- [ ] Politique de rétention + stockage hors-site.

### Mise en service de la base
- [ ] Sur base vierge, les scripts `services/db/init/*.sql` s'exécutent dans l'ordre. Sur base existante,
      appliquer manuellement les nouvelles migrations (voir `docs/DEPLOYMENT.md`).
- [ ] Créer le **premier compte admin** (rôle `admin`).

### CI/CD (optionnel mais recommandé)
- [ ] Pipeline build + `tsc --noEmit` + déploiement automatisé.

## Vérification
- [ ] `https://<domaine>` répond, certificat valide, `/api/health` = 200.
- [ ] Ports DB/anchoring injoignables depuis l'extérieur.
- [ ] Restauration d'une sauvegarde testée sur un environnement jetable.
