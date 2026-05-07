# Data Integrity Platform

Plateforme on-premise d'intégrité des données par ancrage blockchain, développée par ROAB.

## Principe

Les données soumises via l'API sont hashées, organisées en arbres de Merkle, puis ancrées sur blockchain (L2 et L1). Chaque entrée dispose d'une preuve cryptographique vérifiable de manière indépendante.

## Architecture

```
┌──────────┐     ┌────────────┐     ┌────────────┐
│  Client   │────▶│   API      │────▶│ Anchoring  │
│           │     │  :3000     │     │  :3001     │
└──────────┘     └─────┬──────┘     └─────┬──────┘
                       │                   │
                       ▼                   ▼
                 ┌──────────┐     ┌──────────────┐
                 │ Postgres │     │  Blockchain  │
                 │  :5432   │     │   L2 / L1    │
                 └──────────┘     └──────────────┘
```

### Services

| Service      | Description                                                  |
|-------------|--------------------------------------------------------------|
| **api**      | API REST pour soumettre des données et récupérer des preuves |
| **anchoring**| Construit les arbres de Merkle et ancre les racines on-chain |
| **db**       | PostgreSQL 16 pour le stockage des entrées et des ancres     |

### Smart Contract

`DataIntegrityAnchor.sol` -- contrat Solidity déployé on-chain pour stocker les racines Merkle avec horodatage.

## Prérequis

- Docker & Docker Compose
- Node.js (pour le développement local)
- Accès à un noeud RPC blockchain (L2 et/ou L1)

## Lancement

```bash
cd data-integrity-platform
docker compose up --build
```

L'API est accessible sur `http://localhost:3000`, la base de données sur le port `5432`.

## Configuration

Les variables d'environnement sont définies dans `.env` :

| Variable                        | Description                          |
|--------------------------------|--------------------------------------|
| `L2_RPC_URL`                   | URL du noeud RPC L2                  |
| `L2_PRIVATE_KEY`               | Clé privée pour les transactions L2  |
| `L1_RPC_URL`                   | URL du noeud RPC L1                  |
| `L1_PRIVATE_KEY`               | Clé privée pour les transactions L1  |
| `BLOCKCHAIN_PROCESSOR_INTERVAL`| Intervalle de traitement (ms)        |
| `BLOCKCHAIN_TX_TIMEOUT`        | Timeout des transactions (ms)        |

## Structure du projet

```
data-integrity-platform/
├── contracts/          # Smart contract Solidity + ABI
├── services/
│   ├── api/            # Service API REST (TypeScript)
│   ├── anchoring/      # Service d'ancrage blockchain (TypeScript)
│   └── db/             # Scripts d'initialisation PostgreSQL
├── shared/             # Types et utilitaires partagés
├── docs/               # Documentation
└── docker-compose.yml
```

## Types de preuves

- **L2 Anchor Proof** -- preuve d'ancrage d'un batch sur L2
- **L1 Anchor Proof** -- preuve d'ancrage agrégé sur L1
- **Single Entry Proof** -- preuve complète pour une entrée individuelle (L2 + L1)

## Workflow Git

- `develop` -- branche de développement actif
- `master` -- versions stables, taguées après PR depuis `develop`

## License and reuse

**Copyright © Rémi Barbier. All rights reserved.**

This repository is published for the purposes of transparency, peer review,
and reproducibility. **No open-source licence is granted.** The absence of a
permissive licence (such as MIT, Apache-2.0, BSD, or GPL) is intentional:
this work is *not* free or open-source software in the legal sense of those
terms, and the author retains the entirety of the rights conferred by the
French *Code de la propriété intellectuelle* and, where applicable, the
Berne Convention.

Permitted, without prior written consent:

* viewing the source on this hosting platform;
* citing this work in academic or professional publications, with proper
  attribution to the author and a stable reference to this repository;
* executing the code locally for the **sole purpose of personal study,
  scientific verification, or reproduction of any results published herein**,
  in a private, non-commercial setting;
* quoting short excerpts (limited and non-substantial, in the sense of *fair
  use* / *courte citation*) within a properly attributed publication.

Not permitted, absent prior written authorisation from the author:

* redistribution, in source or compiled form, in whole or in part;
* the production of derivative works (forks, ports, refactorings,
  translations, integrations into other codebases);
* any commercial use, whether direct or indirect, including in
  proof-of-concept pilots, internal tooling, or hosted services;
* the use of this work, in whole or in part, to train, fine-tune, or
  otherwise inform the behaviour of automated systems (machine-learning
  models, code-generation models, retrieval-augmented systems);
* the removal or alteration of authorship, copyright, or licensing notices.

Requests for any use beyond the permissions enumerated above must be
addressed in writing to the author; such requests will be considered on a
case-by-case basis.

This notice is provided in good faith and is not intended to be exhaustive;
no clause of this section shall be construed to grant, by implication,
estoppel, or otherwise, any licence under any patent, trademark, copyright,
or other intellectual property right, except as explicitly stated above.

