# P0-1 : Horodatage qualifie RFC 3161 (eIDAS)

**Statut :** done

## Contexte

Actuellement, les ancrages L2/L1 s'appuient uniquement sur le timestamp de la base de donnees (`anchored_at`) et sur le `block.timestamp` de la blockchain. Ces timestamps n'ont pas de valeur juridique reconnue au sens du reglement eIDAS (UE 910/2014).

L'article 41 du reglement eIDAS stipule qu'un horodatage electronique qualifie beneficie d'une **presomption de fiabilite** quant a la date et l'heure qu'il indique. C'est le niveau de preuve le plus fort pour etablir l'anteriorite d'une donnee.

## Objectif

Integrer un service d'horodatage qualifie RFC 3161 dans le flux d'ancrage, de sorte que chaque merkle_root ancree dispose d'un token TSA (Time Stamp Authority) verifiable de maniere autonome.

## Protocole RFC 3161

### Principe

1. Le client (notre service anchoring) envoie une **TimeStampReq** contenant le hash du datum a horodater (notre `merkle_root`)
2. La TSA repond avec un **TimeStampResp** contenant un token signe (CMS/PKCS#7) qui lie le hash a un instant precis
3. Le token est verifiable par n'importe qui disposant du certificat public de la TSA

### Format de la requete (ASN.1 simplifie)

```
TimeStampReq ::= SEQUENCE {
  version        INTEGER { v1(1) },
  messageImprint MessageImprint,
  nonce          INTEGER OPTIONAL,
  certReq        BOOLEAN DEFAULT FALSE
}

MessageImprint ::= SEQUENCE {
  hashAlgorithm  AlgorithmIdentifier,  -- SHA-256 (OID 2.16.840.1.101.3.4.2.1)
  hashedMessage  OCTET STRING           -- notre merkle_root (32 bytes)
}
```

### Algorithme de hash pour la requete TSA

**Important** : meme si nos arbres de Merkle utilisent keccak-256, la requete TSA doit utiliser **SHA-256** car :
- C'est le seul algorithme universellement supporte par les TSA qualifiees
- L'OID de keccak-256 n'est pas reconnu par les TSA eIDAS
- Le hash SHA-256 de la merkle_root est calcule cote client avant envoi

Procedure : `sha256(bytes(merkle_root))` --> envoi a la TSA.

## Architecture

### Nouveau service : `TimestampService`

Fichier : `services/anchoring/src/services/timestamp.service.ts`

```typescript
interface TSAConfig {
  enabled: boolean;
  url: string;                    // URL de la TSA (ex: https://freetsa.org/tsr)
  hash_algorithm: "sha-256";     // Algorithme pour la requete TSA
  timeout_ms: number;             // Timeout HTTP (default: 10000)
  retry_count: number;            // Nombre de tentatives (default: 3)
  cert_path?: string;             // Chemin vers le certificat TSA pour verif offline
}

interface TimestampToken {
  tsa_url: string;
  hash_algorithm: string;
  hashed_message: string;         // SHA-256 de la merkle_root (hex)
  token_base64: string;           // TimeStampResp en base64
  timestamp: string;              // Instant retourne par la TSA (ISO 8601)
  tsa_certificate_base64?: string;// Certificat de la TSA (pour verif offline)
}
```

### Flux d'integration

```
performAnchorL2()                         performAnchorL1()
       |                                         |
       v                                         v
  Build Merkle tree                     Build Merkle tree
       |                                         |
       v                                         v
  Insert anchor L2                      Insert anchor L1
       |                                         |
       v                                         v
  requestTimestamp(merkle_root) -----> requestTimestamp(merkle_root)
       |                                         |
       v                                         v
  Store token in DB                     Store token in DB
       |                                         |
       v                                         v
  Generate proof file                   Generate proof file
  (inclut le token TSA)                 (inclut le token TSA)
       |                                         |
       v                                         v
  Queue blockchain tx                   Queue blockchain tx
```

### Modifications de la base de donnees

```sql
-- Nouvelle table pour stocker les tokens RFC 3161
CREATE TABLE rfc3161_timestamps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    anchor_type VARCHAR(2) NOT NULL CHECK (anchor_type IN ('l2', 'l1')),
    anchor_id UUID NOT NULL,
    tsa_url TEXT NOT NULL,
    hash_algorithm VARCHAR(10) NOT NULL DEFAULT 'sha-256',
    hashed_message CHAR(66) NOT NULL,        -- SHA-256 de la merkle_root (0x...)
    token BYTEA NOT NULL,                     -- TimeStampResp brut (DER)
    token_base64 TEXT NOT NULL,               -- Meme contenu en base64
    tsa_timestamp TIMESTAMPTZ NOT NULL,       -- Instant retourne par la TSA
    tsa_certificate BYTEA,                    -- Certificat de la TSA (DER)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    
    CONSTRAINT fk_rfc3161_unique UNIQUE(anchor_type, anchor_id)
);

CREATE INDEX idx_rfc3161_anchor ON rfc3161_timestamps(anchor_type, anchor_id);
```

### Configuration

Ajout dans `anchoring.config.json` :

```json
{
  "timestamp": {
    "enabled": true,
    "tsa_url": "https://freetsa.org/tsr",
    "hash_algorithm": "sha-256",
    "timeout_ms": 10000,
    "retry_count": 3
  },
  "l2": { ... },
  "l1": { ... }
}
```

Variables d'environnement complementaires :

| Variable | Description | Default |
|----------|-------------|---------|
| `TSA_URL` | URL de la TSA (surcharge config) | - |
| `TSA_ENABLED` | Active/desactive le timestamping | `true` |
| `TSA_CERT_PATH` | Chemin vers le certificat TSA | - |

### Implementation du client TSA

```typescript
// services/anchoring/src/services/timestamp.service.ts

import { createHash } from "crypto";

export class TimestampService {
  
  /**
   * Genere un SHA-256 de la merkle_root pour la requete TSA.
   * La merkle_root est un hash keccak-256 (0x..., 32 bytes).
   * On hash ces 32 bytes en SHA-256 pour la TSA.
   */
  private hashForTSA(merkleRoot: string): Buffer {
    const rootBytes = Buffer.from(merkleRoot.replace("0x", ""), "hex");
    return createHash("sha-256").update(rootBytes).digest();
  }

  /**
   * Construit une requete TimeStampReq au format DER (ASN.1).
   * Utilise un nonce aleatoire et demande le certificat TSA.
   */
  private buildTimeStampReq(hashedMessage: Buffer): Buffer {
    // Construction ASN.1 DER de la TimeStampReq
    // ... (utiliser une lib ASN.1 ou construire manuellement)
  }

  /**
   * Envoie la requete a la TSA et retourne le token.
   */
  async requestTimestamp(merkleRoot: string): Promise<TimestampToken> {
    const hashedMessage = this.hashForTSA(merkleRoot);
    const tsReq = this.buildTimeStampReq(hashedMessage);

    const response = await fetch(this.config.tsa_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/timestamp-query",
      },
      body: tsReq,
    });

    if (!response.ok) {
      throw new Error(`TSA error: ${response.status}`);
    }

    const tsResp = Buffer.from(await response.arrayBuffer());
    
    // Parser la TimeStampResp pour extraire le timestamp et le certificat
    const parsed = this.parseTimeStampResp(tsResp);
    
    return {
      tsa_url: this.config.tsa_url,
      hash_algorithm: "sha-256",
      hashed_message: "0x" + hashedMessage.toString("hex"),
      token_base64: tsResp.toString("base64"),
      timestamp: parsed.timestamp.toISOString(),
      tsa_certificate_base64: parsed.certificate?.toString("base64"),
    };
  }
}
```

### Dependances suggerees

| Package | Usage |
|---------|-------|
| `asn1js` | Encodage/decodage ASN.1 DER pour TimeStampReq/Resp |
| `pkijs` | Verification des signatures CMS/PKCS#7 du token TSA |

Alternative : `node-forge` qui couvre ASN.1 + CMS.

## Integration dans les fichiers de preuve

### Nouveau champ dans les preuves

Chaque fichier de preuve (L2 et L1) recoit un champ `rfc3161_timestamp` :

```json
{
  "version": "1.1",
  "type": "l2_anchor_proof",
  "anchor": { ... },
  "rfc3161_timestamp": {
    "tsa_url": "https://freetsa.org/tsr",
    "hash_algorithm": "sha-256",
    "hashed_message": "0x9f86d081884c7d659a2feaa0c55ad015...",
    "tsa_timestamp": "2026-04-08T14:30:00.000Z",
    "token_base64": "MIIHagYJKoZIhvcNAQcCoI...",
    "verification": {
      "instructions": "1. Decoder le token base64 (format DER). 2. Verifier la signature CMS avec le certificat de la TSA. 3. Verifier que hashed_message == SHA-256(merkle_root_bytes). 4. Verifier que la date du token correspond a tsa_timestamp.",
      "tsa_certificate_url": "https://freetsa.org/files/tsa.crt"
    }
  },
  "tree": { ... },
  "entries": [ ... ]
}
```

### Impact sur SingleEntryProof

Le `SingleEntryProof` inclut les timestamps des ancrages L2 et L1 auxquels l'entree appartient :

```json
{
  "type": "single_entry_proof",
  "l2": {
    "anchor": { ... },
    "rfc3161_timestamp": { ... },
    ...
  },
  "l1": {
    "anchor": { ... },
    "rfc3161_timestamp": { ... },
    ...
  }
}
```

## Verification

### Endpoint existant `/api/v1/verify`

Ajouter une etape de verification du token RFC 3161 :

1. Decoder le token base64 (DER)
2. Verifier la signature CMS du token
3. Verifier que le `hashed_message` du token == `SHA-256(merkle_root_bytes)`
4. Verifier que le timestamp du token est coherent avec `anchored_at`

Nouveau champ dans le resultat de verification :

```json
{
  "valid": true,
  "rfc3161_verified": true,
  "rfc3161_details": {
    "l2": {
      "verified": true,
      "tsa_url": "https://freetsa.org/tsr",
      "timestamp": "2026-04-08T14:30:00.000Z",
      "signature_valid": true,
      "hash_matches": true
    },
    "l1": { ... }
  }
}
```

### Verificateur standalone (futur P2-9)

Le token RFC 3161 est auto-portant : un tiers peut verifier sans acces a notre API en utilisant `openssl ts -verify`.

```bash
# Verification avec openssl
openssl ts -verify -data merkle_root.bin -in token.tsr -CAfile tsa_ca.pem
```

## Comportement en cas d'echec

- Si la TSA est injoignable : **l'ancrage continue sans timestamp** (le timestamp est un enrichissement, pas un prerequis)
- Le champ `rfc3161_timestamp` sera `null` dans la preuve
- L'ancrage est marque dans les logs comme "anchored without qualified timestamp"
- Un mecanisme de retry en arriere-plan peut tenter d'obtenir le timestamp apres coup (dans la limite de quelques minutes apres l'ancrage)

