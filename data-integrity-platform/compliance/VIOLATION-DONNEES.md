# Procédure de gestion des violations de données (art. 33 & 34)

> Runbook opérationnel. Objectif : détecter, qualifier, contenir, et **notifier la CNIL sous 72 h**
> si nécessaire, et informer les personnes concernées en cas de risque élevé.

## Rôles

- **Référent incident** : [nom / contact]
- **DPO** : [nom / e-mail]
- **Astreinte technique** : [contact]

## Étape 1 — Détection & enregistrement (immédiat)

- Toute suspicion est consignée dans le **registre des violations** (interne, obligatoire art. 33.5),
  avec : date/heure de découverte, source, périmètre pressenti, personne ayant signalé.
- Sources possibles : alertes logs/monitoring, signalement utilisateur, fournisseur (ex. Stripe),
  divulgation de secret (clé API, `APP_ENCRYPTION_KEY`, `ADMIN_API_KEY`).

## Étape 2 — Containment (≤ quelques heures)

- Isoler/roter les secrets compromis (`ADMIN_API_KEY`, `APP_ENCRYPTION_KEY`, clés API clients,
  `SESSION_SECRET`, identifiants Stripe).
- Révoquer les sessions si nécessaire (`DELETE FROM sessions ...`).
- Couper l'accès compromis, corriger la faille.

## Étape 3 — Qualification du risque

Évaluer la **nature** des données, le **volume**, la **gravité** et la **probabilité** d'impact :

| Cas | Données | Notification CNIL | Information des personnes |
|---|---|---|---|
| Fuite d'e-mails | PII faible | Oui si risque | Selon risque |
| Fuite de hash de session / clé API | Secrets | Oui (rotation) | Selon risque |
| Fuite de `payload` en clair | Donnée client | **Oui** + informer le **Client** (resp. de traitement) | Par le Client |
| Fuite limitée à des empreintes (hash) | Pseudonyme | Probablement non (risque faible) | Non, en général |

> Rappel : la conception (hash off-chain salés, on-chain = racines de Merkle uniquement) **réduit**
> l'impact d'une fuite côté chaîne.

## Étape 4 — Notifications

- **CNIL** : dans les **72 h** après en avoir pris connaissance si risque pour les droits et libertés
  (téléservice CNIL). Si > 72 h, motiver le retard.
- **Personnes concernées** (art. 34) : **sans délai** si **risque élevé** ; message clair (nature,
  conséquences probables, mesures prises, contact).
- **Clients (en tant que sous-traitant, art. 33.2)** : notifier **sans délai injustifié** toute
  violation touchant les données traitées pour leur compte.

## Étape 5 — Clôture & retour d'expérience

- Compléter le registre (mesures correctives, leçons).
- Plan d'action pour éviter la récurrence.

## Contenu minimal d'une notification

1. Nature de la violation (catégories et nombre approximatif de personnes/enregistrements).
2. Coordonnées du DPO.
3. Conséquences probables.
4. Mesures prises ou proposées.
