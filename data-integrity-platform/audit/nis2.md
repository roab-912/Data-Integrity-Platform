# Audit NIS 2 — Data Integrity Platform

> **Statut : posture technique correcte, conformité organisationnelle et réglementaire à construire.**
>
> Ce document est un **rapport d'audit interne préparatoire** à la directive **(UE) 2022/2555 (« NIS 2 »)**
> et à sa **transposition française** (ordonnance n° 2024-xxx / loi de transposition, ANSSI). Il évalue
> l'écart entre l'existant (code + documentation) et les obligations NIS 2, puis propose un plan d'action.
>
> Il traite les quatre volets de la directive :
> 1. **Applicabilité** (l'entité est-elle assujettie ? essentielle ou importante ? — art. 2, 3, annexes I & II) ;
> 2. **Gouvernance** (responsabilité de l'organe de direction — art. 20) ;
> 3. **Mesures de gestion des risques** (les 10 mesures de l'art. 21) ;
> 4. **Notification des incidents** (art. 23) et enregistrement (art. 27).
>
> ⚠️ Analyse technique interne, **pas un avis juridique**. L'assujettissement à NIS 2 et le rattachement
> à l'autorité compétente (ANSSI en France) doivent être validés par un conseil juridique. NIS 2 n'est pas
> une certification : c'est une **obligation légale** avec supervision et sanctions.

**Périmètre audité :** dépôt `data-integrity-platform` (services `api`, `anchoring`, `web`, `db`),
déploiement (`docker-compose.yml`, Dockerfiles), documentation (`docs/`, `compliance/`).
**Date :** 2026-06-24. **Référentiel :** Directive (UE) 2022/2555 + lignes directrices ANSSI.
**Document lié :** `iso-27001.md` (les mesures techniques y sont détaillées ; NIS 2 s'appuie largement sur ISO 27001).

---

## 1. Synthèse pour la direction

NIS 2 et ISO 27001 partagent l'essentiel des **mesures techniques** : l'audit ISO 27001 (`iso-27001.md`) a
montré une **ingénierie de sécurité de bon niveau** (scrypt, AES-256-GCM, sessions OWASP, RBAC, helmet,
rate-limit, immuabilité par conception). Ces acquis valent pour NIS 2.

NIS 2 ajoute toutefois **trois exigences propres, à fort enjeu de sanction** :

1. **La responsabilité personnelle de l'organe de direction** (art. 20) : la direction doit **approuver**
   les mesures, **suivre** leur mise en œuvre et **se former**. Sa responsabilité peut être engagée.
2. **Des délais de notification d'incident très courts** (art. 23) : **alerte précoce sous 24 h**,
   notification sous **72 h**, rapport final sous **1 mois** — vers le CSIRT/l'ANSSI.
3. **L'enregistrement** de l'entité auprès de l'autorité (art. 27) et la coopération avec elle.

| Volet NIS 2 | Maturité | Verdict |
|---|---|---|
| Applicabilité / enregistrement (art. 2-3, 27) | 🔴 À déterminer | Scoping juridique non fait — **prioritaire** |
| Gouvernance (art. 20) | 🔴 Absent | Aucune validation/formation de la direction documentée |
| Mesures de gestion des risques (art. 21) | 🟡 ~50 % | Technique correcte, organisationnel manquant |
| Notification d'incidents (art. 23) | 🔴 Partiel | Procédure RGPD existante, mais pas le circuit 24h/72h/1 mois NIS 2 |

**Conclusion :** la plateforme **ne satisfait pas encore NIS 2** au plan organisationnel et procédural, même
si sa base technique est saine. Les écarts critiques sont l'**absence de scoping**, l'**absence de
gouvernance formelle** et l'**absence de procédure de notification aux délais NIS 2**.

---

## 2. Applicabilité — l'entité est-elle assujettie ? (art. 2, 3, annexes I & II)

> **Étape préalable indispensable.** NIS 2 ne s'applique qu'aux entités relevant des secteurs des annexes I/II
> et dépassant les seuils « moyenne entreprise » (**≥ 50 employés** *ou* **> 10 M€ de CA/bilan**), avec des
> exceptions abaissant le seuil pour certains fournisseurs numériques critiques.

| Critère | Analyse pour cette plateforme | Statut |
|---|---|---|
| **Secteur (annexe I/II)** | Plateforme SaaS d'horodatage/intégrité de données. Rattachements possibles : **« fournisseur de services numériques »**, **« services TIC (B2B) »**, ou **prestataire de services de confiance** (l'horodatage RFC 3161 / eIDAS est explicitement visé). À qualifier précisément. | ⚠️ À déterminer |
| **Service de confiance eIDAS** | Si l'horodatage est proposé comme **service de confiance qualifié**, l'entité serait **essentielle** quelle que soit sa taille (seuils non applicables). | ⚠️ Point décisif |
| **Seuils de taille** | ≥ 50 salariés OU CA/bilan > 10 M€ → assujettissement. En-dessous : a priori hors champ, sauf exception « entité critique ». | ⚠️ À renseigner |
| **Essentielle vs Importante** | Détermine l'intensité de la supervision (contrôle a priori vs a posteriori) et le plafond de sanction (jusqu'à **10 M€ ou 2 % du CA mondial** pour les essentielles ; **7 M€ ou 1,4 %** pour les importantes). | ⚠️ Dépend du secteur retenu |

**Action prioritaire (NC-N1) :** faire qualifier juridiquement l'assujettissement et la catégorie
(essentielle/importante). Si l'horodatage est positionné comme **service de confiance**, l'assujettissement
est très probable **indépendamment de la taille**, avec un régime exigeant.

---

## 3. Gouvernance — responsabilité de la direction (art. 20)

| Exigence art. 20 | État | Constat |
|---|---|---|
| L'organe de direction **approuve** les mesures de gestion des risques | 🔴 Absent | Aucune validation formelle de la direction documentée. |
| L'organe de direction **supervise** leur mise en œuvre | 🔴 Absent | Pas de comité/revue de sécurité (cf. revue de direction ISO, NC-M3). |
| Les membres de la direction **suivent une formation** et offrent une formation au personnel | 🔴 Absent | Aucun plan de formation/sensibilisation cyber. |
| **Responsabilité** des dirigeants en cas de manquement | 🔴 Non adressé | À porter à la connaissance de la direction (enjeu personnel). |

→ **NC-N2 (majeure).** Mettre en place une gouvernance documentée : décision d'approbation des mesures par
la direction, revue périodique, plan de formation des dirigeants et du personnel.

---

## 4. Mesures de gestion des risques (art. 21)

> L'art. 21(2) impose **10 catégories de mesures**, selon une approche « tous risques » et proportionnée.
> Le détail technique de chaque constat figure dans `iso-27001.md` ; les renvois `NC-mX` pointent vers ce document.

| # | Mesure art. 21(2) | État | Constat / preuve | Renvoi ISO |
|---|---|---|---|---|
| **a)** | Politiques d'analyse des risques et de sécurité des SI | 🔴 | Aucune politique de sécurité ni analyse de risque formelle. | NC-M1, NC-M2 |
| **b)** | **Gestion des incidents** | 🔴 | Procédure de **violation de données RGPD** (`VIOLATION-DONNEES.md`) mais pas de processus d'incident **cyber** complet (détection, qualification, réponse, post-mortem) ni le circuit de notification NIS 2 (§5). | A.5.24+ |
| **c)** | **Continuité d'activité** : sauvegarde, reprise après sinistre, gestion de crise | 🔴 | Aucune stratégie de sauvegarde/restauration testée, aucun PCA/PRA, pas de RTO/RPO. Volumes concernés : `pgdata`, `proof-data`, `signing-keys`. | NC-m6 |
| **d)** | **Sécurité de la chaîne d'approvisionnement** | 🔴 | Sous-traitants listés côté RGPD (`SOUS-TRAITANTS.md`) mais non évalués en sécurité : Stripe, fournisseur RPC blockchain, **TSA `freetsa.org`** (par défaut, non qualifiée), hébergeur. | NC-m2 |
| **e)** | Sécurité de l'acquisition/développement/maintenance, **gestion & divulgation des vulnérabilités** | 🟡 | SDLC partiel : validation Zod, tests (`*.test.ts`, e2e), webhook Stripe signé + idempotent. **Manque : processus de gestion des vulnérabilités (SCA/SAST/scan images), politique de divulgation coordonnée (CVD), pas de `security.txt`.** | NC-m4 |
| **f)** | Politiques d'**évaluation de l'efficacité** des mesures | 🔴 | Aucun indicateur, audit interne ou revue. | NC-M3 |
| **g)** | **Cyber-hygiène** de base et **formation** | 🔴 | Aucun programme de sensibilisation/hygiène. | A.6.3 |
| **h)** | **Cryptographie et chiffrement** | 🟡 | Solide en applicatif : AES-256-GCM (secrets au repos, `lib/crypto.ts`), scrypt, signatures Ed25519/ECDSA des preuves, clé privée en `0o600`. **Manque : TLS non assuré par la stack (chiffrement en transit), pas de politique de gestion des clés, chiffrement au repos DB non garanti.** | NC-m8 |
| **i)** | **Sécurité RH, contrôle d'accès, gestion des actifs** | 🟡 | RBAC `user`/`admin` (`lib/auth.ts`), isolation par client, clés API par client. **Manque : inventaire des actifs, classification, revue périodique des accès, processus RH (départ, NDA).** | A.5.9, A.8.2 |
| **j)** | **MFA / authentification continue**, communications sécurisées (voix/vidéo/texte, urgence) | 🔴 | **Pas de MFA** (ni admin ni utilisateur). Pas de protection anti-brute-force sur le login web (`auth/login/route.ts`), politique de mot de passe faible (min 8). | NC-m3 |

