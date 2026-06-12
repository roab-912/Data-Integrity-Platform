# Analyse d'impact relative à la protection des données (AIPD / DPIA) — modèle

> Art. 35 RGPD. Ce document aide à **déterminer si une AIPD est obligatoire** puis, le cas échéant,
> fournit la trame de l'analyse. À compléter et faire valider par le DPO.

Dernière revue : 2026-06-12.

## 1. Faut-il réaliser une AIPD ?

Une AIPD est obligatoire si le traitement est « susceptible d'engendrer un risque élevé ». La CNIL
retient 9 critères ; **≥ 2 critères** déclenchent en général l'obligation.

| Critère CNIL | Concerné ? | Commentaire |
|---|---|---|
| Évaluation/scoring | Non | Pas de profilage |
| Décision automatisée à effet juridique | Non | Aucune |
| Surveillance systématique | Non | Pas de monitoring de personnes |
| Données sensibles / hautement personnelles | **Dépend du client** | Le `payload` peut en contenir (décidé par le client) |
| Données à grande échelle | **Possible** | Selon volume d'écritures |
| Croisement de données | Non | Pas de croisement |
| Personnes vulnérables | Non a priori | — |
| Usage innovant (ex. blockchain) | **Oui** | Ancrage on-chain d'empreintes |
| Blocage d'un droit / contrat | Non | — |

**Conclusion préliminaire :** au moins un critère « innovant » s'applique (blockchain). Si le service
traite **à grande échelle** des `payload` pouvant contenir des données sensibles, **≥ 2 critères**
sont réunis → **AIPD recommandée/obligatoire**. À trancher selon le volume et la nature réelle des
données traitées pour le compte des clients.

## 2. Description systématique du traitement

- **Finalité** : preuve d'intégrité/horodatage de données par ancrage cryptographique.
- **Flux** : API → hachage (`keccak256(entry_id‖payload)`) → arbre de Merkle L2/L1 → ancrage on-chain
  (Merkle root) + horodatage RFC 3161. Clair stocké hors-chaîne, effaçable.
- **Données** : compte (e-mail), contenu client (`payload`), empreintes.
- **Destinataires/sous-traitants** : voir `SOUS-TRAITANTS.md`.
- **Durées** : voir `RGPD.md` §2.

## 3. Nécessité & proportionnalité

- **Minimisation** : seul l'e-mail est exigé pour le compte ; on-chain limité aux empreintes.
- **Base légale** : contrat (compte), sous-traitance/instruction (contenu).
- **Droits** : information, accès, portabilité, effacement, rectification — implémentés.

## 4. Risques & mesures

| Risque | Impact | Mesures en place | Risque résiduel |
|---|---|---|---|
| Accès illégitime à la base | Élevé | Chiffrement au repos (déploiement), RBAC, secrets chiffrés, TLS | Faible/Moyen |
| Fuite de secrets via logs | Moyen | Redaction des logs (secrets + IP) | Faible |
| Ré-identification via empreinte conservée | Moyen | Sel UUID (122 bits), aucune PII on-chain, recommandation contractuelle (faible entropie) | **Résiduel** (faible entropie) |
| Impossibilité d'effacer on-chain | Élevé en théorie | Aucune donnée perso on-chain ; effacement du clair hors-chaîne rend l'empreinte non réversible | Faible |
| Violation de données | Élevé | Procédure `VIOLATION-DONNEES.md`, notifications 72 h | Maîtrisé |

## 5. Conclusion

- [ ] AIPD jugée **non requise** — justifier (faible échelle, pas de données sensibles).
- [ ] AIPD **requise** — compléter §2–4, faire valider par le DPO, réexaminer périodiquement.

> Réexaminer cette évaluation à chaque évolution majeure (nouveau sous-traitant, changement de
> volume/nature des données, nouvelle finalité).
