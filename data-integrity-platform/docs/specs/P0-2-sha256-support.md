# P0-2 : Support SHA-256 en plus de keccak-256

**Statut :** a implementer
**Depend de :** P0-1 (RFC 3161) — done

## Contexte

L'ensemble de la chaine de hachage utilise **keccak-256** (natif Ethereum/ethers.js) :
- `data_hash` : `keccak256(UTF8(entry_id + deterministicStringify(payload)))`
- Noeuds Merkle : `keccak256(concat(left_bytes, right_bytes))`
- Hash des fichiers de preuve : `keccak256(UTF8(content))`

keccak-256 est optimal pour l'interaction blockchain, mais **SHA-256** est le standard de reference pour :
- Le Referentiel General de Securite (RGS) francais
- Les normes ETSI (EN 319 421, EN 319 422) pour les services d'horodatage
- Les requetes RFC 3161 (deja implemente P0-1, utilise toujours SHA-256 pour la TSA)
- La reconnaissance juridique internationale (hors ecosysteme blockchain)

## Objectif

Rendre l'algorithme de hash **configurable par instance**, en supportant `keccak-256` (default, retro-compatible) et `sha-256`. Le choix est fait au deploiement et s'applique a toute l'instance.

## Principes de conception

### Un algorithme par instance, pas par entree

Le choix keccak-256 vs sha-256 est une decision d'architecture au deploiement :
- **keccak-256** : installations ou la verification on-chain est prioritaire (blockchain-native)
- **sha-256** : installations orientees conformite juridique / eIDAS / ETSI

Mixer les algorithmes dans une meme instance compliquerait la verification et le format des preuves sans benefice reel.

### Retro-compatibilite

Les instances existantes (keccak-256) continuent de fonctionner sans changement. Le nouveau parametre a pour valeur par defaut `"keccak-256"`.

### Relation avec P0-1 (RFC 3161)

La requete TSA utilise **toujours SHA-256**, independamment de l'algorithme de l'instance :
- **Algo de l'instance** : hash des payloads, des noeuds Merkle, et des fichiers de preuve
- **Algo TSA** : hash de la merkle_root pour la requete RFC 3161 (toujours SHA-256 via `timestamp.service.ts`)

---

## Configuration

### Variable d'environnement

```
HASH_ALGORITHM=keccak-256    # ou sha-256
```

Transmise aux deux services via `docker-compose.yml`. C'est la source de verite.

### `anchoring.config.json`

Ajout du champ `hash_algorithm` :

```json
{
  "hash_algorithm": "keccak-256",
  "timestamp": { ... },
  "l2": { ... },
  "l1": { ... }
}
```

La variable d'environnement `HASH_ALGORITHM` surcharge le fichier de config.

### `docker-compose.yml`

```yaml
services:
  api:
    environment:
      HASH_ALGORITHM: ${HASH_ALGORITHM:-keccak-256}

  anchoring:
    environment:
      HASH_ALGORITHM: ${HASH_ALGORITHM:-keccak-256}
```

### `.env`

```
HASH_ALGORITHM=keccak-256
```

---

## Implementation

### 1. Module de hachage centralise — service anchoring

**Fichier :** `services/anchoring/src/shared/hash.ts`

Etat actuel :
```typescript
import { keccak256, toUtf8Bytes } from "ethers";

export function computeHash(entryId: string, payload: unknown): string {
  const canonical = deterministicStringify(payload);
  return keccak256(toUtf8Bytes(entryId + canonical));
}
```