**Mesures techniques déjà conformes (à valoriser) :** hachage scrypt + comparaison temps constant
(`lib/password.ts`), clés API stockées en SHA-256 + clé admin comparée en temps constant
(`middleware/auth.ts`), sessions OWASP (`lib/session.ts`), en-têtes `helmet`/CORS/rate-limit
(`api/src/index.ts`), redaction des secrets et de l'IP dans les logs (`utils/logger.ts`), `entries`
append-only + ancrage blockchain + horodatage RFC 3161 (forte garantie d'**intégrité**).

---

## 5. Notification des incidents (art. 23) — exigence critique NIS 2

> NIS 2 impose un **circuit de notification à délais courts** vers le CSIRT / l'autorité compétente (ANSSI),
> pour tout **incident important** (impact opérationnel sévère, ou affectant d'autres entités/personnes).

| Échéance | Obligation | État actuel |
|---|---|---|
| **24 h** | **Alerte précoce** (early warning) : suspicion d'incident important, origine illicite éventuelle, impact transfrontalier | 🔴 Aucun circuit |
| **72 h** | **Notification** : évaluation initiale (gravité, impact, IoC) | 🔴 Aucun circuit |
| **≤ 1 mois** | **Rapport final** : description détaillée, cause racine, mesures d'atténuation, impact transfrontalier | 🔴 Aucun circuit |
| Sur demande | Rapports intermédiaires, information des destinataires de services affectés | 🔴 Aucun circuit |

L'existant (`VIOLATION-DONNEES.md`) couvre la notification **CNIL/RGPD (72 h)** mais **pas** le circuit
NIS 2 (autorité différente, délais et contenu différents, déclencheur « incident important » ≠ « violation
de données personnelles »).

→ **NC-N3 (majeure).** Rédiger un **runbook de notification d'incident NIS 2** : critères de qualification
« incident important », chaîne d'astreinte, modèles d'alerte 24 h / notification 72 h / rapport final 1 mois,
canal officiel (ANSSI/MonServiceSécurisé), articulation avec la procédure RGPD existante. **Tester** le circuit
(exercice).

---

## 6. Enregistrement & coopération (art. 27)

| Exigence | État | Action |
|---|---|---|
| **Enregistrement** de l'entité auprès de l'autorité (nom, secteur, coordonnées, plages IP, États membres concernés) | 🔴 | À effectuer une fois l'assujettissement confirmé (§2). |
| Maintien à jour des informations | 🔴 | Processus à définir. |
| Coopération avec le CSIRT/l'autorité | 🔴 | Point de contact unique sécurité à désigner. |

---

## 7. Registre des non-conformités NIS 2

### Majeures

| # | Constat | Article | Action |
|---|---|---|---|
| **NC-N1** | Assujettissement & catégorie (essentielle/importante) non déterminés ; enregistrement non fait. | 2-3, 27 | Qualification juridique (attention au statut **service de confiance eIDAS**) ; enregistrement auprès de l'ANSSI. |
| **NC-N2** | Gouvernance absente : pas d'approbation/supervision par la direction, pas de formation. | 20 | Décision formelle de la direction, revue périodique, plan de formation dirigeants + personnel. |
| **NC-N3** | Pas de procédure de notification d'incident aux délais NIS 2 (24 h / 72 h / 1 mois). | 23 | Runbook NIS 2 + désignation d'astreinte + test (exercice). |

### Mineures (techniques — détaillées dans `iso-27001.md`)

| # | Constat | Art. 21 | Renvoi ISO |
|---|---|---|---|
| **NC-N4** | Pas de MFA ni d'anti-brute-force ; politique de mot de passe faible. | j) | NC-m3 |
| **NC-N5** | Secrets (clés privées blockchain, clé admin) en clair en variables d'env., sans coffre. | h), i) | NC-m1 |
| **NC-N6** | Sauvegardes/PRA/gestion de crise absents. | c) | NC-m6 |
| **NC-N7** | Chaîne d'approvisionnement non évaluée ; TSA non qualifiée par défaut. | d) | NC-m2 |
| **NC-N8** | Pas de gestion des vulnérabilités ni de politique de divulgation coordonnée (CVD). | e) | NC-m4 |
| **NC-N9** | Config faible (DB `integrity:integrity`, port 5432 exposé, `NODE_ENV=development`) ; `ANCHORING_INTERNAL_SECRET` défaut vide. | a), i) | NC-m5, OBS-A |
| **NC-N10** | Journalisation des authentifications absente, journal d'audit altérable, pas de centralisation/SIEM (détection d'incident). | b) | NC-m7 |
| **NC-N11** | TLS non assuré par la stack ; pas de politique de gestion des clés ; chiffrement au repos DB non garanti. | h) | NC-m8 |

