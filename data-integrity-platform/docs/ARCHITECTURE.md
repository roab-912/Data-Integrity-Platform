# Architecture technique

## Vue d'ensemble

La plateforme est composée de **trois services Docker** qui coopèrent pour garantir l'intégrité et l'immuabilité des données enregistrées.

```
┌──────────────────────────────────────────────────────────────┐
│                     API Service  :3000                       │
│                                                              │
│  ┌──────────────┐  ┌─────────────┐  ┌────────────────────┐  │
│  │   Entries    │  │  Anchors    │  │  Proofs / Verify   │  │
│  │  (CRUD +     │  │ (L2/L1      │  │  (génération +     │  │
│  │   quota)     │  │  trigger)   │  │   vérification)    │  │
│  └──────┬───────┘  └──────┬──────┘  └────────┬───────────┘  │
│         │                 │                   │              │
└─────────┼─────────────────┼───────────────────┼──────────────┘
          │ pg pool         │ HTTP interne       │
          ▼                 ▼                   ▼
┌──────────────────┐  ┌─────────────────────────────────────┐
│  PostgreSQL 16   │  │       Anchoring Service  :3001      │
│                  │  │                                     │
│  Source de       │  │  ┌──────────┐  ┌────────────────┐  │
│  vérité unique   │  │  │  Merkle  │  │  Blockchain    │  │
│                  │  │  │  Builder │  │  Processor     │  │
│  (voir DATABASE) │  │  └──────────┘  └────────────────┘  │
└──────────────────┘  │  ┌──────────┐  ┌────────────────┐  │
                      │  │  TSA /   │  │  Proof Job     │  │
                      │  │ RFC 3161 │  │  Worker        │  │
                      │  └──────────┘  └────────────────┘  │
                      └────────────────────┬────────────────┘
                                           │
                           ┌───────────────┴────────────────┐
                           ▼                                ▼
                     Ethereum L2                      Ethereum L1
                  (Sepolia, horaire)              (Mainnet, journalier)
```

---

## Services

### API Service (`services/api`)

Expose l'API REST publique sur le port 3000. Responsabilités :

- Authentifier les requêtes (clés API clients + clé admin)
- Valider et persister les entrées dans PostgreSQL
- Appliquer les quotas mensuels d'écritures
- Déléguer l'ancrage et la génération de preuves au service Anchoring
- Exposer la vérification publique des preuves

### Anchoring Service (`services/anchoring`)

