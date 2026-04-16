# Data Integrity Platform

Plateforme d'**horodatage et d'ancrage cryptographique** permettant de prouver l'existence, l'intégrité et l'antériorité de données arbitraires. Elle combine des arbres de Merkle, deux couches de blockchain Ethereum (L2 horaire + L1 journalier) et des horodatages qualifiés RFC 3161 compatibles eIDAS.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                        Clients                          │
│              (API key: dip_<uuid>)                      │
└───────────────────────┬─────────────────────────────────┘
                        │ HTTP  :3000
                        ▼
┌───────────────────────────────────────────────────────┐
│                    API Service                        │
│  • Écriture d'entrées (append-only)                   │
│  • Gestion des clés API + quota mensuel               │
│  • Déclenchement et consultation des ancrages         │
│  • Génération et téléchargement des preuves           │
│  • Vérification publique des preuves                  │
└──────────┬────────────────────────┬───────────────────┘
           │ SQL                    │ HTTP (interne)
           ▼                        ▼
┌─────────────────┐    ┌──────────────────────────────────┐
│  PostgreSQL 16  │    │        Anchoring Service          │
│                 │    │  • Construction arbres de Merkle  │
│  • entries      │    │  • Transactions blockchain L2/L1  │
│  • anchors_l2   │◄───│  • Horodatage RFC 3161 (TSA)      │
│  • anchors_l1   │    │  • Génération fichiers de preuve  │
│  • proof_jobs   │    │  • Jobs cron (L2: horaire,        │
│  • ...          │    │              L1: journalier)      │
└─────────────────┘    └──────────┬───────────────────────┘
                                  │
                    ┌─────────────┴──────────────┐
                    ▼                            ▼
             Ethereum L2                  Ethereum L1
          (Sepolia / rapide)          (Mainnet / pérenne)
```

---

## Démarrage rapide

### Prérequis

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) ≥ 24
- `docker compose` v2

### 1. Configurer l'environnement

```bash
cp .env.example .env
```

Renseigner a minima dans `.env` :

```env
ADMIN_API_KEY=<valeur-forte-et-aléatoire>
```

Pour l'ancrage blockchain (optionnel en développement) :

```env
L2_RPC_URL=https://sepolia.infura.io/v3/<token>
L2_PRIVATE_KEY=0x...
L2_CONTRACT_ADDRESS=0x...
L1_RPC_URL=https://mainnet.infura.io/v3/<token>
L1_PRIVATE_KEY=0x...
L1_CONTRACT_ADDRESS=0x...
```

### 2. Lancer la plateforme

```bash
docker compose up -d
```

Vérifier que tout est opérationnel :

```bash
curl http://localhost:3000/health
# {"data":{"status":"ok","database":"connected"}}
```

### 3. Premier flux complet

```bash
ADMIN_KEY="<votre-ADMIN_API_KEY>"

# Créer un client avec 500 écritures/mois
curl -X POST http://localhost:3000/api/v1/api-keys \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $ADMIN_KEY" \
  -d '{"client_id":"acme-corp","monthly_write_limit":500}'

# → {"data":{"client_id":"acme-corp","api_key":"dip_...","monthly_write_limit":500}}
CLIENT_KEY="dip_..."

# Soumettre une entrée
curl -X POST http://localhost:3000/api/v1/entries \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CLIENT_KEY" \
  -d '{"client_id":"acme-corp","payload":{"document":"contrat-001","montant":5000},"tags":["legal"]}'

# Déclencher l'ancrage L2
curl -X POST http://localhost:3000/api/v1/anchors/l2/trigger \
  -H "X-API-Key: $ADMIN_KEY"

# Générer une preuve
curl -X POST http://localhost:3000/api/v1/proofs/generate \
  -H "Content-Type: application/json" \
  -H "X-API-Key: $CLIENT_KEY" \
  -d '{"client_id":"acme-corp"}'

# Vérifier le statut du job (remplacer <job_id>)
curl http://localhost:3000/api/v1/proofs/jobs/<job_id> \
  -H "X-API-Key: $CLIENT_KEY"

# Télécharger la preuve (quand status=ready)
curl http://localhost:3000/api/v1/proofs/jobs/<job_id>/download \
  -H "X-API-Key: $CLIENT_KEY" -o proof.json

# Vérifier la preuve (route publique, aucune auth)
curl -X POST http://localhost:3000/api/v1/verify \
  -H "Content-Type: application/json" \
  -d @proof.json
```

---

## Documentation

| Document | Contenu |
|----------|---------|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Architecture, flows de données, modèle de données |
| [docs/API.md](docs/API.md) | Référence complète des endpoints avec exemples |
| [docs/DATABASE.md](docs/DATABASE.md) | Schéma de base de données, tables, contraintes |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Variables d'environnement, production, opérations |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Setup dev, tests, contributions |

Documentation interactive en ligne (une fois le serveur démarré) :

- **Swagger UI** : http://localhost:3000/docs/api
- **Algorithme cryptographique** : http://localhost:3000/docs/algorithm

---

## Cas d'usage

| Cas | Description |
|-----|-------------|
| Preuve d'antériorité | Prouver qu'un document existait avant une date donnée |
| Conformité légale | Horodatage qualifié eIDAS via RFC 3161 |
| Audit immuable | Registre d'actions ne pouvant pas être modifié après écriture |
| Multi-tenant SaaS | Isolation par client, quota d'usage indépendant |

---

## Licence

Propriétaire — tous droits réservés.
