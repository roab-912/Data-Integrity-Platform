# Schéma de base de données

## Vue d'ensemble

La base de données PostgreSQL 16 est la **source de vérité unique** de la plateforme. Son schéma est initialisé par les fichiers `services/db/init/NN-*.sql`, exécutés dans l'ordre numérique au premier démarrage du container `db`.

---

## Diagramme des relations

```
api_keys ──────────────────────────────────┐
  │ (client_id)                            │
  │                                        ▼
  ├──► api_key_usage                admin_audit_log
  │      (client_id, year_month)
  │
  └──► entries ─────────────────────────────────────────┐
         │ (id)                                         │
         │                                              │
         ├──► anchor_l2_entries ──► anchors_l2 ────────►┤
         │       (entry_id)            │ (id)           │
         │                            │                 │
         │                            ├──► anchor_l1_l2 ──► anchors_l1
         │                            │       (anchor_l2_id)     │ (id)
         │                            │                          │
         │                            ├──► blockchain_transactions
         │                            │       (layer, anchor_id)
         │                            │
         │                            └──► rfc3161_timestamps
         │                                    (anchor_type, anchor_id)
         │
         └──► proof_jobs ──► proof_files (legacy)
                (client_id)
```

---

## Tables

### `entries` — Registre immuable des données

