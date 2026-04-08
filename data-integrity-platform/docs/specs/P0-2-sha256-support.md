# P0-2 : Support SHA-256 en plus de keccak-256

## Contexte

Actuellement, l'ensemble de la chaine de hachage utilise **keccak-256** (natif Ethereum/ethers.js) :
- `data_hash` : `keccak256(UTF8(deterministicStringify(payload)))`
- Noeuds Merkle : `keccak256(concat(left, right))`
- Hash des fichiers de preuve : `keccak256(UTF8(content))`

keccak-256 est optimal pour l'interaction blockchain, mais **SHA-256** est le standard de reference pour :
- Le Referentiel General de Securite (RGS) francais
- Les normes ETSI (EN 319 421, EN 319 422) pour les services d'horodatage
- Les requetes RFC 3161 (spec P0-1)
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

## Configuration

### `anchoring.config.json`

```json
{
  "hash_algorithm": "keccak-256",
  "timestamp": { ... },
  "l2": { ... },
  "l1": { ... }
}
```

Valeurs acceptees : `"keccak-256"` | `"sha-256"`

### Variable d'environnement

`HASH_ALGORITHM` (surcharge le fichier de config). Valeurs : `keccak-256`, `sha-256`.

## Implementation

### Module de hachage centralise

Fichier : `services/anchoring/src/utils/hash.ts` (modification du fichier existant)

Actuellement :
```typescript
// Utilisation directe de ethers.keccak256 partout
import { keccak256, toUtf8Bytes, concat } from "ethers";
```

Cible :
```typescript
import { keccak256 as ethersKeccak256, concat as ethersConcat, toUtf8Bytes } from "ethers";
import { createHash } from "crypto";

export type HashAlgorithm = "keccak-256" | "sha-256";

let currentAlgorithm: HashAlgorithm = "keccak-256";

export function setHashAlgorithm(algo: HashAlgorithm): void {
  currentAlgorithm = algo;
}

export function getHashAlgorithm(): HashAlgorithm {
  return currentAlgorithm;
}

/**
 * Hash un buffer/hex string avec l'algorithme configure.
 * Retourne un hash 0x-prefixed de 66 caracteres.
 */
export function hashBytes(data: string | Buffer): string {
  if (currentAlgorithm === "keccak-256") {
    return ethersKeccak256(typeof data === "string" ? data : "0x" + data.toString("hex"));
  }
  const input = typeof data === "string"
    ? Buffer.from(data.replace("0x", ""), "hex")
    : data;
  return "0x" + createHash("sha256").update(input).digest("hex");
}

/**
 * Hash une string UTF-8 avec l'algorithme configure.
 */
export function hashUtf8(text: string): string {
  if (currentAlgorithm === "keccak-256") {
    return ethersKeccak256(toUtf8Bytes(text));
  }
  return "0x" + createHash("sha256").update(text, "utf-8").digest("hex");
}

/**
 * Hash la concatenation de deux hash (pour les noeuds Merkle).
 */
export function hashPair(left: string, right: string): string {
  if (currentAlgorithm === "keccak-256") {
    return ethersKeccak256(ethersConcat([left, right]));
  }
  const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
  const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
  return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
}

/**
 * Description de l'algorithme pour les fichiers de preuve.
 */
export function getHashAlgorithmDescriptor() {
  const algo = currentAlgorithm === "keccak-256" ? "keccak256" : "sha256";
  return {
    data_hash: `${algo}(UTF8(deterministicStringify(payload)))`,
    deterministicStringify: "JSON.stringify with recursive alphabetical key sorting",
    tree_nodes: `${algo}(concat(left_bytes, right_bytes))`,
  };
}
```

### Le meme module cote API

Fichier : `services/api/src/utils/hash.ts` (modification)

Le service API a besoin du meme module pour :
- Recalculer les `data_hash` a la creation d'entree
- Verifier les preuves dans `/api/v1/verify`