## Version de la preuve

Le champ `version` passe de `"1.0"` a `"1.1"` pour les preuves contenant un timestamp RFC 3161. Les preuves `"1.0"` restent valides et verifiables.

## TSA recommandees pour la production

| TSA | Type | eIDAS qualifie | URL |
|-----|------|---------------|-----|
| FreeTSA | Gratuit, test | Non | `https://freetsa.org/tsr` |
| Universign | Commercial | Oui | Sur contrat |
| Certeurope | Commercial | Oui | Sur contrat |
| DocuSign | Commercial | Oui | Sur contrat |

Pour le developpement et les tests, FreeTSA suffit. Pour la production avec valeur juridique, il faut une TSA qualifiee eIDAS (liste officielle : EU Trusted List).

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/anchoring/src/services/timestamp.service.ts` | **Nouveau** -- client TSA |
| `services/anchoring/src/services/anchor.service.ts` | Appel timestamp apres ancrage |
| `services/anchoring/src/services/proof.service.ts` | Inclusion du token dans les preuves |
| `services/anchoring/src/config.ts` | Ajout config TSA |
| `services/anchoring/anchoring.config.json` | Section `timestamp` |
| `services/db/init/03-rfc3161.sql` | **Nouveau** -- table `rfc3161_timestamps` |
| `services/api/src/routes/verify.ts` | Verification du token TSA |
| `services/api/src/routes/entries.ts` | Inclusion du token dans SingleEntryProof |
| `shared/types.ts` | Types `TimestampToken`, `RFC3161Verification` |
| `docker-compose.yml` | Nouvelles env vars TSA |