---

## 8. Feuille de route de mise en conformité NIS 2

### Phase 0 — Cadrage réglementaire (prioritaire, ~2–3 semaines)
1. **Qualifier l'assujettissement** et la catégorie (essentielle/importante) — *NC-N1*. Trancher le statut « service de confiance ».
2. Si assujettie : **enregistrement** auprès de l'ANSSI + désignation d'un **point de contact sécurité**.

### Phase 1 — Gouvernance & incidents (~3–4 semaines)
3. **Décision d'approbation** des mesures par la direction + plan de **formation** — *NC-N2*.
4. **Runbook de notification d'incident NIS 2** (24 h / 72 h / 1 mois) articulé avec le RGPD — *NC-N3* ; **exercice** de test.

### Phase 2 — Durcissements techniques (parallélisable, ~3–5 semaines)
> Largement communs avec ISO 27001 — voir la feuille de route de `iso-27001.md`.
5. MFA + anti-brute-force + politique MdP — *NC-N4*.
6. Coffre à secrets + sortie des clés privées de l'env. — *NC-N5*.
7. Sauvegardes chiffrées + PRA + gestion de crise — *NC-N6*.
8. TLS + chiffrement au repos + gestion des clés — *NC-N11*.
9. Config durcie (DB, port 5432, `NODE_ENV=production`, secret interne obligatoire, Docker non-root) — *NC-N9*.
10. CI sécurité (SCA/SAST/scan images) + **politique de divulgation coordonnée** (`security.txt`) — *NC-N8*.
11. Journalisation des auth. + intégrité du journal + centralisation/SIEM — *NC-N10*.