Cible :
```typescript
import { keccak256 as ethersKeccak256, toUtf8Bytes, concat as ethersConcat } from "ethers";
import { createHash } from "crypto";

export type SupportedHashAlgorithm = "keccak-256" | "sha-256";

let currentAlgorithm: SupportedHashAlgorithm = "keccak-256";

export function setHashAlgorithm(algo: SupportedHashAlgorithm): void {
  currentAlgorithm = algo;
}

export function getHashAlgorithm(): SupportedHashAlgorithm {
  return currentAlgorithm;
}

/**
 * Hash une string UTF-8.
 */
export function hashUtf8(text: string): string {
  if (currentAlgorithm === "sha-256") {
    return "0x" + createHash("sha256").update(text, "utf-8").digest("hex");
  }
  return ethersKeccak256(toUtf8Bytes(text));
}

/**
 * Hash la concatenation de deux hash (noeuds Merkle).
 */
export function hashPair(left: string, right: string): string {
  if (currentAlgorithm === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
  }
  return ethersKeccak256(ethersConcat([left, right]));
}

// deterministicStringify reste inchange

export function computeHash(entryId: string, payload: unknown): string {
  const canonical = deterministicStringify(payload);
  return hashUtf8(entryId + canonical);
}

/**
 * Descripteur pour les fichiers de preuve.
 */
export function getAlgorithmDescriptor() {
  const fn = currentAlgorithm === "sha-256" ? "sha256" : "keccak256";
  return {
    data_hash: `${fn}(UTF8(entry_id + deterministicStringify(payload)))`,
    deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
    tree_nodes: `${fn}(concat(left_bytes, right_bytes))`,
  };
}
```

### 2. Module de hachage — service API

**Fichier :** `services/api/src/shared/hash.ts`

Meme refactoring que le service anchoring. Le module est identique (code partage).

### 3. Initialisation de l'algorithme au demarrage

**Fichier :** `services/anchoring/src/config.ts`

Ajout dans `buildConfig()` :
```typescript
import { setHashAlgorithm, type SupportedHashAlgorithm } from "./shared/hash";

function buildConfig() {
  const file = loadFileConfig();

  const hashAlgo = (process.env.HASH_ALGORITHM || file.hash_algorithm || "keccak-256") as SupportedHashAlgorithm;
  setHashAlgorithm(hashAlgo);

  return {
    hashAlgorithm: hashAlgo,
    // ... reste inchange
  };
}
```

**Fichier :** `services/api/src/config.ts`

```typescript
import { setHashAlgorithm, type SupportedHashAlgorithm } from "./shared/hash";

const hashAlgo = (process.env.HASH_ALGORITHM || "keccak-256") as SupportedHashAlgorithm;
setHashAlgorithm(hashAlgo);

export const config = {
  hashAlgorithm: hashAlgo,
  port: parseInt(process.env.PORT || "3000", 10),
  // ... reste inchange
};
```

### 4. MerkleTree

**Fichier :** `services/anchoring/src/merkle/tree.ts`

Etat actuel : importe `keccak256, concat` de ethers et definit un `hashPair` local.

Cible : importer `hashPair` et `getHashAlgorithm` depuis `../shared/hash`.

```typescript
// Avant
import { keccak256, concat } from "ethers";
function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}

// Apres
import { hashPair, getHashAlgorithm } from "../shared/hash";
```

Le `config` de l'arbre reflecte l'algo reel :
```typescript
private readonly config: MerkleTreeConfig = {
  hashFunction: getHashAlgorithm(),  // "keccak-256" ou "sha-256"
  leafEncoding: "raw-hash",
  paddingStrategy: "duplicate-last",
  sortLeaves: false,
};
```

Le `MerkleTree.verify()` statique utilise aussi le `hashPair` importe.

### 5. Fichiers de preuve

**Fichier :** `services/anchoring/src/services/proof.service.ts`

Etat actuel :
```typescript
import { keccak256, toUtf8Bytes } from "ethers";

const HASH_ALGORITHM = {
  data_hash: "keccak256(UTF8(entry_id + deterministicStringify(payload)))",
  deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
  tree_nodes: "keccak256(concat(left_bytes, right_bytes))",
};

// writeProofAndHash
const fileHash = keccak256(toUtf8Bytes(content));

// tree.config hardcode
tree: {
  config: {
    hash_function: "keccak-256",
    ...
  }
}

// buildTreeVisualization
node.computation = `keccak256(layer${prevLayer}[${leftIdx}] + layer${prevLayer}[${rightIdx}])`;
```