Service interne (port 3001, non exposé à l'extérieur). Responsabilités :

- **Construire les arbres de Merkle** à partir des hash d'entrées (L2) ou des racines L2 (L1)
- **Soumettre les transactions** sur les contrats intelligents Ethereum
- **Demander les horodatages RFC 3161** auprès d'une TSA
- **Générer les fichiers de preuve** JSON à la demande
- **Crons automatiques** : L2 toutes les heures (`0 * * * *`), L1 tous les jours à 3h UTC (`0 3 * * *`)

### Communication inter-services

L'API appelle l'Anchoring via HTTP avec un secret partagé (`ANCHORING_INTERNAL_SECRET`) dans le header `X-Internal-Secret`. Toutes les routes du service Anchoring sont protégées par ce secret.

---

## Flux de données

### 1. Écriture d'une entrée

```
Client → POST /api/v1/entries
  │
  ├── Auth (X-API-Key)
  ├── Validation (client_id, payload, tags)
  ├── Contrôle quota mensuel (api_key_usage)
  │
  └── INSERT entries (id, client_id, payload, data_hash, sequence_number, tags)
        └── data_hash = keccak256(entry_id + deterministicStringify(payload))
              status = 'pending'
```

### 2. Ancrage L2 (horaire)

```
Admin → POST /api/v1/anchors/l2/trigger
  │
  └── Anchoring Service: POST /trigger/l2
        │
        ├── SELECT entries WHERE status='pending' FOR UPDATE SKIP LOCKED
        ├── Construire arbre de Merkle
        │     feuilles = [data_hash₁, data_hash₂, ..., data_hashₙ]
        │     root     = keccak256(concat(left, right)) récursivement
        │
        ├── INSERT anchors_l2 (merkle_root, tree_size, ...)
        ├── INSERT anchor_l2_entries (anchor_id, entry_id, leaf_index, merkle_path)
        ├── UPDATE entries SET status='anchored_l2'
        │
        ├── INSERT blockchain_transactions (layer='l2', status='pending')
        └── POST TSA (async, non-bloquant) → INSERT rfc3161_timestamps
```

### 3. Confirmation blockchain L2

```
Blockchain Processor (background loop, toutes les 30s)
  │
  ├── SELECT blockchain_transactions WHERE status='pending' AND layer='l2'
  ├── eth_sendTransaction → contrat L2
  ├── UPDATE blockchain_transactions SET status='submitted', tx_hash=...
  ├── Attendre confirmation du bloc
  ├── UPDATE blockchain_transactions SET status='confirmed', block_number=...
  └── UPDATE anchors_l2 SET tx_hash=..., chain=...
```

### 4. Ancrage L1 (journalier)

```
Admin → POST /api/v1/anchors/l1/trigger
  │
  └── Anchoring Service: POST /trigger/l1
        │
        ├── SELECT anchors_l2 WHERE l1_anchor_id IS NULL FOR UPDATE SKIP LOCKED
        ├── Construire arbre de Merkle
        │     feuilles = [merkle_root_l2₁, merkle_root_l2₂, ...]
        │
        ├── INSERT anchors_l1 (merkle_root, tree_size, ...)
        ├── INSERT anchor_l1_l2 (anchor_l1_id, anchor_l2_id, leaf_index, merkle_path)
        ├── UPDATE anchors_l2 SET l1_anchor_id=...
        ├── UPDATE entries SET status='anchored_l1' (toutes les entrées dans ces L2)
        │
        ├── INSERT blockchain_transactions (layer='l1', status='pending')
        └── POST TSA (async) → INSERT rfc3161_timestamps
```

### 5. Génération d'une preuve

```
Client → POST /api/v1/proofs/generate {filters}
  │
  └── INSERT proof_jobs (status='pending', filters)
        │
        └── Proof Job Worker (polling)
              │
              ├── SELECT entries (selon filters)
              ├── Pour chaque entrée :
              │     - SELECT merkle_path depuis anchor_l2_entries
              │     - SELECT merkle_path depuis anchor_l1_l2
              │
              ├── Écrire fichier JSON (proof_<client_id>_<id>.json)
              ├── Calculer hash du fichier
              └── UPDATE proof_jobs SET status='ready', file_path, file_hash
```

### 6. Vérification (publique)

```
Anyone → POST /api/v1/verify {proof.json}
  │
  ├── Pour chaque entrée dans la preuve :
  │     a. Recalcul data_hash = keccak256(entry_id + payload) → compare
  │     b. Reconstruit racine Merkle L2 via siblings → compare à anchors_l2.merkle_root
  │     c. Reconstruit racine Merkle L1 via siblings → compare à anchors_l1.merkle_root
  │
  └── Appel anchoring: POST /verify-root {layer, merkle_root}
        └── Vérification on-chain : la racine est-elle dans le contrat ?
```

---

## Sécurité

### Authentification

- **Clés client** : format `dip_<uuid>`, stockées uniquement sous forme de hash SHA-256. La clé brute n'est jamais persistée.
- **Clé admin** : variable d'environnement `ADMIN_API_KEY`, comparaison timing-safe pour prévenir les attaques par timing.
- **Secret interne** : `ANCHORING_INTERNAL_SECRET` protège les routes du service Anchoring.

### Isolation des données

Un client authentifié ne peut accéder qu'à ses propres entrées, jobs et preuves. L'API enforce cette règle au niveau de chaque route.

### Immuabilité des entrées

Un trigger PostgreSQL `BEFORE UPDATE OR DELETE` sur la table `entries` bloque toute tentative de modification des champs fondamentaux (`payload`, `data_hash`, `client_id`, `created_at`, `sequence_number`, `tags`) ainsi que toute suppression. La seule mise à jour autorisée est la progression du statut (`pending → anchored_l2 → anchored_l1`).

### Quota d'écritures

Le quota mensuel est vérifié atomiquement via un pattern en deux requêtes sur la même connexion :
1. `INSERT ... ON CONFLICT DO NOTHING` — crée la ligne du mois si elle n'existe pas
2. `UPDATE ... WHERE write_count < monthly_write_limit RETURNING write_count` — incrément conditionnel

Si l'UPDATE ne retourne aucune ligne, le quota est atteint. Le row-level locking de PostgreSQL garantit la cohérence sous charge concurrente.

---

## Arbre de Merkle

L'implémentation (`services/anchoring/src/merkle/tree.ts`) produit un **arbre de Merkle binaire** :

- **Feuilles** : hash des données (L2) ou des racines L2 (L1)
- **Nœuds internes** : `keccak256(concat(left_bytes, right_bytes))`
- **Feuilles impaires** : la dernière feuille est dupliquée pour équilibrer l'arbre
- **Preuve d'inclusion** : liste de siblings avec leur position (`left` / `right`)

Vérification d'un chemin de preuve :
```
hash_courant = data_hash
pour chaque sibling dans merkle_path:
  si sibling.position == 'right':
    hash_courant = keccak256(hash_courant + sibling.hash)
  sinon:
    hash_courant = keccak256(sibling.hash + hash_courant)
assert hash_courant == merkle_root
```

---

## Horodatage RFC 3161

Après chaque ancrage L2 ou L1, une requête est envoyée de façon asynchrone (non-bloquante) à une TSA (Time Stamp Authority). Le token retourné est stocké dans `rfc3161_timestamps` et inclus dans les fichiers de preuve. Ces tokens sont conformes à la norme eIDAS pour les horodatages qualifiés.

---

## Stack technique

| Composant | Technologie |
|-----------|-------------|
| Runtime | Node.js 20 (Alpine) |
| Framework | Express.js |
| Langage | TypeScript 5 |
| Base de données | PostgreSQL 16 |
| Hachage | keccak-256 (défaut) ou SHA-256 |
| Blockchain | Ethereum (ethers.js) |
| Logging | Pino (JSON structuré) |
| Validation | Zod |
| Conteneurisation | Docker + Docker Compose v2 |
