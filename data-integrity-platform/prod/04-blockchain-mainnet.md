# 04 — Ancrage blockchain mainnet 🔴

**Bloquant pour la valeur des preuves.** L'ancrage pointe actuellement sur des **testnets**
(Sepolia). Une ancre sur testnet n'a aucune valeur juridique ni économique (réseau réinitialisable,
jetons sans valeur). Pour vendre de la « preuve opposable », il faut ancrer sur de vraies chaînes.

## État actuel (cf. `docs/DEPLOYMENT.md`, `docker-compose.yml`)
- L2 par défaut : `ethereum sepolia` / chain id `11155111` (le vérificateur référence Arbitrum Sepolia).
- L1 par défaut : `ethereum sepolia`.
- TSA par défaut : `freetsa.org` (gratuite, **non qualifiée** eIDAS).

## À faire

### Choix d'architecture
- [ ] Choisir les réseaux cibles. Recommandé : **L2 = Arbitrum One** (coût faible, ancrage horaire)
      + **L1 = Ethereum mainnet** (ancrage journalier d'agrégats, forte valeur probante).
- [ ] Évaluer le **coût en gas** (surtout L1 mainnet) et la fréquence des crons
      (`L2_CRON_SCHEDULE`, `L1_CRON_SCHEDULE`).

### Déploiement & configuration
- [ ] Déployer les smart contracts d'ancrage sur L2 et L1 ; noter `L2_CONTRACT_ADDRESS` / `L1_CONTRACT_ADDRESS`.
- [ ] Accès RPC fiable (Alchemy / Infura / nœud propre) : `L1_RPC_URL`, `L2_RPC_URL`.
- [ ] Comptes payeurs financés (ETH L1, ETH/L2) ; `L1_PRIVATE_KEY` / `L2_PRIVATE_KEY` en **secret manager**.
- [ ] Mettre à jour `L1_CHAIN` / `L1_CHAIN_ID` / `L2_CHAIN` / `L2_CHAIN_ID` en cohérence.
- [ ] Mettre à jour les **URL RPC par défaut du vérificateur** (`tools/verifier-gui/`, page `/download`)
      pour qu'il vérifie on-chain sur les bons réseaux.

### Conformité horodatage
- [ ] Passer à une **TSA qualifiée eIDAS** (`TSA_URL`, ex. DigiCert/Sectigo) pour renforcer
      l'opposabilité (voir fiche [05](05-legal-compliance.md)).

### Surveillance
- [ ] Alerte sur le **solde** des comptes payeurs (anti-rupture de gas).
- [ ] Surveiller `GET /api/v1/anchors/blockchain/status` (échecs, transactions en attente).

## Vérification
- [ ] Une écriture est ancrée L2 puis agrégée L1 sur le réseau cible (txn visibles sur l'explorer).
- [ ] Le vérificateur hors-ligne confirme l'ancrage on-chain via les RPC de production.
