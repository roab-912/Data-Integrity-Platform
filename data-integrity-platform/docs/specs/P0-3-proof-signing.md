# P0-3 : Signature des preuves (cachet serveur)

## Contexte

Actuellement, l'integrite des fichiers de preuve repose sur un hash (`proof_files.file_hash`) verifie a la lecture. Ce hash garantit que le fichier n'a pas ete altere sur le disque, mais ne prouve pas **qui** l'a emis.

Un tiers recevant un fichier de preuve n'a aucun moyen de verifier qu'il provient bien de cette instance de la plateforme. Le hash pourrait avoir ete recalcule apres une modification.

## Objectif

Signer chaque fichier de preuve avec une cle cryptographique propre a l'instance, de sorte qu'un tiers puisse verifier :
1. **Authenticite** : la preuve a bien ete emise par cette instance
2. **Integrite** : la preuve n'a pas ete modifiee depuis sa signature
3. **Non-repudiation** : l'emetteur ne peut pas nier avoir produit cette preuve

Cela prepare le terrain pour un **cachet electronique qualifie eIDAS** (art. 35-36) si l'operateur obtient un certificat qualifie aupres d'un prestataire de confiance.

## Algorithme de signature

### Ed25519 (choix par defaut)

| Critere | Ed25519 | RSA-2048 | ECDSA P-256 |
|---------|---------|----------|-------------|
| Taille de cle | 32 bytes | 256 bytes | 32 bytes |
| Taille signature | 64 bytes | 256 bytes | 64 bytes |
| Performance | Tres rapide | Lent | Rapide |
| Support Node.js | `crypto.sign("ed25519")` | Natif | Natif |
| Support eIDAS qualifie | Non (pas encore) | Oui | Oui |

**Decision** : utiliser **Ed25519** par defaut (rapide, compact, sur). Supporter **ECDSA P-256** en option pour la compatibilite eIDAS qualifie (les TSP qualifies fournissent generalement des certificats P-256 ou RSA).

### Configuration

```json
{
  "signing": {
    "enabled": true,
    "algorithm": "ed25519",
    "key_path": "/data/keys/signing.key",
    "public_key_path": "/data/keys/signing.pub",
    "certificate_path": null
  }
}
```

| Variable | Description | Default |
|----------|-------------|---------|
| `SIGNING_ENABLED` | Active/desactive la signature | `true` |
| `SIGNING_ALGORITHM` | `ed25519` ou `ecdsa-p256` | `ed25519` |
| `SIGNING_KEY_PATH` | Chemin vers la cle privee | `/data/keys/signing.key` |
| `SIGNING_PUBLIC_KEY_PATH` | Chemin vers la cle publique | `/data/keys/signing.pub` |
| `SIGNING_CERTIFICATE_PATH` | Certificat X.509 (optionnel, pour eIDAS) | - |

## Gestion des cles

### Generation des cles au premier demarrage

Au demarrage du service `anchoring`, si aucune cle n'existe au chemin configure :

```typescript
import { generateKeyPairSync } from "crypto";

function ensureSigningKeys(config: SigningConfig): void {
  if (fs.existsSync(config.key_path)) return;

  fs.mkdirSync(path.dirname(config.key_path), { recursive: true });

  if (config.algorithm === "ed25519") {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    fs.writeFileSync(config.key_path, privateKey, { mode: 0o600 });
    fs.writeFileSync(config.public_key_path, publicKey);
  }

  if (config.algorithm === "ecdsa-p256") {
    const { publicKey, privateKey } = generateKeyPairSync("ec", {
      namedCurve: "P-256",
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    fs.writeFileSync(config.key_path, privateKey, { mode: 0o600 });
    fs.writeFileSync(config.public_key_path, publicKey);
  }
}
```

### Persistance des cles

Les cles sont stockees dans un volume Docker dedie :

```yaml
# docker-compose.yml
services:
  anchoring:
    volumes:
      - signing-keys:/data/keys
      - proof-data:/data/proofs

volumes:
  signing-keys:
```

**Important** : en production on-premise, les cles doivent etre sauvegardees. Perdre la cle privee signifie ne plus pouvoir prouver l'authenticite des preuves futures (les preuves deja signees restent verifiables avec la cle publique archivee).

## Implementation

### Service de signature

Fichier : `services/anchoring/src/services/signing.service.ts`

