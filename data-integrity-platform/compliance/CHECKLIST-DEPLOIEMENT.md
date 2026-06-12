# Checklist de déploiement — sécurité & RGPD (art. 32 & 44+)

> Mesures **dépendant de l'exploitation** (hors code applicatif). À valider avant toute mise en
> production traitant des données réelles. Complète `RGPD.md` §4 et §6.

## Chiffrement & réseau

- [ ] **TLS** terminé au reverse-proxy (HTTPS only, redirection 80→443, HSTS).
- [ ] Le service `web` n'est exposé qu'à travers le proxy ; `api`, `anchoring`, `db` ne sont **pas**
      exposés publiquement (réseau interne Docker `internal`).
- [ ] Cookies de session en `secure` (automatique si `NODE_ENV=production`).

## Hébergement & données au repos

- [ ] Hébergement en **UE** (ou pays adéquat) — sinon CCT documentées.
- [ ] **Chiffrement au repos** du volume PostgreSQL (`pgdata`) et du volume des preuves (`proof-data`).
- [ ] **Sauvegardes** chiffrées, testées (restauration), avec durée de rétention définie.
- [ ] Accès base restreint (pas d'exposition du port 5432 en prod — le `docker-compose.yml` le mappe
      pour le dev : **ne pas reproduire en prod**).

## Secrets

- [ ] `ADMIN_API_KEY`, `APP_ENCRYPTION_KEY` (32 o base64), `SESSION_SECRET`, clés Stripe et RPC
      stockés dans un **gestionnaire de secrets** (pas en clair dans le dépôt / l'historique).
- [ ] `.env` hors du contrôle de version (déjà dans `.gitignore`).
- [ ] Procédure de **rotation** des secrets documentée (cf. `VIOLATION-DONNEES.md`).

## Journalisation & supervision

- [ ] Redaction des logs active (secrets/IP masqués — déjà en code, `logger.ts`).
- [ ] Rétention des logs limitée (ex. ≤ 6–12 mois) et accès restreint.
- [ ] Supervision / alertes (santé `/health`, erreurs, taux d'échec d'ancrage).

## RGPD opérationnel

- [ ] Politique de confidentialité publiée et complétée (`/privacy`) — identité du responsable, DPO.
- [ ] **Registre des traitements** tenu à jour (base : `RGPD.md` §2).
- [ ] **DPA** signé avec les clients (modèle : `DPA.md`) et **liste de sous-processeurs** publiée
      (`SOUS-TRAITANTS.md`).
- [ ] Procédure de violation opérationnelle et testée (`VIOLATION-DONNEES.md`).
- [ ] Nécessité d'une **AIPD/DPIA** évaluée (art. 35) — ancrage d'empreintes de données personnelles
      à grande échelle.
- [ ] Durées de conservation appliquées (sessions purgées ✅ ; définir purge logs/audit).

## Blockchain

- [ ] Confirmer qu'**aucune donnée personnelle** n'est inscrite on-chain (seulement des racines de
      Merkle) — vérifié par conception.
- [ ] RPC et clés privées d'ancrage (`L2_PRIVATE_KEY`, `L1_PRIVATE_KEY`) protégés comme des secrets.