Fichier : `01-schema.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | Identifiant unique de l'entrée |
| `client_id` | VARCHAR(255) | Identifiant du client propriétaire |
| `payload` | JSONB | Données arbitraires soumises par le client |
| `data_hash` | CHAR(66) | `keccak256(id + deterministicStringify(payload))` au format `0x...` |
| `sequence_number` | BIGSERIAL UNIQUE | Numéro séquentiel global immuable |
| `created_at` | TIMESTAMPTZ | Horodatage de création |
| `first_anchor_l2_id` | UUID | Premier ancrage L2 de cette entrée |
| `latest_anchor_l2_id` | UUID | Dernier ancrage L2 (en cas de ré-ancrage) |
| `status` | VARCHAR(20) | `pending` → `anchored_l2` → `anchored_l1` |
| `tags` | TEXT[] | Labels catégoriels (indexés via GIN) |

**Trigger immuabilité** (`prevent_mutation`) :
- Toute `DELETE` est bloquée avec exception
- Tout `UPDATE` modifiant `payload`, `data_hash`, `client_id`, `created_at`, `sequence_number` ou `tags` est bloqué
- Seule la progression du statut et la mise à jour des ancres est autorisée

---

### `anchors_l2` — Ancres Merkle horaires

Fichier : `01-schema.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | Identifiant de l'ancre |
| `chain` | VARCHAR(50) | Réseau blockchain (ex: `ethereum sepolia`) |
| `tx_hash` | VARCHAR(66) | Hash de la transaction (`null` jusqu'à confirmation on-chain) |
| `merkle_root` | CHAR(66) | Racine de l'arbre de Merkle des `data_hash` des entrées |
| `tree_size` | INT | Nombre de feuilles dans l'arbre |
| `tree_config` | JSONB | Métadonnées de construction de l'arbre |
| `anchored_at` | TIMESTAMPTZ | Date de création de l'ancre |
| `status` | VARCHAR(20) | `pending` / `confirmed` / `failed` |
| `l1_anchor_id` | UUID FK | Référence vers l'ancre L1 parente (null si non encore incluse) |

---

### `anchors_l1` — Ancres Merkle journalières

Fichier : `01-schema.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | Identifiant de l'ancre |
| `chain` | VARCHAR(50) | Réseau blockchain (ex: `ethereum mainnet`) |
| `tx_hash` | VARCHAR(66) | Hash de la transaction on-chain |
| `merkle_root` | CHAR(66) | Racine de l'arbre des `merkle_root` des ancres L2 |
| `tree_size` | INT | Nombre d'ancres L2 incluses |
| `tree_config` | JSONB | Métadonnées de construction |
| `anchored_at` | TIMESTAMPTZ | Date de création |
| `status` | VARCHAR(20) | `pending` / `confirmed` / `failed` |

---

### `anchor_l2_entries` — Table pivot Entrée ↔ Ancre L2

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `anchor_id` | UUID FK → `anchors_l2.id` | Ancre L2 |
| `entry_id` | UUID FK → `entries.id` | Entrée |
| `leaf_index` | INT | Position de la feuille dans l'arbre |
| `merkle_path` | JSONB | Chemin de Merkle (liste de siblings avec position) |

Contrainte UNIQUE sur `(anchor_id, entry_id)`.

---

### `anchor_l1_l2` — Table pivot Ancre L2 ↔ Ancre L1

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `anchor_l1_id` | UUID FK → `anchors_l1.id` | Ancre L1 |
| `anchor_l2_id` | UUID FK → `anchors_l2.id` | Ancre L2 |
| `leaf_index` | INT | Position dans l'arbre L1 |
| `merkle_path` | JSONB | Chemin de Merkle de la racine L2 dans l'arbre L1 |

---

### `blockchain_transactions` — File de transactions

Fichier : `02-blockchain.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `layer` | VARCHAR(2) | `l2` ou `l1` |
| `anchor_id` | UUID | Référence vers l'ancre correspondante |
| `merkle_root` | CHAR(66) | Racine à ancrer on-chain |
| `chain` | VARCHAR(50) | Réseau cible |
| `chain_id` | INT | Chain ID EVM |
| `contract_address` | VARCHAR(42) | Adresse du smart contract |
| `tx_hash` | VARCHAR(66) | Hash de la transaction (null jusqu'à soumission) |
| `block_number` | BIGINT | Numéro de bloc de confirmation |
| `block_timestamp` | TIMESTAMPTZ | Timestamp du bloc |
| `gas_used` | BIGINT | Gas consommé |
| `status` | VARCHAR(20) | `pending` → `submitted` → `confirmed` / `failed` |
| `attempts` | INT | Nombre de tentatives |
| `last_error` | TEXT | Dernier message d'erreur |
| `created_at` | TIMESTAMPTZ | — |
| `confirmed_at` | TIMESTAMPTZ | Date de confirmation on-chain |

---

### `rfc3161_timestamps` — Horodatages qualifiés

Fichier : `03-rfc3161.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `anchor_type` | VARCHAR(2) | `l2` ou `l1` |
| `anchor_id` | UUID | Ancre horodatée |
| `tsa_url` | TEXT | URL de la TSA utilisée |
| `hash_algorithm` | VARCHAR(20) | Algorithme utilisé pour le token |
| `token` | BYTEA | Token RFC 3161 brut |
| `tsa_timestamp` | TIMESTAMPTZ | Horodatage certifié par la TSA |
| `tsa_serial_number` | TEXT | Numéro de série du token |

Contrainte UNIQUE sur `(anchor_type, anchor_id)` — un seul token par ancre.

---

### `api_keys` — Clés d'authentification

Fichier : `05-api-keys.sql` + `08-api-key-audit.sql` + `10-api-key-quota.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `client_id` | VARCHAR(255) UNIQUE | Identifiant du client |
| `key_hash` | CHAR(64) UNIQUE | SHA-256 de la clé brute (jamais stockée en clair) |
| `created_at` | TIMESTAMPTZ | Date de création |
| `last_used_at` | TIMESTAMPTZ | Dernière utilisation (mise à jour en fire-and-forget) |
| `monthly_write_limit` | INT | Quota d'écritures par mois calendaire (défaut : 10 000) |

---

### `api_key_usage` — Suivi du quota mensuel

Fichier : `10-api-key-quota.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `client_id` | VARCHAR(255) FK → `api_keys.client_id` | Client |
| `year_month` | CHAR(7) | Mois courant au format `YYYY-MM` |
| `write_count` | INT ≥ 0 | Nombre d'écritures effectuées ce mois |

PK composite sur `(client_id, year_month)`. `ON DELETE CASCADE` : la suppression d'une clé efface son historique.

---

### `proof_jobs` — Jobs de génération de preuves

Fichier : `06-proof-jobs.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | Identifiant du job |
| `client_id` | VARCHAR(255) | Client demandeur |
| `status` | VARCHAR(20) | `pending` → `generating` → `ready` / `failed` |
| `filters` | JSONB | Filtres appliqués à la génération |
| `file_path` | TEXT | Chemin du fichier généré sur le volume partagé |
| `file_hash` | CHAR(66) | Hash du fichier pour vérification d'intégrité au téléchargement |
| `file_size_bytes` | BIGINT | Taille du fichier |
| `entries_count` | INT | Nombre d'entrées incluses dans la preuve |
| `error` | TEXT | Message d'erreur si `status=failed` |
| `created_at` | TIMESTAMPTZ | — |
| `started_at` | TIMESTAMPTZ | Début du traitement |
| `completed_at` | TIMESTAMPTZ | Fin du traitement |

---

### `admin_audit_log` — Journal des actions admin

Fichier : `09-admin-audit-log.sql`

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | UUID PK | — |
| `action` | VARCHAR(100) | Ex : `api_key.created`, `api_key.deleted` |
| `actor` | VARCHAR(255) | `admin` (toujours) |
| `target_type` | VARCHAR(100) | Type de la ressource cible (ex: `api_key`) |
| `target_id` | VARCHAR(255) | Identifiant de la ressource cible |
| `metadata` | JSONB | Données contextuelles optionnelles |
| `created_at` | TIMESTAMPTZ | — |

---

## Stratégie d'indexation

| Index | Table | Colonne(s) | Justification |
|-------|-------|-----------|---------------|
| `idx_entries_client_id` | entries | client_id | Filtrage par client |
| `idx_entries_status` | entries | status | Sélection des entrées `pending` pour l'ancrage |
| `idx_entries_created_at` | entries | created_at | Tri chronologique |
| `idx_entries_sequence` | entries | sequence_number | Curseur de pagination |
| `idx_entries_tags` | entries | tags (GIN) | Recherche multi-tags performante |
| `idx_anchors_l2_status` | anchors_l2 | status | Sélection des L2 non confirmées |
| `idx_blockchain_tx_status` | blockchain_transactions | (status, created_at) | Polling des transactions en attente |
| `idx_proof_jobs_client_id` | proof_jobs | (client_id, created_at DESC) | Listing des jobs par client |
| `idx_proof_jobs_status` | proof_jobs | status WHERE='pending' | Index partiel sur les jobs non traités |

---

## Fichiers d'initialisation

| Fichier | Contenu |
|---------|---------|
| `01-schema.sql` | Tables core (entries, anchors_l2/l1, pivots, trigger immuabilité) |
| `02-blockchain.sql` | Table blockchain_transactions |
| `03-rfc3161.sql` | Table rfc3161_timestamps |
| `04-sha256-support.sql` | Support algorithme SHA-256 |
| `05-api-keys.sql` | Table api_keys |
| `06-proof-jobs.sql` | Table proof_jobs |
| `07-indexes.sql` | Index additionnels |
| `08-api-key-audit.sql` | Colonne last_used_at sur api_keys |
| `09-admin-audit-log.sql` | Table admin_audit_log |
| `10-api-key-quota.sql` | Colonne monthly_write_limit + table api_key_usage |

---

## Cycle de vie d'une entrée

```
Création
  │
  ▼
status = 'pending'
  │
  │ POST /anchors/l2/trigger
  ▼
status = 'anchored_l2'
  anchor_l2_entries créé (merkle_path L2 disponible)
  │
  │ POST /anchors/l1/trigger
  ▼
status = 'anchored_l1'
  anchor_l1_l2 créé (merkle_path L1 disponible)
  Preuve complète (L2 + L1) générée possible
```