```typescript
import { createSign, createVerify, createPrivateKey, createPublicKey } from "crypto";
import fs from "fs";

export interface ProofSignature {
  algorithm: "ed25519" | "ecdsa-p256";
  public_key_pem: string;
  signature_base64: string;
  signed_fields: string[];
  certificate_pem?: string;
}

export class SigningService {
  private privateKey: ReturnType<typeof createPrivateKey>;
  private publicKeyPem: string;
  private certificatePem?: string;
  private algorithm: "ed25519" | "ecdsa-p256";

  constructor(config: SigningConfig) {
    this.algorithm = config.algorithm;
    this.privateKey = createPrivateKey(fs.readFileSync(config.key_path, "utf-8"));
    this.publicKeyPem = fs.readFileSync(config.public_key_path, "utf-8");
    if (config.certificate_path) {
      this.certificatePem = fs.readFileSync(config.certificate_path, "utf-8");
    }
  }

  /**
   * Signe un fichier de preuve.
   * 
   * La signature porte sur le contenu JSON canonique du fichier,
   * SANS le champ `signature` lui-meme (qui est ajoute apres).
   */
  sign(proofContent: Record<string, unknown>): ProofSignature {
    // Serialiser le contenu a signer (tout sauf le champ "signature")
    const { signature: _, ...contentToSign } = proofContent;
    const canonical = JSON.stringify(contentToSign);

    let signatureBuffer: Buffer;

    if (this.algorithm === "ed25519") {
      const signer = createSign("ed25519");  // Note: ed25519 ignore le digest
      signer.update(canonical);
      signatureBuffer = signer.sign(this.privateKey);
    } else {
      // ECDSA P-256 avec SHA-256
      const signer = createSign("SHA256");
      signer.update(canonical);
      signatureBuffer = signer.sign(this.privateKey);
    }

    return {
      algorithm: this.algorithm,
      public_key_pem: this.publicKeyPem,
      signature_base64: signatureBuffer.toString("base64"),
      signed_fields: Object.keys(contentToSign),
      certificate_pem: this.certificatePem,
    };
  }

  /**
   * Verifie une signature de preuve.
   */
  static verify(
    proofContent: Record<string, unknown>,
    signature: ProofSignature,
  ): boolean {
    const { signature: _, ...contentToVerify } = proofContent;
    const canonical = JSON.stringify(contentToVerify);

    const publicKey = createPublicKey(signature.public_key_pem);
    const sigBuffer = Buffer.from(signature.signature_base64, "base64");

    if (signature.algorithm === "ed25519") {
      const verifier = createVerify("ed25519");
      verifier.update(canonical);
      return verifier.verify(publicKey, sigBuffer);
    } else {
      const verifier = createVerify("SHA256");
      verifier.update(canonical);
      return verifier.verify(publicKey, sigBuffer);
    }
  }
}
```

### Integration dans la generation de preuves

Fichier : `services/anchoring/src/services/proof.service.ts`

La signature est ajoutee comme derniere etape avant l'ecriture du fichier :

```typescript
function writeProofAndHash(
  fileName: string,
  proofFile: Record<string, unknown>,
  signingService?: SigningService,
): { filePath: string; fileHash: string } {
  // 1. Signer le contenu (avant serialisation finale)
  if (signingService) {
    proofFile.signature = signingService.sign(proofFile);
  }

  // 2. Serialiser et ecrire
  fs.mkdirSync(config.proofDir, { recursive: true });
  const filePath = path.join(config.proofDir, fileName);
  const content = JSON.stringify(proofFile, null, 2);
  fs.writeFileSync(filePath, content, "utf-8");

  // 3. Hash d'integrite
  const fileHash = hashUtf8(content);
  return { filePath, fileHash };
}
```

## Format de la signature dans les fichiers de preuve

```json
{
  "version": "1.1",
  "type": "l2_anchor_proof",
  "anchor": { ... },
  "rfc3161_timestamp": { ... },
  "tree": { ... },
  "entries": [ ... ],
  "signature": {
    "algorithm": "ed25519",
    "public_key_pem": "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA...\n-----END PUBLIC KEY-----",
    "signature_base64": "dGVzdC1zaWduYXR1cmUtYmFzZTY0...",
    "signed_fields": [
      "version", "type", "anchor", "rfc3161_timestamp",
      "hash_algorithm", "tree", "merkle_tree", "entries"
    ],
    "certificate_pem": null,
    "verification": {
      "instructions": "1. Extraire le champ 'signature' du JSON. 2. Serialiser le reste en JSON canonique (JSON.stringify sans le champ signature). 3. Verifier la signature avec la cle publique et l'algorithme indique."
    }
  }
}
```

### Champ `signed_fields`

Liste les champs du JSON qui sont couverts par la signature. Cela permet au verificateur de savoir exactement quelles donnees sont signees, et de detecter si des champs ont ete ajoutes apres coup.

## Integration dans le SingleEntryProof