L'API lit sa config via une variable d'environnement `HASH_ALGORITHM` transmise dans `docker-compose.yml`.

### Impact sur `MerkleTree`

Fichier : `services/anchoring/src/merkle/tree.ts`

```typescript
// Avant
import { keccak256, concat } from "ethers";
function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}

// Apres
import { hashPair, getHashAlgorithm } from "../utils/hash";
// hashPair est importe directement -- plus de dependance a ethers ici

// Le config reflette l'algo reel
private readonly config: MerkleTreeConfig = {
  hashFunction: getHashAlgorithm(),  // "keccak-256" ou "sha-256"
  leafEncoding: "raw-hash",
  paddingStrategy: "duplicate-last",
  sortLeaves: false,
};
```

### Impact sur la creation d'entrees

Fichier : `services/api/src/services/entry.service.ts`

```typescript
// Avant
import { keccak256, toUtf8Bytes } from "ethers";
const dataHash = keccak256(toUtf8Bytes(deterministicStringify(payload)));

// Apres
import { hashUtf8 } from "../utils/hash";
const dataHash = hashUtf8(deterministicStringify(payload));
```

### Impact sur la verification (`/api/v1/verify`)

Fichier : `services/api/src/routes/verify.ts`

```typescript
// Avant
import { keccak256, toUtf8Bytes, concat } from "ethers";
function hashPair(left: string, right: string): string {
  return keccak256(concat([left, right]));
}
function recalculateDataHash(payload: unknown): string {
  return keccak256(toUtf8Bytes(deterministicStringify(payload)));
}

// Apres
import { hashPair, hashUtf8 } from "../utils/hash";
function recalculateDataHash(payload: unknown): string {
  return hashUtf8(deterministicStringify(payload));
}
```

**Cas particulier** : la verification doit pouvoir verifier des preuves generees avec un algorithme different de celui configure. La preuve contient `hash_algorithm.data_hash` et `tree.config.hash_function` qui indiquent l'algorithme utilise. Le verificateur doit :

1. Lire l'algo depuis la preuve
2. Utiliser temporairement cet algo pour la verification
3. Revenir a l'algo de l'instance

```typescript
function recalculateDataHash(payload: unknown, proofAlgo?: string): string {
  // Si la preuve indique un algo specifique, l'utiliser
  if (proofAlgo && proofAlgo.includes("sha256")) {
    return "0x" + createHash("sha256").update(deterministicStringify(payload), "utf-8").digest("hex");
  }
  if (proofAlgo && proofAlgo.includes("keccak256")) {
    return keccak256(toUtf8Bytes(deterministicStringify(payload)));
  }
  // Sinon utiliser l'algo configure
  return hashUtf8(deterministicStringify(payload));
}
```

### Impact sur les fichiers de preuve

Fichier : `services/anchoring/src/services/proof.service.ts`

Le `HASH_ALGORITHM` descriptor est deja inclus dans les preuves. Il suffit d'utiliser `getHashAlgorithmDescriptor()` au lieu du literal actuel :

```typescript
// Avant
const HASH_ALGORITHM = {
  data_hash: "keccak256(UTF8(deterministicStringify(payload)))",
  ...
};

// Apres
import { getHashAlgorithmDescriptor } from "../utils/hash";
// Utilise dynamiquement dans generateL2ProofFile / generateL1ProofFile
const proofFile = {
  hash_algorithm: getHashAlgorithmDescriptor(),
  ...
};
```

Le champ `tree.config.hash_function` doit egalement refleter l'algo :
```json
{
  "tree": {
    "config": {
      "hash_function": "sha-256",
      ...
    }
  }
}
```

### Impact sur le hash des fichiers de preuve

Le hash d'integrite des fichiers de preuve (`proof_files.file_hash`) utilise aussi l'algo configure :

