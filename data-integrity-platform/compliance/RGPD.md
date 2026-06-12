# Conformité RGPD — Data Integrity Platform

> **Statut : conformité partielle.** Les fondations techniques (sécurité, minimisation,
> effacement) sont en place. Des écarts **documentaires et organisationnels** subsistent
> (information des personnes, registre, DPA, journalisation). Ce document décrit l'existant,
> les écarts, et le **plan de mise en conformité** pour pouvoir légitimement prétendre à la
> conformité RGPD.
>
> ⚠️ Ce document est une analyse technique interne, **pas un avis juridique**. Une revue par
> un DPO / conseil juridique est nécessaire avant toute communication publique de conformité.

Dernière revue : 2026-06-12.

---

## 1. Rôles : responsable de traitement vs sous-traitant

Le RGPD distingue deux périmètres bien différents sur cette plateforme :

| Périmètre | Donnée | Rôle de la plateforme |
|---|---|---|
| **Compte SaaS** | email, mot de passe (haché), abonnement | **Responsable de traitement** (art. 4-7) |
| **Écritures ancrées** (`payload` fourni par le client) | données métier du client, pouvant contenir des données personnelles de **ses** tiers | **Sous-traitant** (art. 28) — le client est responsable de traitement |

**Conséquence :** pour le contenu des écritures, c'est le **client** qui décide quelles données il
soumet et sur quelle base légale. La plateforme s'engage à : ne traiter ces données que sur
instruction (API), les sécuriser, les minimiser (seul le **hash** quitte le périmètre clair), et
permettre leur effacement. Un **contrat de sous-traitance (DPA, art. 28)** doit être signé avec
chaque client (cf. plan §10).

---

## 2. Registre des traitements (art. 30)