### Phase 3 — Chaîne d'appro. & continuité (~2–3 semaines)
12. Évaluation sécurité des fournisseurs + bascule sur **TSA qualifiée eIDAS** — *NC-N7*.
13. Politiques d'évaluation d'efficacité (indicateurs) + cyber-hygiène — art. 21 f), g).

**Estimation :** ~3 à 5 mois. La **Phase 0** (scoping) conditionne tout le reste et doit être lancée
immédiatement, car l'assujettissement comme « service de confiance » durcirait fortement les obligations.

---

## 9. NIS 2 vs ISO 27001 — articulation

| Aspect | ISO 27001 | NIS 2 |
|---|---|---|
| Nature | Norme **volontaire** (certification) | **Obligation légale** (supervision + sanctions) |
| Cœur | Système de management du risque (ISMS) | Mesures art. 21 + gouvernance + notification |
| Mesures techniques | Annexe A (93 mesures) | Art. 21(2) (10 catégories) — **très recouvrantes avec l'Annexe A** |
| Gouvernance | Engagement de la direction (clause 5) | **Responsabilité personnelle** des dirigeants (art. 20) |
| Incidents | A.5.24+ (processus) | **Délais légaux 24 h/72 h/1 mois** (art. 23) |
| Sanctions | Perte du certificat | Amendes (**jusqu'à 10 M€ / 2 % du CA** pour les essentielles) |

**Bonne nouvelle :** construire l'ISMS ISO 27001 (cf. `iso-27001.md`) couvre **l'essentiel** des mesures de
l'art. 21. NIS 2 ne requiert alors que des **compléments ciblés** : scoping/enregistrement, gouvernance
formalisée art. 20, et le **circuit de notification à délais courts** art. 23.

---

## 10. Conclusion

La plateforme dispose d'un **socle technique de sécurité sain** (commun à ISO 27001) mais **ne satisfait pas
encore NIS 2** sur ses exigences propres : **applicabilité non qualifiée** (point bloquant, surtout au regard
du statut potentiel de service de confiance), **gouvernance de direction absente**, et **circuit de
notification d'incident NIS 2 inexistant**. Trois non-conformités majeures, onze mineures (les onze étant
quasi identiques aux durcissements ISO 27001).

La priorité n'est pas le code : c'est **(1)** trancher l'assujettissement, **(2)** formaliser la gouvernance
et la responsabilité de la direction, **(3)** outiller la notification d'incident aux délais légaux — tout en
poursuivant les durcissements techniques déjà identifiés.

---

### Documents associés (dossier `compliance/`)

- `nis2.md` (ce document) — rapport d'audit NIS 2 & feuille de route
- `iso-27001.md` — audit ISO 27001:2022 (détail des mesures techniques, base réutilisable pour l'art. 21)
- `RGPD.md`, `VIOLATION-DONNEES.md` — socle vie privée & procédure de violation (à articuler avec la notification NIS 2)
- `SOUS-TRAITANTS.md` — sous-processeurs (base pour l'évaluation de la chaîne d'approvisionnement, art. 21 d)

> *Référentiel : Directive (UE) 2022/2555 (NIS 2) et sa transposition nationale. Ce rapport interne ne
> constitue pas un avis juridique ni une attestation de conformité. L'assujettissement et le rattachement à
> l'ANSSI doivent être confirmés par un conseil juridique.*
