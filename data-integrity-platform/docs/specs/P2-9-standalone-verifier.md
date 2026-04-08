# P2-9 : Verificateur Standalone

## Contexte

La verification des preuves se fait actuellement via l'endpoint `POST /api/v1/verify` de l'API. Cela signifie qu'un tiers qui recoit un fichier de preuve doit faire confiance a l'instance qui l'a emis pour le verifier. C'est un probleme de credibilite : la valeur probatoire d'une preuve repose sur la capacite d'un tiers independant a la verifier sans aucune dependance a l'emetteur.

## Objectif

Fournir un outil CLI autonome qui verifie un fichier de preuve JSON sans aucun acces a l'API ni a la base de donnees. L'outil ne depend que du fichier de preuve et, optionnellement, d'un acces RPC a la blockchain.

## Perimetre de verification

| Verification | Source | Requis |
|-------------|--------|--------|
| Integrite payload -> data_hash | Fichier de preuve | Oui |
| Preuve Merkle L2 (leaf -> root) | Fichier de preuve | Oui |
| Preuve Merkle L1 (L2 root -> L1 root) | Fichier de preuve | Si present |
| Horodatage RFC 3161 (signature TSA) | Token dans la preuve | Si present |
| Signature du fichier (cachet serveur) | Signature dans la preuve | Si present |
| Existence on-chain L2 | Blockchain RPC | Optionnel |
| Existence on-chain L1 | Blockchain RPC | Optionnel |

## Architecture

### Package independant

Le verificateur est un package npm independant, dans le repo mais sans dependance aux services :

```
data-integrity-platform/
├── services/
├── verifier/                    <-- Nouveau package
│   ├── package.json
│   ├── tsconfig.json
│   ├── src/
│   │   ├── index.ts             -- CLI entrypoint
│   │   ├── verify.ts            -- Logique de verification
│   │   ├── crypto/
│   │   │   ├── hash.ts          -- keccak-256 + sha-256
│   │   │   ├── merkle.ts        -- Reconstruction de root
│   │   │   ├── rfc3161.ts       -- Verification token TSA
│   │   │   └── signature.ts     -- Verification Ed25519/ECDSA
│   │   ├── blockchain/
│   │   │   └── on-chain.ts      -- Lecture smart contract
│   │   └── types.ts
│   └── bin/
│       └── verify-proof         -- Script executable
```

### Dependances minimales

```json
{
  "name": "@roab/integrity-verifier",
  "version": "1.0.0",
  "bin": { "verify-proof": "./bin/verify-proof" },
  "dependencies": {
    "ethers": "^6.0.0",
    "asn1js": "^3.0.0",
    "pkijs": "^3.0.0"
  }
}
```

Pas de dependance a Express, pg, node-cron, etc.

## Interface CLI

```bash
# Verification complete (hors blockchain)
verify-proof proof_entry_abc123.json

# Avec verification on-chain
verify-proof proof_entry_abc123.json --rpc-l2 https://sepolia.infura.io/v3/KEY --rpc-l1 https://mainnet.infura.io/v3/KEY

# Verification d'un batch L2
verify-proof proof_l2_anchor123.json

# Verification d'un batch L1
verify-proof proof_l1_anchor456.json

# Verification de preuves groupees par client
verify-proof proofs_client_acme.json

# Mode verbose
verify-proof proof.json --verbose

# Sortie JSON (pour integration CI/scripts)
verify-proof proof.json --json
```

### Sortie standard

```
Verifying: proof_entry_abc123.json
Type: single_entry_proof (v1.1)
Entry: abc123 (client: acme-corp)

[PASS] Payload integrity: data_hash matches payload
[PASS] L2 Merkle proof: leaf -> root verified
[PASS] L1 Merkle proof: L2 root -> L1 root verified
[PASS] RFC 3161 timestamp: TSA signature valid (2026-04-08T14:30:00Z)
[PASS] Proof signature: Ed25519 signature valid
[SKIP] On-chain L2: no RPC URL provided (use --rpc-l2)
[SKIP] On-chain L1: no RPC URL provided (use --rpc-l1)

Result: VALID (5/5 checks passed, 2 skipped)
```

### Sortie JSON