| Donnée | Finalité | Base légale (art. 6) | Localisation | Conservation |
|---|---|---|---|---|
| Email | Authentification, facturation, contact | Exécution du contrat (6.1.b) | `users.email` (Postgres) | Vie du compte ; anonymisée à la suppression |
| Mot de passe (haché scrypt) | Authentification | Exécution du contrat | `users.password_hash` | Idem ; effacé à la suppression |
| Session | Maintien de la connexion | Exécution du contrat | `sessions`, cookie `dip_session` httpOnly | 30 jours glissants |
| Clé API (chiffrée AES-256-GCM) | Accès API au nom du client | Exécution du contrat | `user_api_credentials.api_key_enc` | Vie du compte ; supprimée à la suppression |
| Abonnement / paiement | Facturation | Exécution du contrat + obligation légale (compta) | `subscriptions` + **Stripe** | Voir Stripe ; statut conservé pour trace |
| `payload` des écritures | Service d'horodatage/intégrité demandé par le client | Sous-traitance (instruction client) | `entries.payload` | Jusqu'à effacement ; **clair effaçable, hash conservé** |
| `data_hash` (empreinte salée) | Preuve d'intégrité / reconstruction des arbres | Intérêt légitime (intégrité due à tous les clients) | `entries.data_hash` | Conservé après effacement du clair |
| Merkle roots | Ancrage on-chain (preuve d'existence) | Intérêt légitime | `anchors_l2/l1`, blockchain publique | Permanent (immuable) — **ne contient aucune donnée personnelle** |
| Journal d'audit admin | Sécurité, traçabilité | Intérêt légitime | `admin_audit_log` | À définir (cf. écart G5) |

---

## 3. Droits des personnes (art. 12 à 22)

| Droit | Article | État | Mise en œuvre |
|---|---|---|---|
| Information | 13/14 | ✅ **Implémenté** | Politique de confidentialité `/privacy` (footer global + lien à l'inscription) — **identité légale à compléter** par l'exploitant |
| Accès | 15 | ✅ **Implémenté** | Export JSON complet via `/api/account/export` (bouton `/app/settings`) |
| Rectification | 16 | ✅ **Implémenté** | Mot de passe **et e-mail** modifiables en self-service (`/app/settings`), avec vérification d'e-mail |
| **Effacement** | 17 | ✅ **Implémenté** | Suppression de compte self-service (cf. §5) |
| Limitation | 18 | ⚠️ Process | Gérable manuellement (désactivation compte) ; pas d'UI dédiée |
| Portabilité | 20 | ✅ **Implémenté** | Même export JSON structuré (profil + écritures + preuves) |
| Opposition | 21 | ✅ N/A | Pas de prospection ni de profilage |
| Décision automatisée | 22 | ✅ N/A | Aucun traitement automatisé à effet juridique |

---

## 4. Sécurité des traitements (art. 32)

Mesures **en place** dans le code :

- **Mots de passe** : hachés via **scrypt** (sel aléatoire 16 o, KDF mémoire-dur), comparaison à
  temps constant (`services/web/src/lib/password.ts`). *(Note : le commentaire SQL mentionne
  argon2id — incohérence documentaire à corriger, cf. G7. scrypt reste « état de l'art ».)*
- **Secrets au repos** : clés API chiffrées **AES-256-GCM**, IV aléatoire par message
  (`services/web/src/lib/crypto.ts`). Clé maître hors base (`APP_ENCRYPTION_KEY`).
- **Cookies de session** : `httpOnly`, `secure` en prod, `sameSite=lax`, TTL 30 j
  (`services/web/src/lib/session.ts`).
- **Contrôle d'accès** : RBAC (`user`/`admin`), `requireUser`/`requireAdmin`, clés API par client,
  quotas mensuels.
- **Durcissement HTTP** : `helmet`, CORS restreint par origine, rate-limiting (`services/api/src/index.ts`).
- **Intégrité** : table `entries` append-only (trigger `entries_append_only`) — `DELETE` interdit,
  colonnes d'intégrité (hash, propriétaire, horodatage, séquence) immuables.
- **Validation d'entrée** : schémas Zod sur toutes les routes.

Mesures **dépendant du déploiement** (à garantir par l'exploitant, hors code) :

- **Chiffrement en transit (TLS)** : à terminer au reverse-proxy. Obligatoire.
- **Chiffrement au repos** du volume Postgres + sauvegardes.
- **Hébergement UE** (ou pays adéquat) — cf. §6.

---

## 5. Droit à l'effacement — implémentation (art. 17)

Implémenté le 2026-06-12. Parcours : `/app/settings` → « Supprimer mon compte ».

**Principe : effacer le clair, conserver les empreintes** (pour ne pas casser les arbres de Merkle
partagés avec les autres clients).

À la suppression (`services/web/src/lib/account.ts` → `services/api/.../admin.ts /erase-client`) :

1. **Écritures** : `payload` et `tags` effacés (`{"_erased": true}`), mais `data_hash`,
   `sequence_number`, `created_at` et les chemins Merkle **conservés**.
2. **Preuves** : lignes `proof_jobs` **et fichiers sur disque** supprimés (ils contiennent du clair).
3. **Clé API** révoquée (cascade sur l'usage).
4. **Facturation** : abonnement annulé (+ annulation Stripe best-effort).
5. **Compte** : email/mot de passe effacés, `deleted_at` posé, sessions supprimées.
   → **anonymisation avec trace** : reconnexion impossible, email réutilisable.

**Garde-fou** : un compte **admin** ne peut pas s'auto-supprimer (HTTP 403) — pour éviter de
laisser la plateforme sans administrateur.

### 5.1 Effacement et blockchain — la question clé

C'est le point sensible (art. 17 vs immuabilité). Notre architecture est conçue pour le concilier :

- **Aucune donnée personnelle n'est écrite on-chain.** Seuls des **Merkle roots** (hash de hash)
  sont ancrés. Les `data_hash` individuels et les `payload` restent **off-chain**.
- Le `data_hash` est **salé** : `keccak256(entry_id || payload_canonique)` où `entry_id` est un UUID
  aléatoire (122 bits). Cela élève fortement la barre contre la ré-identification par force brute.
- **L'effacement supprime le clair off-chain.** Le commitment on-chain (Merkle root) devient alors,
  en l'absence des feuilles claires, **non réversible** vers une donnée personnelle. C'est la
  réconciliation recommandée par la CNIL (note blockchain 2018) : on-chain = engagements/hash,
  off-chain = donnée effaçable.
- **Risque résiduel assumé et documenté** : la plateforme **conserve** `data_hash` + `entry_id`
  off-chain après effacement (nécessaire à l'intégrité due à tous). Pour des `payload` à **faible
  entropie**, un hash à sel connu reste théoriquement attaquable par dictionnaire. Mitigations :
  (a) base légale = intérêt légitime (intégrité), donnée minimisée au hash ; (b) recommandation
  contractuelle aux clients de ne pas stocker de donnée personnelle brute à faible entropie en
  `payload` (idéalement hacher/chiffrer côté client). À couvrir dans le DPA (§10).

---

## 6. Sous-traitants & transferts (art. 28 & 44+)

| Sous-traitant | Donnée transmise | Finalité | Point d'attention RGPD |
|---|---|---|---|
| **Stripe** | email, données de paiement | Facturation | DPA Stripe + localisation (Stripe = transferts hors UE → SCC) |
| **Fournisseur RPC** (L1/L2, ex. Infura/Alchemy) | Merkle root + métadonnées tx | Ancrage on-chain | Aucune donnée personnelle ; vérifier juridiction |
| **TSA** (freetsa.org par défaut) | **hash** du Merkle root uniquement | Horodatage RFC 3161 | Aucune donnée personnelle ; auto-hébergeable |
| **Explorateurs** (Etherscan/Arbiscan) | liens consultés côté navigateur | Affichage | Aucune donnée transmise par le serveur |
| **Hébergeur** | toutes les tables | Hébergement | **Doit être UE/adéquat** + chiffrement |

→ Maintenir une **liste de sous-processeurs** publique et la référencer dans le DPA (§10).

---

## 7. Minimisation & exactitude (art. 5)

- **Minimisation** ✅ : le compte ne collecte que l'email (pas de nom, téléphone, etc.). Le contenu
  des écritures est décidé par le client.
- **Exactitude** ⚠️ : l'email n'est pas vérifié (`email_verified_at` existe mais le flux n'est pas
  implémenté) → cf. G6.

---

## 8. Journalisation (art. 32 + minimisation)

✅ **Résolu (G3).** Le logger de l'API (`services/api/src/utils/logger.ts`) configure désormais
`redact` sur `req.headers["x-api-key"]`, `authorization`, `cookie`, `set-cookie`, `req.remoteAddress`
et `req.remotePort` (censor `[Filtered]`). Les secrets et l'IP source ne sont plus journalisés.

---

## 9. Violation de données (art. 33/34)

**Écart G4.** Aucune procédure documentée de notification (72 h à la CNIL, information des
personnes). À formaliser (runbook) — cf. §10.

---

## 10. Tableau d'écarts & plan de mise en conformité

| # | Écart | Gravité | Type | Action | Effort |
|---|---|---|---|---|---|
| **G1** | ⚠️ **Page faite, à compléter** — Information des personnes | 🔴 Haute | Doc/UI | Page `/privacy` + footer global + lien inscription ✅. Reste : **renseigner l'identité du responsable/DPO** et faire valider | ~~M~~ |
| **G2** | ✅ **Fait** — Export de données (accès/portabilité) | 🟠 Moyenne | Code | `GET /api/account/export` → JSON (profil + écritures + preuves) ; bouton dans `/app/settings` | ~~M~~ |
| **G3** | ✅ **Fait** — Logs : `x-api-key` + IP masqués | 🔴 Haute | Code | `redact` pino sur secrets/cookies/IP (`services/api/src/utils/logger.ts`) | ~~S~~ |
| **G4** | ✅ **Fait** — Procédure de violation de données | 🟠 Moyenne | Process | Runbook `VIOLATION-DONNEES.md` (72 h CNIL, registre, info personnes) | ~~S~~ |
| **G5** | ⚠️ **Largement fait** — Durées de conservation | 🟠 Moyenne | Code/Process | ✅ Purge sessions expirées + ✅ rétention **journal d'audit** (12 mois, `AUDIT_RETENTION_MONTHS`). Reste : rétention des **logs applicatifs** (rotation infra) | ~~M~~ |
| **G6** | ✅ **Fait** — Vérification & changement d'e-mail | 🟡 Basse | Code | Flux de vérification (`email_verifications`) + changement self-service. **Livraison e-mail à brancher** sur un provider en prod (`lib/mailer.ts`) | ~~M~~ |
| **G7** | ✅ **Fait** — Incohérence doc « argon2id » vs scrypt | 🟡 Basse | Doc | Commentaire `11-saas.sql` corrigé | ~~XS~~ |
| **G8** | ⚠️ **Modèles faits, à formaliser** — Registre (art. 30) & DPA (art. 28) | 🔴 Haute | Juridique | Registre (`RGPD.md` §2) + modèle `DPA.md` + `SOUS-TRAITANTS.md` ✅. Reste : **signer** les DPA et compléter les champs `[…]` | ~~M~~ |
| **G9** | ⚠️ **Modèle fait, à valider** — DPIA (art. 35) | 🟠 Moyenne | Juridique | Trame `DPIA.md` (pré-évaluation des 9 critères CNIL). Reste : **compléter et valider** par le DPO selon le volume réel | ~~M~~ |
| **G10** | ⚠️ **Checklist faite, à exécuter** — TLS / UE / chiffrement au repos | 🔴 Haute | Infra | `CHECKLIST-DEPLOIEMENT.md` ✅. Reste : **exécuter** au déploiement (TLS, région UE, volumes chiffrés, sauvegardes) | M |

**Légende effort :** XS < 1 h · S ≈ 0,5 j · M ≈ 1–3 j.

### Feuille de route recommandée

1. **Phase 1 — Quick wins techniques** ✅ **RÉALISÉE (2026-06-12)** : G3 (redaction logs),
   G7 (doc), G2 (export accès/portabilité), purge des sessions expirées (partie de G5).
2. **Phase 2 — Documentaire/juridique** ✅ **RÉALISÉE côté livrables (2026-06-12)** : G1 (page
   `/privacy` + footer), G8 (`DPA.md` + `SOUS-TRAITANTS.md`), G4 (`VIOLATION-DONNEES.md`),
   G10 (`CHECKLIST-DEPLOIEMENT.md`). **Reste à la charge de l'exploitant** : compléter les champs
   `[…]` (identité légale, hébergeur), **signer** les DPA et **exécuter** la checklist infra.
3. **Phase 3 — Compléments** ✅ **RÉALISÉE côté code/modèles (2026-06-12)** : G6 (vérification +
   changement d'e-mail), G9 (modèle `DPIA.md`), G5 (rétention journal d'audit). **Reste exploitant** :
   brancher un provider e-mail, valider la DPIA, rotation des logs applicatifs.

### Documents associés (dossier `compliance/`)

- `RGPD.md` (ce document) — analyse & registre des traitements
- `DPA.md` — modèle de contrat de sous-traitance (art. 28)
- `SOUS-TRAITANTS.md` — liste des sous-processeurs
- `VIOLATION-DONNEES.md` — procédure de violation (art. 33/34)
- `CHECKLIST-DEPLOIEMENT.md` — mesures d'exploitation (art. 32)
- `DPIA.md` — pré-évaluation et trame d'analyse d'impact (art. 35)
- Page publique : `/privacy` (politique de confidentialité)

Tant que la **Phase 1** et le volet documentaire de la **Phase 2** ne sont pas réalisés, la
plateforme ne peut pas légitimement **revendiquer publiquement** une conformité RGPD complète,
même si ses **fondations techniques** (sécurité, minimisation, effacement) sont solides.

---

## 11. Synthèse — peut-on prétendre à la conformité ?

**Forces (déjà conformes) :** minimisation des données, sécurité (scrypt, AES-256-GCM, RBAC, helmet,
rate-limit), **droit à l'effacement opérationnel**, conception blockchain « privacy by design »
(aucune donnée personnelle on-chain, hash salés, clair effaçable).

**Conditions pour revendiquer la conformité :** réaliser au minimum G1, G3, G8, G10 (information,
logs, registre/DPA, infra). Les autres écarts renforcent la posture mais ne sont pas bloquants pour
un premier niveau de conformité défendable.

> **Privacy by design (art. 25)** : l'architecture (hash off-chain salés, on-chain limité aux
> Merkle roots, append-only avec effacement ciblé du clair) constitue un atout différenciant et
> facilite la conformité par rapport à une solution stockant des données personnelles brutes
> on-chain.