Cible :
```typescript
import { hashUtf8, getAlgorithmDescriptor, getHashAlgorithm } from "../shared/hash";

// HASH_ALGORITHM dynamique
function getHashAlgorithmBlock() {
  return getAlgorithmDescriptor();
}

// writeProofAndHash
const fileHash = hashUtf8(content);

// tree.config dynamique
tree: {
  config: {
    hash_function: getHashAlgorithm(),
    ...
  }
}

// buildTreeVisualization
const fn = getHashAlgorithm() === "sha-256" ? "sha256" : "keccak256";
node.computation = `${fn}(layer${prevLayer}[${leftIdx}] + layer${prevLayer}[${rightIdx}])`;
```

### 6. Creation d'entrees

**Fichier :** `services/api/src/services/entry.service.ts`

Etat actuel : `import { computeHash } from "../utils/hash"` — deja correct. `computeHash` utilisera l'algo configure via le module partage. **Pas de changement necessaire** au-dela du refactoring du module hash.

### 7. Route entries — HASH_ALGORITHM descriptor

**Fichier :** `services/api/src/routes/entries.ts`

Etat actuel :
```typescript
const HASH_ALGORITHM: HashAlgorithm = {
  data_hash: "keccak256(UTF8(entry_id + deterministicStringify(payload)))",
  deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
  tree_nodes: "keccak256(concat(left_bytes, right_bytes))",
};
```

Cible :
```typescript
import { getAlgorithmDescriptor } from "../shared/hash";

// Utilise dynamiquement dans la construction des preuves
const proof: SingleEntryProof = {
  hash_algorithm: getAlgorithmDescriptor(),
  // ...
};
```

Supprimer la constante `HASH_ALGORITHM` et importer `getAlgorithmDescriptor`.

### 8. Verification — cross-algo

**Fichier :** `services/api/src/routes/verify.ts`

**Point critique** : le verificateur doit pouvoir verifier des preuves generees avec un algorithme different de celui configure sur l'instance. La preuve contient `hash_algorithm.data_hash` qui indique la formule utilisee.

Etat actuel :
```typescript
import { keccak256, toUtf8Bytes, concat } from "ethers";

function recalculateDataHash(entryId: string, payload: unknown): string {
  const canonical = deterministicStringify(payload);
  return keccak256(toUtf8Bytes(entryId + canonical));
}

function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}
```

Cible — detection de l'algo depuis la preuve :
```typescript
import { createHash } from "crypto";
import { keccak256, toUtf8Bytes, concat } from "ethers";

function detectAlgoFromProof(proof: Record<string, unknown>): "keccak-256" | "sha-256" {
  // Lire hash_algorithm.data_hash ou tree.config.hash_function
  const hashAlgo = proof.hash_algorithm as { data_hash?: string } | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";

  const tree = proof.tree as { config?: { hash_function?: string } } | undefined;
  if (tree?.config?.hash_function === "sha-256") return "sha-256";

  return "keccak-256";
}

function recalculateDataHash(entryId: string, payload: unknown, algo: "keccak-256" | "sha-256"): string {
  const canonical = deterministicStringify(payload);
  const input = entryId + canonical;
  if (algo === "sha-256") {
    return "0x" + createHash("sha256").update(input, "utf-8").digest("hex");
  }
  return keccak256(toUtf8Bytes(input));
}

function hashPairWithAlgo(left: string, right: string, algo: "keccak-256" | "sha-256"): string {
  if (algo === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
  }
  return keccak256(concat([left, right]));
}
```

Le flux de verification :
1. Detecter l'algo depuis `hash_algorithm.data_hash` ou `tree.config.hash_function` de la preuve
2. Passer cet algo a `recalculateDataHash()` et `hashPairWithAlgo()`
3. La verification utilise l'algo de la preuve, **pas** l'algo de l'instance

Cela permet de verifier des preuves keccak-256 sur une instance sha-256 et vice versa.

