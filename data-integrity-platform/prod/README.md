# Préparation au lancement — checklist

Suivi des chantiers restants pour ouvrir la plateforme au public. Une fiche par sujet
dans ce dossier. Mettre à jour les cases au fur et à mesure.

## Légende
- ✅ fait · 🟡 partiel / en cours · 🔴 à faire (bloquant) · ⚪ optionnel / post-lancement

## Vue d'ensemble

| # | Chantier | État | Bloquant lancement | Fiche |
|---|----------|------|--------------------|-------|
| 1 | E-mails transactionnels + reset mot de passe | 🔴 | Oui | [01-emails.md](01-emails.md) |
| 2 | Hébergement production (domaine, HTTPS, secrets, backups) | 🔴 | Oui | [02-hosting-production.md](02-hosting-production.md) |
| 3 | Stripe en mode LIVE + TVA | 🔴 | Oui (pour encaisser) | [03-stripe-live.md](03-stripe-live.md) |
| 4 | Ancrage blockchain mainnet | 🔴 | Oui (valeur des preuves) | [04-blockchain-mainnet.md](04-blockchain-mainnet.md) |
| 5 | Pages légales & conformité | 🟡 | Oui (validation juridique) | [05-legal-compliance.md](05-legal-compliance.md) |
| 6 | Monitoring & durcissement sécurité | 🟡 | Recommandé | [06-monitoring-security.md](06-monitoring-security.md) |
| 7 | SEO & acquisition | 🟡 | Non | [07-seo-marketing.md](07-seo-marketing.md) |

## Ordre conseillé
1. **E-mails** (#1) — sans ça, vérification d'e-mail et reset de mot de passe ne fonctionnent pas.
2. **Hébergement prod** (#2) — domaine + HTTPS + secrets + sauvegardes.
3. **Stripe live** (#3) — pour encaisser réellement.
4. **Mainnet** (#4) — pour que les preuves aient une valeur (décision + coût gas).
5. **Légal** (#5) — compléter et faire valider les gabarits.
6. **Monitoring** (#6) puis **SEO/marketing** (#7) en continu.

## Déjà en place (rappel)
- Auth, sessions, inscription, vérification e-mail (logique), workspaces & modèles.
- Stripe Checkout + webhooks (testés en mode test).
- Dashboards user & admin, écritures, génération/téléchargement de preuves.
- Page `/verify` publique + vérificateur hors-ligne `.exe`.
- Offres (Starter + gating par plan), pages `/solutions/*`, sitemap/robots/OpenGraph.
- Pages légales `privacy`, `cgv`, `mentions-legales` (gabarits — voir fiche #5).