```typescript
// Avant (proof.service.ts, writeProofAndHash)
const fileHash = keccak256(toUtf8Bytes(content));

// Apres
import { hashUtf8 } from "../utils/hash";
const fileHash = hashUtf8(content);
```

## Docker Compose

```yaml
services:
  api:
    environment:
      HASH_ALGORITHM: ${HASH_ALGORITHM:-keccak-256}
      
  anchoring:
    environment:
      HASH_ALGORITHM: ${HASH_ALGORITHM:-keccak-256}
```

Variable dans `.env` :
```
HASH_ALGORITHM=keccak-256
```

## Migration / contraintes

### Pas de migration des donnees existantes

Si une instance passe de keccak-256 a sha-256 :
- Les anciennes entrees gardent leur `data_hash` en keccak-256
- Les nouvelles entrees auront un `data_hash` en sha-256
- Un ancrage L2 ne peut **pas** mixer les deux (le Merkle tree utilise un seul algo)
- Les entrees keccak-256 en `pending` doivent etre ancrees **avant** le changement d'algo, ou bien supprimees

**Recommandation** : le changement d'algorithme se fait a l'installation, pas en cours de route. Si necessaire, drainer les entries pending avant de changer.

### Colonne indicative en base

Ajouter une colonne `hash_algorithm` sur la table `anchors_l2` et `anchors_l1` pour savoir quel algo a ete utilise pour chaque ancrage :

```sql
ALTER TABLE anchors_l2 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
ALTER TABLE anchors_l1 ADD COLUMN hash_algorithm VARCHAR(20) NOT NULL DEFAULT 'keccak-256';
```

## Tests

### Tests unitaires

- `hash.test.ts` : verifier que `hashUtf8("test")` retourne le bon resultat pour chaque algo
- `hash.test.ts` : verifier que `hashPair(a, b)` est coherent pour chaque algo
- `tree.test.ts` : construire un arbre avec SHA-256, verifier les preuves

### Tests d'integration

- Creer une entree avec SHA-256, declencher un ancrage L2, verifier que la preuve est coherente
- Verifier qu'une preuve SHA-256 est validee par `/api/v1/verify`
- Verifier qu'une preuve keccak-256 reste validee meme si l'instance est en SHA-256 (cross-verification)

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/utils/hash.ts` | Refactoring complet -- module centralise |
| `services/api/src/utils/hash.ts` | Meme refactoring cote API |
| `services/anchoring/src/merkle/tree.ts` | Import `hashPair` depuis utils/hash |
| `services/anchoring/src/services/anchor.service.ts` | Aucun changement direct (utilise MerkleTree) |
| `services/anchoring/src/services/proof.service.ts` | `HASH_ALGORITHM` dynamique, `writeProofAndHash` |
| `services/anchoring/src/config.ts` | Ajout `hash_algorithm` dans la config |
| `services/anchoring/anchoring.config.json` | Ajout champ `hash_algorithm` |
| `services/api/src/services/entry.service.ts` | Utiliser `hashUtf8` au lieu de `keccak256` |
| `services/api/src/routes/verify.ts` | Cross-verification multi-algo |
| `services/api/src/routes/entries.ts` | `HASH_ALGORITHM` descriptor dynamique |
| `services/api/src/config.ts` | Ajout `hash_algorithm` |
| `services/db/init/03-sha256-support.sql` | Colonne `hash_algorithm` sur anchors |
| `shared/types.ts` | Mise a jour `MerkleTreeConfig.hashFunction` |
| `docker-compose.yml` | Variable `HASH_ALGORITHM` |
| `.env` | `HASH_ALGORITHM=keccak-256` |

## Relation avec P0-1 (RFC 3161)

La spec P0-1 precise que la requete TSA utilise toujours SHA-256, independamment de l'algorithme de l'instance. Ce sont deux usages differents :
- **Algo de l'instance** : hash des payloads et des noeuds Merkle
- **Algo TSA** : hash de la merkle_root pour la requete RFC 3161 (toujours SHA-256)