### 9. Verification d'integrite des fichiers de preuve (downloads)

**Fichier :** `services/api/src/routes/anchors.ts`

Etat actuel — `readProofFileSafe()` :
```typescript
import { keccak256, toUtf8Bytes } from "ethers";
const actualHash = keccak256(toUtf8Bytes(content));
```

Cible :
```typescript
import { hashUtf8 } from "../shared/hash";
const actualHash = hashUtf8(content);
```

**Attention** : cette verification d'integrite doit utiliser l'algo de l'instance car le `file_hash` en base a ete calcule avec l'algo de l'instance au moment de la generation. Pour les fichiers anciens (keccak-256) sur une instance passee en sha-256, le hash ne correspondra pas. Voir section Migration.

### 10. Schema de la base de donnees

**Fichier :** `services/db/init/04-sha256-support.sql`

```sql
-- Colonne indicative : quel algorithme a ete utilise pour chaque ancrage
ALTER TABLE anchors_l2 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
ALTER TABLE anchors_l1 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';

-- Meme chose pour les fichiers de preuve (permet de savoir quel hash verifier)
ALTER TABLE proof_files ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
```

L'algo est ecrit a la creation de l'ancrage/fichier de preuve et ne change jamais apres.

### 11. Types partages

**Fichier :** `services/*/src/shared/types.ts`

```typescript
// Avant
export interface MerkleTreeConfig {
  hashFunction: "keccak-256";
  // ...
}

// Apres
export interface MerkleTreeConfig {
  hashFunction: "keccak-256" | "sha-256";
  // ...
}
```

### 12. OpenAPI / Swagger

**Fichier :** `services/api/src/openapi.ts`

Mettre a jour :
- Description globale : mentionner le support sha-256
- Schema `entrySchema.data_hash` : mettre a jour la description
- Schema `hashAlgorithmSchema` : valeurs dynamiques
- Schema `anchorL2Schema` / `anchorL1Schema` : ajouter `hash_algorithm` dans les proprietes
- Schema `tree_config.hashFunction` : `enum: ["keccak-256", "sha-256"]`

### 13. Documentation algorithme

**Fichier :** `services/api/src/routes/documentation.ts`

Ajouter une section expliquant le support dual keccak-256 / sha-256 :
- Le choix est fait au deploiement
- Les proprietes cryptographiques (collision resistance, preimage resistance) s'appliquent aux deux
- La verification cross-algo est supportee

---

## Migration / contraintes

### Pas de migration des donnees existantes

Si une instance passe de keccak-256 a sha-256 :
- Les anciennes entrees gardent leur `data_hash` en keccak-256
- Les nouvelles entrees auront un `data_hash` en sha-256
- Un ancrage L2 ne peut **pas** mixer les deux (le Merkle tree utilise un seul algo)
- Les entrees keccak-256 en `pending` doivent etre ancrees **avant** le changement d'algo

**Recommandation** : le changement d'algorithme se fait a l'installation initiale, pas en cours de route. Si necessaire : drainer les entries pending, changer l'algo, redemarrer.

### Verification des fichiers de preuve anciens

Les fichiers de preuve dont le `file_hash` a ete calcule en keccak-256 ne passeront plus la verification d'integrite si l'instance passe en sha-256. Solution : la colonne `proof_files.hash_algorithm` permet d'utiliser le bon algo pour la verification :

```typescript
async function readProofFileSafe(filePath: string, expectedHash: string, fileAlgo: string): Promise<string> {
  // ...
  const actualHash = fileAlgo === "sha-256" ? hashUtf8Sha256(content) : hashUtf8Keccak(content);
  // ...
}
```

---

## Tests

### Tests unitaires (`hash.test.ts`)

- `hashUtf8("test")` retourne le bon resultat pour chaque algo
- `hashPair(a, b)` est coherent pour chaque algo
- `computeHash(entryId, payload)` produit des hashes differents selon l'algo
- `computeHash(entryId, payload)` produit le meme hash pour un meme entryId+payload avec le meme algo
- Deux entryIds differents + meme payload = hashes differents (nonce)