```json
{
  "file": "proof_entry_abc123.json",
  "type": "single_entry_proof",
  "version": "1.1",
  "valid": true,
  "checks": {
    "payload_integrity": { "status": "pass" },
    "l2_merkle_proof": { "status": "pass", "root": "0x..." },
    "l1_merkle_proof": { "status": "pass", "root": "0x..." },
    "rfc3161_timestamp": { "status": "pass", "timestamp": "2026-04-08T14:30:00Z", "tsa": "freetsa.org" },
    "proof_signature": { "status": "pass", "algorithm": "ed25519" },
    "onchain_l2": { "status": "skip", "reason": "no RPC URL" },
    "onchain_l1": { "status": "skip", "reason": "no RPC URL" }
  }
}
```

## Implementation

### Logique de verification

```typescript
// verifier/src/verify.ts

export interface VerificationResult {
  valid: boolean;
  checks: Record<string, CheckResult>;
  errors: string[];
}

interface CheckResult {
  status: "pass" | "fail" | "skip";
  details?: Record<string, unknown>;
  error?: string;
}

export async function verifyProofFile(
  filePath: string,
  options: { rpcL2?: string; rpcL1?: string; verbose?: boolean },
): Promise<VerificationResult> {
  const content = fs.readFileSync(filePath, "utf-8");
  const proof = JSON.parse(content);

  // Route vers le bon verificateur selon le type
  switch (proof.type) {
    case "single_entry_proof":
      return verifySingleEntryProof(proof, options);
    case "l2_anchor_proof":
      return verifyL2BatchProof(proof, options);
    case "l1_anchor_proof":
      return verifyL1BatchProof(proof, options);
    default:
      // Essayer le format client proofs (array)
      if (proof.data?.proofs || proof.proofs) {
        return verifyClientProofs(proof.data || proof, options);
      }
      throw new Error(`Unknown proof type: ${proof.type}`);
  }
}
```

### Detection automatique de l'algorithme

Le verificateur lit `hash_algorithm.data_hash` ou `tree.config.hash_function` pour determiner quel algorithme utiliser :

```typescript
function detectHashAlgorithm(proof: Record<string, unknown>): "keccak-256" | "sha-256" {
  const hashAlgo = proof.hash_algorithm as Record<string, string> | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";
  const treeConfig = (proof.tree as Record<string, unknown>)?.config as Record<string, string> | undefined;
  if (treeConfig?.hash_function === "sha-256") return "sha-256";
  return "keccak-256"; // default
}
```

### Verification on-chain

```typescript
// verifier/src/blockchain/on-chain.ts
import { JsonRpcProvider, Contract } from "ethers";

const ABI = ["function getAnchor(bytes32 root) view returns (uint256)"];

export async function verifyOnChain(
  rpcUrl: string,
  contractAddress: string,
  merkleRoot: string,
): Promise<{ exists: boolean; timestamp: number }> {
  const provider = new JsonRpcProvider(rpcUrl);
  const contract = new Contract(contractAddress, ABI, provider);
  const timestamp = await contract.getAnchor(merkleRoot);
  return {
    exists: timestamp > 0n,
    timestamp: Number(timestamp),
  };
}
```

L'adresse du contrat est lue depuis la preuve (champ `anchor.chain` + metadata) ou fournie en CLI (`--contract-l2`, `--contract-l1`).

## Distribution

### npm (futur)

```bash
npm install -g @roab/integrity-verifier
verify-proof my-proof.json
```

### Docker (pour on-premise)

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY verifier/ .
RUN npm ci && npm run build
ENTRYPOINT ["node", "dist/index.js"]
```

```bash
docker run --rm -v $(pwd)/proof.json:/proof.json roab/verifier /proof.json
```

### Inclusion dans le compose (optionnel)

Le verificateur n'est pas un service permanent. Il peut etre lance a la demande via `docker compose run`.

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `verifier/` | **Nouveau** -- package complet |
| `verifier/package.json` | Dependances minimales |
| `verifier/src/index.ts` | CLI entrypoint |
| `verifier/src/verify.ts` | Logique de verification |
| `verifier/src/crypto/hash.ts` | keccak-256 + sha-256 |
| `verifier/src/crypto/merkle.ts` | Reconstruction Merkle |
| `verifier/src/crypto/rfc3161.ts` | Verification token TSA |
| `verifier/src/crypto/signature.ts` | Verification signature |
| `verifier/src/blockchain/on-chain.ts` | Lecture smart contract |
