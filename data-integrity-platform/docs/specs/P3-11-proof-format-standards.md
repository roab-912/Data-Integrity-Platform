# P3-11 : Format de preuve standardise (ETSI / W3C)

## Contexte

Le format actuel des preuves est un JSON proprietaire. Il est complet et auto-descriptif, mais n'est reconnu par aucun standard international. Cela limite l'interoperabilite avec d'autres systemes et reduit la portee juridique dans un contexte international.

## Objectif

Aligner le format de preuve sur des standards reconnus pour augmenter l'interoperabilite et la reconnaissance juridique, tout en conservant le format actuel comme format natif.

## Standards cibles

### 1. ETSI EN 319 522 -- Evidence Records

Standard europeen pour les enregistrements de preuve. Defini par l'ETSI (European Telecommunications Standards Institute) en lien avec eIDAS.

Un Evidence Record contient :
- Le hash de la donnee
- La preuve Merkle (archive timestamp)
- Le token RFC 3161
- Le cachet electronique

**Pertinence** : Tres haute pour le marche europeen et les contextes juridiques.

### 2. W3C Verifiable Credentials (VC)

Standard du W3C pour les attestations verifiables. Largement adopte dans les ecosystemes d'identite numerique.

**Pertinence** : Moyenne. Utile pour l'interoperabilite avec les ecosystemes SSI (Self-Sovereign Identity) mais moins adapte pour la preuve d'integrite pure.

### Decision

Implementer un export **ETSI-like Evidence Record** car c'est le plus pertinent pour notre cas d'usage (preuve d'integrite avec valeur juridique). L'export W3C VC pourra etre ajoute plus tard si un besoin SaaS se confirme.

## Implementation

### Nouveau format d'export : Evidence Record

Le format natif reste le JSON proprietaire actuel. Un endpoint supplementaire permet d'exporter au format standardise.

```
GET /api/v1/entries/:id/proof?format=native     -- Format actuel (defaut)
GET /api/v1/entries/:id/proof?format=etsi        -- Format ETSI Evidence Record
```

### Structure ETSI Evidence Record (simplifie)

```xml
<?xml version="1.0" encoding="UTF-8"?>
<EvidenceRecord xmlns="urn:ietf:params:xml:ns:ers"
                xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
  
  <EncryptionInformation>
    <EncryptionInformationType>
      <Algorithm>http://www.w3.org/2001/04/xmlenc#sha256</Algorithm>
    </EncryptionInformationType>
  </EncryptionInformation>

  <ArchiveTimeStampSequence>
    <ArchiveTimeStampChain>
      <ArchiveTimeStamp>
        <!-- Arbre de Merkle L2 -->
        <HashTree>
          <Sequence>
            <DigestValue>base64(data_hash)</DigestValue>
            <DigestValue>base64(sibling_hash)</DigestValue>
          </Sequence>
          <!-- ... autres niveaux -->
        </HashTree>
        <!-- Token RFC 3161 L2 -->
        <TimeStamp>
          <RFC3161TimeStampToken>base64(tsa_token)</RFC3161TimeStampToken>
        </TimeStamp>
      </ArchiveTimeStamp>

      <!-- Si ancre L1 -->
      <ArchiveTimeStamp>
        <HashTree>
          <!-- Arbre L1 -->
        </HashTree>
        <TimeStamp>
          <RFC3161TimeStampToken>base64(tsa_token_l1)</RFC3161TimeStampToken>
        </TimeStamp>
      </ArchiveTimeStamp>
    </ArchiveTimeStampChain>
  </ArchiveTimeStampSequence>

</EvidenceRecord>
```

### Alternative JSON (ETSI JAdES-like)

Pour les clients qui preferent JSON a XML :

```json
{
  "@context": "urn:etsi:019-522:evidence-record:json:1.0",
  "type": "EvidenceRecord",
  "hashAlgorithm": "sha-256",
  "archiveTimestampSequence": [
    {
      "layer": "l2",
      "hashTree": {
        "leafDigest": "base64(data_hash)",
        "merkleProof": [
          { "digest": "base64(sibling)", "position": "right" }
        ],
        "rootDigest": "base64(merkle_root)"
      },
      "timestamp": {
        "type": "RFC3161",
        "token": "base64(tsa_token)",
        "signingTime": "2026-04-08T14:30:00Z"
      }
    },
    {
      "layer": "l1",
      "hashTree": { ... },
      "timestamp": { ... }
    }
  ],
  "seal": {
    "algorithm": "ed25519",
    "signature": "base64(signature)",
    "certificate": "base64(cert)"
  },
  "blockchainAnchors": [
    {
      "layer": "l2",
      "chain": "ethereum sepolia",
      "contractAddress": "0x...",
      "transactionHash": "0x..."
    }
  ]
}
```

## Service de conversion

Fichier : `services/api/src/services/proof-format.service.ts`

```typescript
export function convertToETSI(nativeProof: SingleEntryProof): ETSIEvidenceRecord {
  // Convertir du format natif vers le format ETSI
}

export function convertToETSIJson(nativeProof: SingleEntryProof): ETSIJsonRecord {
  // Convertir du format natif vers le format ETSI JSON
}
```

La conversion se fait a la volee au moment de l'export. Le stockage interne reste en format natif.

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/api/src/services/proof-format.service.ts` | **Nouveau** -- convertisseurs |
| `services/api/src/routes/entries.ts` | Parametre `format` sur `/proof` |
| `services/api/src/routes/anchors.ts` | Parametre `format` sur les preuves |
| `shared/types.ts` | Types ETSI |
