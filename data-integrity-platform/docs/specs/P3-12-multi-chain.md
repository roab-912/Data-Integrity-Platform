# P3-12 : Multi-chain configurable

## Contexte

Actuellement, l'instance supporte une seule blockchain L2 et une seule L1, configurees dans `anchoring.config.json`. Les deux sont sur Ethereum Sepolia en dev. Pour la production on-premise, differents clients peuvent avoir des besoins differents :
- L2 pas cher (Polygon, Arbitrum, Base) pour les ancrages horaires
- L1 haute securite (Ethereum mainnet) pour les ancrages journaliers
- Blockchain privee (Hyperledger Besu, Quorum) pour les cas air-gapped

## Objectif

Permettre de configurer plusieurs chaines L2 et la chaine L1, avec un deploiement de smart contract par chaine, et un routage configurable.

## Configuration

### `anchoring.config.json` -- nouveau format

```json
{
  "chains": {
    "polygon": {
      "type": "l2",
      "chain_id": 137,
      "contract_address": "0x...",
      "display_name": "Polygon Mainnet"
    },
    "arbitrum": {
      "type": "l2",
      "chain_id": 42161,
      "contract_address": "0x...",
      "display_name": "Arbitrum One"
    },
    "ethereum": {
      "type": "l1",
      "chain_id": 1,
      "contract_address": "0x...",
      "display_name": "Ethereum Mainnet"
    }
  },
  "routing": {
    "default_l2": "polygon",
    "l1": "ethereum"
  },
  "l2": {
    "cron": { "enabled": true, "schedule": "0 * * * *" }
  },
  "l1": {
    "cron": { "enabled": true, "schedule": "0 3 * * *" }
  }
}
```

### Variables d'environnement par chaine

```
CHAIN_POLYGON_RPC_URL=https://polygon-rpc.com
CHAIN_POLYGON_PRIVATE_KEY=0x...
CHAIN_ARBITRUM_RPC_URL=https://arb1.arbitrum.io/rpc
CHAIN_ARBITRUM_PRIVATE_KEY=0x...
CHAIN_ETHEREUM_RPC_URL=https://mainnet.infura.io/v3/KEY
CHAIN_ETHEREUM_PRIVATE_KEY=0x...
```

Pattern : `CHAIN_{NAME}_RPC_URL` et `CHAIN_{NAME}_PRIVATE_KEY`.

## Modele de donnees

### Modification des tables

Les colonnes `chain` existantes dans `anchors_l2`, `anchors_l1` et `blockchain_transactions` stockent deja le nom de la chaine. Pas de changement de schema necessaire.

### Ajout d'une table de reference

```sql
CREATE TABLE chain_config (
    name VARCHAR(50) PRIMARY KEY,
    type VARCHAR(2) NOT NULL CHECK (type IN ('l2', 'l1')),
    chain_id INT,
    contract_address VARCHAR(42) NOT NULL,
    display_name VARCHAR(100),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Peuplee au demarrage depuis la config.

## Implementation

### Registry de clients blockchain

Fichier : `services/anchoring/src/blockchain/registry.ts`

```typescript
export class ChainRegistry {
  private clients: Map<string, BlockchainClient> = new Map();

  init(config: ChainsConfig, env: Record<string, string>): void {
    for (const [name, chain] of Object.entries(config.chains)) {
      const rpcUrl = env[`CHAIN_${name.toUpperCase()}_RPC_URL`] || "";
      const privateKey = env[`CHAIN_${name.toUpperCase()}_PRIVATE_KEY`] || "";

      if (rpcUrl && privateKey) {
        this.clients.set(name, new BlockchainClient({
          ...chain,
          name,
          rpc_url: rpcUrl,
          private_key: privateKey,
        }));
      }
    }
  }

  getL2Client(): BlockchainClient | null {
    return this.clients.get(this.config.routing.default_l2) || null;
  }

  getL1Client(): BlockchainClient | null {
    return this.clients.get(this.config.routing.l1) || null;
  }

  getClient(chainName: string): BlockchainClient | null {
    return this.clients.get(chainName) || null;
  }

  listChains(): ChainInfo[] {
    return [...this.clients.entries()].map(([name, client]) => ({
      name,
      type: client.config.type,
      chain_id: client.config.chain_id,
      display_name: client.config.display_name,
      connected: client.isConnected(),
    }));
  }
}
```

### Impact sur le processor

Le `blockchain/processor.ts` doit router chaque transaction vers le bon client :

```typescript
// Avant : un seul client L2, un seul L1
// Apres : lookup par chain name dans la transaction
async function processTransaction(tx: BlockchainTransaction) {
  const client = registry.getClient(tx.chain);
  if (!client) throw new Error(`No client for chain: ${tx.chain}`);
  return client.submitTransaction(tx.merkle_root);
}
```

### Impact sur les preuves

Les preuves incluent deja les informations de chaine (`anchor.chain`). Pas de changement de format necessaire. Le verificateur standalone utilise ces informations pour la verification on-chain.

## API

### Endpoint de statut des chaines

```
GET /api/v1/anchors/chains    -- Liste les chaines configurees (scope: read)
```

```json
{
  "data": {
    "chains": [
      {
        "name": "polygon",
        "type": "l2",
        "chain_id": 137,
        "display_name": "Polygon Mainnet",
        "connected": true,
        "default": true
      },
      {
        "name": "ethereum",
        "type": "l1",
        "chain_id": 1,
        "display_name": "Ethereum Mainnet",
        "connected": true
      }
    ]
  }
}
```

## Retro-compatibilite

Le format de config actuel (avec `l2.blockchain` et `l1.blockchain` directement) reste supporte. Si `chains` n'est pas defini, le service construit automatiquement une config single-chain a partir de l'ancien format.

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/blockchain/registry.ts` | **Nouveau** -- registry multi-chain |
| `services/anchoring/src/blockchain/client.ts` | Refactoring pour supporter la registry |
| `services/anchoring/src/blockchain/processor.ts` | Routing par chain name |
| `services/anchoring/src/config.ts` | Parsing nouveau format + retro-compat |
| `services/anchoring/anchoring.config.json` | Section `chains` + `routing` |
| `services/anchoring/src/index.ts` | Init registry au demarrage |
| `services/api/src/routes/anchors.ts` | Endpoint `/chains` |
| `services/db/init/09-chain-config.sql` | **Nouveau** -- table `chain_config` |
| `docker-compose.yml` | Env vars par chaine |
