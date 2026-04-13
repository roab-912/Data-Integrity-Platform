# Fichiers de preuves et verification par upload

## Contexte

La route `GET /entries/proofs/by-client/:client_id` retourne toutes les entrees et leur arbre Merkle en une seule reponse JSON. Pour des clients avec des centaines de milliers d'ecritures, la reponse depasse les limites de taille HTTP. Par ailleurs, plusieurs types de preuves coexistent (`single_entry_proof`, `l2_anchor_proof`, `l1_anchor_proof`, preuves par client) ce qui complexifie l'usage.

## Objectif

Simplifier le systeme de preuves autour d'un flux unique : **generer un fichier de preuve filtre** (asynchrone), **le telecharger**, puis **le verifier** (par upload ou verificateur standalone). Un seul type de preuve : `client_proof`.

## Principes

- **Un seul type de preuve** : `client_proof` — que ce soit pour 1 entree ou 500 000
- **Fichier autosuffisant** : contient les payloads complets, les preuves Merkle, les references blockchain et les instructions de verification
- **Generation asynchrone** : job queue en base, le service anchoring genere le fichier en arriere-plan
- **Verification par upload** : l'endpoint `/verify` accepte un fichier en `multipart/form-data`

## Nouvelles routes API

### POST /api/v1/proofs/generate

Demande la generation d'un fichier de preuve.