Le `SingleEntryProof` (genere a la volee par l'API) est egalement signe si le service de signature est disponible.

L'API doit avoir acces a la cle privee **ou** deleguer la signature au service anchoring via un appel interne :

**Option retenue** : l'API appelle le service anchoring pour signer.

```
GET /api/v1/entries/:id/proof
  -> API construit le SingleEntryProof
  -> API appelle POST anchoring:3001/sign avec le contenu
  -> anchoring signe et retourne la signature
  -> API inclut la signature dans la reponse
```

Nouvel endpoint interne sur le service anchoring :

```
POST /sign
Body: { content: { ... } }
Response: { data: { signature: ProofSignature } }
```

## Verification

### Endpoint `/api/v1/verify`

Ajout d'une etape de verification de la signature :

```typescript
// Dans la verification
if (proof.signature) {
  const sigValid = SigningService.verify(proof, proof.signature);
  result.signature_verified = sigValid;
  result.signature_details = {
    algorithm: proof.signature.algorithm,
    public_key_fingerprint: computeFingerprint(proof.signature.public_key_pem),
    valid: sigValid,
  };
  if (!sigValid) {
    result.valid = false;
    result.integrity_errors.push({
      level: "signature",
      message: "La signature du fichier de preuve est invalide",
      details: { algorithm: proof.signature.algorithm },
    });
  }
}
```

Nouveau champ dans le resultat :

```json
{
  "valid": true,
  "signature_verified": true,
  "signature_details": {
    "algorithm": "ed25519",
    "public_key_fingerprint": "SHA256:xK3dF...",
    "valid": true,
    "certificate_present": false
  }
}
```

### Verification standalone

La verification de signature ne necessite que :
- Le fichier de preuve JSON
- La cle publique (incluse dans le champ `signature.public_key_pem`)

```bash
# Extraction et verification avec openssl (Ed25519)
# 1. Extraire la signature et la cle publique du JSON
# 2. Extraire le contenu signe (JSON sans le champ signature)
# 3. Verifier
openssl pkeyutl -verify -pubin -inkey public.pem -sigfile signature.bin -in content.bin
```

Un script de verification sera fourni dans P2-9 (verificateur standalone).

## Rotation des cles

### Procedure

1. Generer une nouvelle paire de cles
2. Archiver l'ancienne cle publique (les preuves signees avec restent verifiables)
3. Remplacer la cle privee
4. Redemarrer le service anchoring

### Table d'historique des cles publiques

```sql
CREATE TABLE signing_keys_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    algorithm VARCHAR(20) NOT NULL,
    public_key_pem TEXT NOT NULL,
    fingerprint VARCHAR(100) NOT NULL,
    active_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    active_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

A chaque demarrage, le service enregistre sa cle publique courante si elle n'est pas deja connue. Cela permet a la verification de retrouver la bonne cle publique pour une preuve ancienne, meme apres rotation.

## eIDAS : chemin vers le cachet qualifie

Le mecanisme de signature est concu pour etre compatible avec un **cachet electronique qualifie** (eIDAS art. 35-36) :

1. L'operateur obtient un **certificat de cachet qualifie** aupres d'un prestataire de confiance (ex: Certeurope, Universign)
2. Le certificat est au format X.509, avec une cle ECDSA P-256 ou RSA
3. On configure `signing.algorithm: "ecdsa-p256"` et `signing.certificate_path` vers le certificat
4. Le certificat est inclus dans chaque preuve (`signature.certificate_pem`)
5. Un tiers peut verifier la chaine de confiance du certificat jusqu'a la Trusted List eIDAS

**A ce stade, les preuves ont la force probante maximale** :
- Hash cryptographique du payload
- Arbre de Merkle verifiable
- Ancrage blockchain (preuve d'existence)
- Horodatage qualifie RFC 3161 (preuve de date)
- Cachet electronique qualifie (preuve d'authenticite et de non-repudiation)

## Modifications de la base de donnees

```sql
-- Table d'historique des cles de signature
CREATE TABLE signing_keys_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    algorithm VARCHAR(20) NOT NULL,
    public_key_pem TEXT NOT NULL,
    fingerprint VARCHAR(100) NOT NULL UNIQUE,
    active_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    active_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

## Docker Compose

```yaml
services:
  anchoring:
    volumes:
      - signing-keys:/data/keys
      - proof-data:/data/proofs
    environment:
      SIGNING_ENABLED: ${SIGNING_ENABLED:-true}
      SIGNING_ALGORITHM: ${SIGNING_ALGORITHM:-ed25519}

volumes:
  signing-keys:
```

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/services/signing.service.ts` | **Nouveau** -- service de signature |
| `services/anchoring/src/services/proof.service.ts` | Appel signature avant ecriture |
| `services/anchoring/src/config.ts` | Ajout config signing |
| `services/anchoring/src/index.ts` | Init des cles au demarrage, endpoint `/sign` |
| `services/anchoring/anchoring.config.json` | Section `signing` |
| `services/api/src/routes/verify.ts` | Verification de la signature |
| `services/api/src/routes/entries.ts` | Appel `/sign` pour SingleEntryProof |
| `services/db/init/04-signing.sql` | **Nouveau** -- table `signing_keys_history` |
| `shared/types.ts` | Type `ProofSignature` |
| `docker-compose.yml` | Volume `signing-keys`, env vars |

## Ordre d'implementation recommande

1. `SigningService` (generation cle + signature + verification)
2. Integration dans `proof.service.ts` (preuves L2 et L1)
3. Endpoint interne `/sign` sur anchoring
4. Integration dans les SingleEntryProof (cote API)
5. Verification dans `/api/v1/verify`
6. Table `signing_keys_history` + enregistrement au demarrage
7. Tests unitaires + integration
