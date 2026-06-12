# Accord de traitement des données (DPA) — modèle

> Modèle d'accord de sous-traitance au titre de l'**article 28 RGPD**, à conclure entre le
> **Client** (responsable de traitement) et **[Raison sociale]** (sous-traitant, « la Plateforme »)
> pour le contenu des écritures soumises à l'API.
>
> ⚠️ Modèle — à compléter et faire valider juridiquement avant signature. Ne couvre pas les données
> de compte (e-mail), pour lesquelles la Plateforme est elle-même responsable de traitement (voir
> la politique de confidentialité).

## 1. Objet et rôles

Le Client confie à la Plateforme le traitement de données pour le service d'ancrage et de preuve
d'intégrité. Le Client est **responsable de traitement** ; la Plateforme agit en **sous-traitant**
et ne traite les données que sur **instruction documentée** du Client (l'usage de l'API valant
instruction).

## 2. Description du traitement (Annexe au sens de l'art. 28.3)

- **Nature & finalité** : horodatage, hachage, ancrage cryptographique, génération de preuves.
- **Catégories de personnes** : déterminées par le Client (ses propres utilisateurs/tiers).
- **Catégories de données** : déterminées par le Client via le contenu (`payload`) qu'il soumet.
  La Plateforme **ne conserve en clair que ce qui est strictement nécessaire** et n'inscrit que des
  **empreintes** (hash) hors de la base applicative (notamment on-chain).
- **Durée** : durée du contrat ; effacement selon l'art. 6 ci-dessous.

## 3. Obligations de la Plateforme (art. 28.3)

a. Traiter sur seule instruction du Client.
b. Garantir la **confidentialité** (personnel habilité et engagé à la confidentialité).
c. Mettre en œuvre les **mesures de sécurité** de l'art. 32 (voir `RGPD.md` §4 et
   `CHECKLIST-DEPLOIEMENT.md`).
d. Respecter les conditions de recours à des **sous-traitants ultérieurs** (art. 4).
e. **Assister** le Client pour répondre aux demandes d'exercice de droits des personnes.
f. **Assister** le Client pour la sécurité, les notifications de violation et les analyses d'impact.
g. **Supprimer ou restituer** les données en fin de contrat (art. 6).
h. Mettre à disposition les informations nécessaires pour démontrer la conformité et permettre des
   **audits**.

## 4. Sous-traitants ultérieurs

Le Client autorise le recours aux sous-processeurs listés dans `SOUS-TRAITANTS.md`. La Plateforme
informe le Client de tout ajout/remplacement **avant** sa mise en œuvre et lui laisse un droit
d'objection raisonnable. Les sous-processeurs sont liés par des obligations équivalentes.

## 5. Droits des personnes & assistance

La Plateforme fournit les moyens techniques d'assister le Client :
- **Accès / portabilité** : export structuré (cf. fonction d'export de la Plateforme).
- **Effacement** : effacement du clair conservant les empreintes nécessaires à l'intégrité.
- **Rectification / limitation / opposition** : traitées sur demande.

## 6. Sort des données en fin de traitement

Au terme du contrat, la Plateforme **efface le contenu en clair** et les preuves associées. Les
**empreintes cryptographiques** (hash, racines de Merkle) sont **conservées** car nécessaires à
l'intégrité due à l'ensemble des clients et déjà ancrées de manière immuable ; elles ne permettent
pas, à elles seules et sans le clair, de reconstituer les données personnelles.

> **Point d'attention contenu à faible entropie** : le Client s'engage à ne pas soumettre en clair,
> comme seul enregistrement, des données personnelles directement identifiantes et à faible entropie
> sans précaution (hachage/chiffrement côté Client recommandé), l'empreinte salée conservée pouvant
> sinon présenter un risque résiduel de ré-identification.

## 7. Violation de données

La Plateforme notifie le Client **sans délai injustifié** après avoir eu connaissance d'une violation
concernant les données traitées pour son compte (procédure : `VIOLATION-DONNEES.md`).

## 8. Transferts hors UE

Encadrés par des clauses contractuelles types le cas échéant (voir `SOUS-TRAITANTS.md`).

---

Fait à [lieu], le [date]. Pour le Client : [signataire]. Pour la Plateforme : [signataire].