### Tests unitaires (`tree.test.ts`)

- Construire un arbre avec SHA-256, verifier les preuves
- Construire un arbre avec keccak-256, verifier les preuves
- `tree.config.hashFunction` reflecte l'algo configure

### Tests d'integration

- Creer une entree avec SHA-256, declencher un ancrage L2, verifier que la preuve est coherente
- Verifier qu'une preuve SHA-256 est validee par `/api/v1/verify`
- Verifier qu'une preuve keccak-256 reste validee meme si l'instance est en SHA-256 (cross-verification)
- Verifier que l'ancrage L2 ecrit `hash_algorithm = "sha-256"` en base

---

## Fichiers impactes — recapitulatif

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/shared/hash.ts` | Refactoring complet — multi-algo, `hashUtf8`, `hashPair`, `getAlgorithmDescriptor` |
| `services/api/src/shared/hash.ts` | Meme refactoring |
| `services/anchoring/src/merkle/tree.ts` | Import `hashPair` depuis shared/hash, `config.hashFunction` dynamique |
| `services/anchoring/src/services/proof.service.ts` | `HASH_ALGORITHM` dynamique, `writeProofAndHash` utilise `hashUtf8`, tree.config dynamique, computation labels dynamiques |
| `services/anchoring/src/services/anchor.service.ts` | Ecrire `hash_algorithm` dans les INSERT anchors_l2 / anchors_l1 |
| `services/anchoring/src/config.ts` | Lire `HASH_ALGORITHM`, appeler `setHashAlgorithm()` |
| `services/anchoring/anchoring.config.json` | Ajout champ `hash_algorithm` |
| `services/api/src/config.ts` | Lire `HASH_ALGORITHM`, appeler `setHashAlgorithm()` |
| `services/api/src/routes/entries.ts` | Supprimer constante `HASH_ALGORITHM`, utiliser `getAlgorithmDescriptor()` |
| `services/api/src/routes/verify.ts` | Detection algo depuis la preuve, `recalculateDataHash` et `hashPair` avec algo parametre |
| `services/api/src/routes/anchors.ts` | `readProofFileSafe` : hash d'integrite avec l'algo du fichier |
| `services/api/src/openapi.ts` | Descriptions, enums, nouveau champ `hash_algorithm` dans les schemas d'ancrage |
| `services/api/src/routes/documentation.ts` | Section dual-algo |
| `services/*/src/shared/types.ts` | `MerkleTreeConfig.hashFunction` : union type |
| `services/db/init/04-sha256-support.sql` | **Nouveau** — colonne `hash_algorithm` sur anchors_l2, anchors_l1, proof_files |
| `docker-compose.yml` | Variable `HASH_ALGORITHM` sur api + anchoring |
| `.env` | `HASH_ALGORITHM=keccak-256` |

---

## Ordre d'implementation recommande

1. **Module hash** (`shared/hash.ts` x2) — fondation, tout en depend
2. **Config** (`config.ts` x2, `anchoring.config.json`, `docker-compose.yml`, `.env`)
3. **MerkleTree** (`tree.ts`) — import hashPair, config dynamique
4. **Proof service** (`proof.service.ts`) — descripteur, file hash, tree config, computation labels
5. **Anchor service** (`anchor.service.ts`) — ecrire hash_algorithm en base
6. **SQL** (`04-sha256-support.sql`) — colonnes hash_algorithm
7. **Entry creation** — deja correct via computeHash
8. **Route entries** (`entries.ts`) — getAlgorithmDescriptor
9. **Route anchors** (`anchors.ts`) — readProofFileSafe multi-algo
10. **Route verify** (`verify.ts`) — cross-algo detection + verification
11. **Types** (`types.ts`) — union type
12. **OpenAPI** (`openapi.ts`) — descriptions et schemas
13. **Documentation** (`documentation.ts`) — section dual-algo
14. **Tests**
