# 05 — Pages légales & conformité 🟡

Les pages existent en **gabarit** ; il reste à les compléter et à les faire valider.

## État actuel
- ✅ `services/web/src/app/privacy/page.tsx` (politique de confidentialité).
- ✅ `services/web/src/app/mentions-legales/page.tsx` (gabarit `[crochets]`).
- ✅ `services/web/src/app/cgv/page.tsx` (CGV/CGU, gabarit `[crochets]`).
- ✅ Liens en footer (colonne « Légal ») + acceptation CGV à l'inscription.
- ✅ Pas de bandeau cookies nécessaire (un seul cookie de session strictement nécessaire, aucun traceur).
- Docs de conformité existantes : `compliance/RGPD.md`, `compliance/SOUS-TRAITANTS.md`,
  `audit/iso-27001.md`, `audit/nis2.md`.

## À faire

### Compléter les gabarits
- [ ] `mentions-legales` : raison sociale, forme, capital, RCS/SIREN, TVA, adresse, directeur de
      publication, coordonnées de l'hébergeur.
- [ ] `cgv` : plafond de responsabilité (`[12]` mois ?), ville du tribunal compétent, mentions de prix.
- [ ] `privacy` : responsable de traitement, DPO, localisation d'hébergement, sous-traitants.
- [ ] **Faire valider l'ensemble par un conseil juridique / DPO** avant ouverture.

### Sous-traitance / RGPD
- [ ] Tenir à jour la **liste des sous-traitants** (`compliance/SOUS-TRAITANTS.md`) : hébergeur, Stripe,
      fournisseur RPC, TSA, fournisseur d'e-mail (voir fiche [01](01-emails.md)).
- [ ] Préparer un **DPA** (accord de traitement art. 28) disponible sur demande / pour Enterprise.

### Horodatage qualifié
- [ ] Migrer vers une **TSA qualifiée eIDAS** si l'on revendique une pleine valeur probante
      (lié à la fiche [04](04-blockchain-mainnet.md)).

### Cookies (conditionnel)
- [ ] Si un jour des outils d'analytics/traceurs sont ajoutés → **bandeau de consentement** obligatoire
      + mise à jour de la section cookies de `privacy`.

## Vérification
- [ ] Aucune mention `[entre crochets]` résiduelle sur les pages publiées.
- [ ] Liens légaux accessibles depuis chaque page (footer global).
