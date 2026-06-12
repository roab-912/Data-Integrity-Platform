# Liste des sous-traitants ultérieurs (sous-processeurs)

> Référencée par le DPA (`DPA.md`) et la politique de confidentialité (`/privacy`).
> À tenir à jour. Toute modification doit être notifiée aux clients (responsables de
> traitement) conformément à l'art. 28.2 RGPD.

Dernière mise à jour : 2026-06-12.

| Sous-processeur | Service fourni | Données transmises | Localisation | Garanties de transfert |
|---|---|---|---|---|
| **[Hébergeur]** (ex. OVH, Scaleway, AWS…) | Hébergement applicatif & base de données | Toutes les tables (compte, écritures, abonnements) | **[UE / à préciser]** | [Intra-UE / CCT si hors-UE] |
| **Stripe** | Paiement & facturation | E-mail, données de paiement, identifiants d'abonnement | États-Unis / UE | Clauses contractuelles types (CCT) + DPF |
| **[Fournisseur RPC]** (ex. Infura, Alchemy, nœud propre) | Diffusion des transactions d'ancrage | **Empreintes uniquement** (Merkle roots, hash de tx) — aucune donnée personnelle | [À préciser] | N/A (pas de donnée personnelle) |
| **Autorité d'horodatage RFC 3161** (par défaut `freetsa.org`, auto-hébergeable) | Contre-signature temporelle | **Hash uniquement** du Merkle root — aucune donnée personnelle | [À préciser] | N/A (pas de donnée personnelle) |

## Notes

- Les **explorateurs blockchain** (Etherscan, Arbiscan) ne sont pas des sous-processeurs : aucune
  donnée n'est transmise par nos serveurs ; ce sont des liens ouverts côté navigateur de l'utilisateur.
- La **blockchain publique** (Ethereum / Arbitrum Sepolia) reçoit uniquement des **racines de Merkle**.
  Elle n'est pas un sous-processeur au sens classique (réseau décentralisé) et ne reçoit aucune
  donnée personnelle.
- En cas d'ajout/remplacement d'un sous-processeur traitant des données personnelles, informer les
  clients **avant** la mise en production effective et leur laisser un droit d'objection (cf. DPA).