**Auth :** Client (genere pour ses propres entrees) ou Admin (pour n'importe quel `client_id`).

**Body :**

```json
{
  "client_id": "acme-corp",
  "from": "2026-01-01T00:00:00Z",
  "to": "2026-03-31T23:59:59Z",
  "tags": ["financier"],
  "tags_mode": "and",
  "entry_ids": ["uuid1", "uuid2"]
}
```

| Champ | Type | Requis | Description |
|-------|------|--------|-------------|
| `client_id` | string | Admin: oui, Client: ignore (force le sien) | Client pour lequel generer |
| `from` | string ISO 8601 | non | Date de debut (inclusive) sur `entries.created_at` |
| `to` | string ISO 8601 | non | Date de fin (inclusive) sur `entries.created_at` |
| `tags` | string[] | non | Filtrer par tags |
| `tags_mode` | `"and"` \| `"or"` | non (defaut: `"and"`) | Mode de filtrage des tags |
| `entry_ids` | string[] (UUIDs) | non | Liste specifique d'entrees a inclure |

Validation :
- `from` et `to` doivent etre des dates ISO 8601 valides
- Si `from` et `to` sont fournis, `from` <= `to`
- `entry_ids` : chaque element doit etre un UUID valide
- Au moins un filtre doit etre fourni (pas de generation de toutes les entrees sans filtre)
- Si `entry_ids` est fourni, les autres filtres sont ignores

**Reponse (201) :**

```json
{
  "data": {
    "job_id": "uuid",
    "status": "pending",
    "created_at": "2026-04-13T10:00:00Z",
    "filters": {
      "client_id": "acme-corp",
      "from": "2026-01-01T00:00:00Z",
      "to": "2026-03-31T23:59:59Z",
      "tags": ["financier"],
      "tags_mode": "and"
    }
  }
}
```

### GET /api/v1/proofs/jobs/:id

Statut d'un job de generation.

**Auth :** Client (ses propres jobs) ou Admin (tous).

**Reponse (200) :**

```json
{
  "data": {
    "job_id": "uuid",
    "status": "ready",
    "created_at": "2026-04-13T10:00:00Z",
    "started_at": "2026-04-13T10:00:05Z",
    "completed_at": "2026-04-13T10:00:42Z",
    "filters": {
      "client_id": "acme-corp",
      "from": "2026-01-01T00:00:00Z",
      "to": "2026-03-31T23:59:59Z",
      "tags": ["financier"],
      "tags_mode": "and"
    },
    "entries_count": 150000,
    "file_size_bytes": 45000000,
    "file_hash": "0x..."
  }
}
```

Statuts possibles : `pending`, `generating`, `ready`, `failed`.

Si `failed`, un champ `error` contient le message d'erreur.

### GET /api/v1/proofs/jobs/:id/download

Telecharger le fichier de preuve genere.

**Auth :** Client (ses propres jobs) ou Admin (tous).

**Precondition :** Le job doit etre en statut `ready`. Sinon retourne 409 Conflict.

**Reponse :** Le fichier JSON en `application/json` avec header `Content-Disposition: attachment; filename="proof_acme-corp_2026-Q1.json"`.

### GET /api/v1/proofs/jobs

Lister ses jobs de generation.

**Auth :** Client (ses propres jobs) ou Admin (tous, filtrable par `client_id`).

**Query params :**

| Param | Type | Description |
|-------|------|-------------|
| `client_id` | string | Filtrer par client (admin uniquement) |
| `status` | string | Filtrer par statut |
| `limit` | int | Nombre max (defaut: 20, max: 100) |
| `cursor` | string | Curseur pour pagination |

**Reponse (200) :**

```json
{
  "data": {
    "jobs": [ ... ],
    "next_cursor": "uuid",
    "has_more": true
  }
}
```

## Modele de donnees

### Nouvelle table `proof_jobs`

```sql
CREATE TABLE proof_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    filters JSONB NOT NULL,
    file_path TEXT,
    file_hash CHAR(66),
    file_size_bytes BIGINT,
    entries_count INT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_proof_jobs_client_id ON proof_jobs(client_id, created_at);
CREATE INDEX idx_proof_jobs_status ON proof_jobs(status);
```

### Table supprimee

`proof_files` — remplacee par `proof_jobs`.

## Format du fichier de preuve `client_proof`

```json
{
  "version": "1.0",
  "type": "client_proof",
  "generated_at": "2026-04-13T10:00:42Z",
  "hash_algorithm": {
    "data_hash": "keccak256(entry_id + deterministicStringify(payload))",
    "tree_nodes": "keccak256(left + right)"
  },
  "client_id": "acme-corp",
  "filters": {
    "from": "2026-01-01T00:00:00Z",
    "to": "2026-03-31T23:59:59Z",
    "tags": ["financier"],
    "tags_mode": "and"
  },
  "entries": [
    {
      "entry_id": "uuid",
      "client_id": "acme-corp",
      "payload": { "order_id": 12345, "amount": 500 },
      "data_hash": "0x...",
      "tags": ["financier"],
      "created_at": "2026-01-15T08:30:00Z",
      "sequence_number": 42,
      "l2_anchor_id": "uuid",
      "l2_merkle_proof": { "siblings": ["0x...", "0x..."] },
      "l1_anchor_id": "uuid",
      "l1_merkle_proof": { "siblings": ["0x...", "0x..."] }
    }
  ],
  "anchors": {
    "l2": [
      {
        "id": "uuid",
        "merkle_root": "0x...",
        "tree_size": 42,
        "tree_config": {
          "hash_function": "keccak-256",
          "leaf_encoding": "raw-hash",
          "padding_strategy": "duplicate-last",
          "sort_leaves": false,
          "padded_size": 64
        },
        "chain": "ethereum sepolia",
        "chain_id": 11155111,
        "contract_address": "0x...",
        "tx_hash": "0x...",
        "block_number": 12345,
        "block_timestamp": "2026-01-15T09:00:00Z",
        "rfc3161_timestamp": {
          "tsa_url": "https://freetsa.org/tsr",
          "hash_algorithm": "sha-256",
          "hashed_message": "0x...",
          "token_base64": "MIIEr...",
          "tsa_timestamp": "2026-01-15T09:00:05Z"
        }
      }
    ],
    "l1": [
      {
        "id": "uuid",
        "merkle_root": "0x...",
        "tree_size": 24,
        "tree_config": {
          "hash_function": "keccak-256",
          "leaf_encoding": "raw-hash",
          "padding_strategy": "duplicate-last",
          "sort_leaves": false,
          "padded_size": 32
        },
        "l2_anchor_ids": ["uuid1", "uuid2"],
        "l2_merkle_proofs": {
          "uuid1": { "siblings": ["0x..."] },
          "uuid2": { "siblings": ["0x..."] }
        },
        "chain": "ethereum sepolia",
        "chain_id": 11155111,
        "contract_address": "0x...",
        "tx_hash": "0x...",
        "block_number": 67890,
        "block_timestamp": "2026-01-16T03:00:00Z",
        "rfc3161_timestamp": {
          "tsa_url": "https://freetsa.org/tsr",
          "hash_algorithm": "sha-256",
          "hashed_message": "0x...",
          "token_base64": "MIIEs...",
          "tsa_timestamp": "2026-01-16T03:00:03Z"
        }
      }
    ]
  },
  "verification_instructions": {
    "steps": [
      "1. Pour chaque entree : recalculer hash(entry_id + deterministicStringify(payload)) et comparer a data_hash",
      "2. Pour chaque entree : remonter l2_merkle_proof.siblings avec data_hash jusqu'a la merkle_root de l'anchor L2 correspondant (l2_anchor_id)",
      "3. Pour chaque L2 anchor reference par les entrees : verifier que sa merkle_root remonte via l1_merkle_proofs jusqu'a la merkle_root du L1 anchor correspondant",
      "4. Optionnel : pour chaque anchor, appeler getAnchor(merkle_root) sur le smart contract (contract_address) de la chain (chain_id) pour verifier l'existence on-chain"
    ]
  }
}
```

## Verification

### Modification de POST /api/v1/verify

**Double acceptation :**
- `Content-Type: application/json` — body JSON direct (pour les petits fichiers ou l'integration programmatique)
- `Content-Type: multipart/form-data` — upload fichier (champ `file`)

**Type unique :** Seul le type `client_proof` est accepte. Les anciens types (`single_entry_proof`, `l2_anchor_proof`, `l1_anchor_proof`) sont rejetes avec une erreur 400 claire.

**Gestion des gros fichiers :** Utiliser `multer` avec stockage sur disque (`diskStorage`) pour eviter de charger le fichier en memoire. Le fichier temporaire est supprime apres verification.

**Etapes de verification :**

1. **Integrite des donnees** : pour chaque entree, recalculer `hash(entry_id + deterministicStringify(payload))` et comparer a `data_hash`
2. **Preuve Merkle L2** : pour chaque entree, remonter `l2_merkle_proof.siblings` depuis `data_hash` jusqu'a la `merkle_root` du L2 anchor correspondant
3. **Preuve Merkle L1** : pour chaque L2 anchor, remonter `l2_merkle_proofs` depuis `merkle_root` L2 jusqu'a la `merkle_root` du L1 anchor
4. **Verification on-chain** (optionnel) : appeler le service anchoring pour verifier les roots sur la blockchain

**Reponse (200) :**

```json
{
  "data": {
    "valid": true,
    "type": "client_proof",
    "client_id": "acme-corp",
    "entries_total": 150000,
    "entries_verified": 150000,
    "l2_anchors_verified": 342,
    "l1_anchors_verified": 12,
    "blockchain_verified": true,
    "integrity_errors": []
  }
}
```

En cas d'erreur d'integrite :

```json
{
  "data": {
    "valid": false,
    "type": "client_proof",
    "client_id": "acme-corp",
    "entries_total": 150000,
    "entries_verified": 149998,
    "l2_anchors_verified": 342,
    "l1_anchors_verified": 12,
    "blockchain_verified": true,
    "integrity_errors": [
      {
        "entry_id": "uuid",
        "error": "data_hash mismatch: expected 0xabc..., computed 0xdef..."
      },
      {
        "entry_id": "uuid2",
        "error": "l2 merkle proof invalid: computed root 0x123... does not match anchor root 0x456..."
      }
    ]
  }
}
```

## Generation asynchrone

### Processing dans le service anchoring

Le service anchoring ajoute un worker qui poll `proof_jobs` toutes les 10 secondes :

```sql
SELECT * FROM proof_jobs
WHERE status = 'pending'
ORDER BY created_at ASC
LIMIT 1
FOR UPDATE SKIP LOCKED
```

**Etapes de generation :**

1. Passer le job en `generating`, enregistrer `started_at`
2. Charger les entrees correspondant aux filtres depuis la base
3. Charger les anchors L2 et L1 associes, avec les preuves Merkle, les infos blockchain et RFC 3161
4. Construire le JSON `client_proof`
5. Ecrire le fichier sur le volume `proof-data` (chemin : `/data/proofs/client/<client_id>/<job_id>.json`)
6. Calculer le hash du fichier
7. Mettre a jour le job : `status = 'ready'`, `file_path`, `file_hash`, `file_size_bytes`, `entries_count`, `completed_at`

En cas d'erreur : `status = 'failed'`, `error = message`, `completed_at`.

### Communication API ↔ Anchoring

L'API cree le job directement en base (INSERT dans `proof_jobs`). Le service anchoring le detecte via le poll. Pas besoin de route interne entre les deux services pour cette fonctionnalite.

## Suppressions

### Routes supprimees

| Route | Raison |
|-------|--------|
| `GET /api/v1/entries/:id/proof` | Remplacee par `POST /proofs/generate` avec `entry_ids` |
| `GET /api/v1/entries/proofs/by-client/:client_id` | Remplacee par `POST /proofs/generate` avec filtres |
| `GET /api/v1/anchors/l2/:id/proof` | Type de preuve supprime |
| `GET /api/v1/anchors/l1/:id/proof` | Type de preuve supprime |

### Code supprime

| Element | Localisation | Raison |
|---------|-------------|--------|
| Generation automatique de proof files L2 | `services/anchoring/src/services/proof.service.ts` | Remplace par generation a la demande |
| Generation automatique de proof files L1 | `services/anchoring/src/services/proof.service.ts` | Remplace par generation a la demande |
| Table `proof_files` | `services/db/init/01-schema.sql` | Remplacee par `proof_jobs` |
| Types `single_entry_proof`, `l2_anchor_proof`, `l1_anchor_proof` dans verify | `services/api/src/routes/verify.ts` | Type unique `client_proof` |

### Documentation mise a jour

- `docs/hidden-api-routes.md` : supprimer les routes proof L2/L1
- `openapi.ts` : supprimer les anciennes routes, ajouter les nouvelles

## Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/db/init/06-proof-jobs.sql` | **Nouveau** — table `proof_jobs` |
| `services/api/src/routes/proofs.ts` | **Nouveau** — routes generate, jobs, download |
| `services/api/src/routes/verify.ts` | Modifier — support multipart + type `client_proof` uniquement |
| `services/api/src/routes/entries.ts` | Supprimer — routes `/:id/proof` et `/proofs/by-client/:client_id` |
| `services/api/src/routes/anchors.ts` | Supprimer — routes `/:id/proof` pour L2 et L1 |
| `services/api/src/index.ts` | Ajouter route proofs, supprimer imports inutiles |
| `services/api/src/openapi.ts` | Mettre a jour — nouvelles routes, suppression anciennes |
| `services/api/src/types/openapi.ts` | Eventuellement — support multipart dans types OpenAPI |
| `services/anchoring/src/services/proof.service.ts` | Refactoriser — generation `client_proof` a la demande |
| `services/anchoring/src/services/anchor.service.ts` | Supprimer — appels a la generation automatique de proof files |
| `services/anchoring/src/index.ts` | Ajouter — worker poll `proof_jobs` |
| `docs/hidden-api-routes.md` | Mettre a jour — supprimer routes proof L2/L1 |
