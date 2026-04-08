# Design: Systeme de tags pour les ecritures

## Contexte

La plateforme d'integrite de donnees permet de creer des ecritures (entries) associees a un `client_id`, puis de les ancrer dans des arbres Merkle (L2/L1). Les utilisateurs souhaitent pouvoir classifier leurs ecritures avec des tags libres (ex: "administratif", "financier") et filtrer par tag lors du listing et de la generation de preuves.

## Decisions

- **Tags libres** : pas de liste predefinie, les utilisateurs creent les tags a la volee lors de la creation d'une ecriture.
- **Immutables** : les tags sont definis a la creation et ne peuvent plus etre modifies (coherent avec la philosophie append-only).
- **Stockage** : colonne `tags TEXT[]` directement sur la table `entries` (pas de table pivot).
- **Normalisation** : tags convertis en minuscule, dedupliques.
- **Filtrage** : support du filtre par un ou plusieurs tags, avec mode ET (tous les tags presents) ou OU (au moins un tag present).

## 1. Base de donnees

### Nouvelle colonne

```sql
ALTER TABLE entries ADD COLUMN tags TEXT[] NOT NULL DEFAULT '{}';
```

### Index GIN

```sql
CREATE INDEX idx_entries_tags ON entries USING GIN(tags);
```

L'operateur `@>` (contient tous) et `&&` (intersection non vide) utilisent cet index.

### Trigger append-only

Ajouter `tags` dans la liste des champs proteges du trigger `prevent_mutation` :

```sql
IF NEW.tags IS DISTINCT FROM OLD.tags THEN
    RAISE EXCEPTION 'Modification des données interdite sur table append-only';
END IF;
```

## 2. API — Creation d'ecriture

**Endpoint** : `POST /api/v1/entries`

### Body (modification)

```json
{
  "client_id": "client-123",
  "payload": { "montant": 1500 },
  "tags": ["financier", "urgent"]
}
```

- `tags` est optionnel (defaut : `[]`)
- Validation Zod :
  - Tableau de strings
  - Chaque tag : string non vide, trim, longueur max 50 caracteres
  - Max 20 tags par ecriture
  - Dedupliques apres normalisation en minuscule

### Schema Zod

```typescript
const createEntrySchema = z.object({
  client_id: z.string().min(1, "client_id is required"),
  payload: z.record(z.unknown()).refine((val) => val !== null, {
    message: "payload must be a non-null object",
  }),
  tags: z
    .array(z.string().trim().min(1).max(50))
    .max(20)
    .default([])
    .transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]),
});
```

### Service

`createEntry` accepte un troisieme parametre `tags: string[]` et l'insere dans la colonne :

```typescript
export async function createEntry(
  clientId: string,
  payload: unknown,
  tags: string[] = [],
): Promise<Entry> {
  const dataHash = computeHash(payload);
  const result = await pool.query(
    `INSERT INTO entries (client_id, payload, data_hash, tags)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [clientId, JSON.stringify(payload), dataHash, tags],
  );
  return rowToEntry(result.rows[0]);
}
```

## 3. API — Listing des ecritures

**Endpoint** : `GET /api/v1/entries`

### Nouveaux query params

| Param | Type | Description |
|-------|------|-------------|
| `tags` | string | Tags separes par virgules, ex: `financier,administratif` |
| `tags_mode` | `"and"` \| `"or"` | Mode de filtrage. Defaut : `"and"` |

### Logique SQL

- **Mode AND** : `WHERE tags @> ARRAY['financier','administratif']` — l'ecriture contient TOUS les tags demandes
- **Mode OR** : `WHERE tags && ARRAY['financier','administratif']` — l'ecriture contient AU MOINS UN des tags demandes

### Schema Zod (modification)

```typescript
const listEntriesSchema = z.object({
  client_id: z.string().optional(),
  status: z.enum(["pending", "anchored_l2", "anchored_l1"]).optional(),
  tags: z.string().optional().transform((val) =>
    val ? val.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean) : undefined
  ),
  tags_mode: z.enum(["and", "or"]).default("and"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.coerce.number().int().positive().optional(),
});
```

### Service (modification de listEntries)

Ajout des conditions dans le builder de requete :

```typescript
if (params.tags && params.tags.length > 0) {
  if (params.tags_mode === "or") {
    conditions.push(`tags && $${paramIndex++}::text[]`);
  } else {
    conditions.push(`tags @> $${paramIndex++}::text[]`);
  }
  values.push(params.tags);
}
```

## 4. API — Preuves par client avec filtre tag

**Endpoint** : `GET /api/v1/entries/proofs/by-client/:client_id`

### Nouveaux query params

Memes parametres que le listing : `tags` et `tags_mode`.

### Modification

Le endpoint utilise deja `listEntries` en interne. Il suffit de passer les parametres `tags` et `tags_mode` a l'appel existant :

```typescript
const result = await listEntries({
  client_id: clientId,
  limit: 200,
  tags: parsedTags,
  tags_mode: parsedMode,
});
```

### Preuves generees

Les tags apparaissent dans l'objet `entry` de chaque preuve :

```json
{
  "entry": {
    "entry_id": "...",
    "client_id": "client-123",
    "tags": ["financier"],
    "payload": { ... },
    "data_hash": "...",
    ...
  }
}
```

## 5. Types TypeScript

### Interface Entry (modification)

```typescript
export interface Entry {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  tags: string[];
  sequence_number: number;
  created_at: string;
  first_anchor_l2_id: string | null;
  latest_anchor_l2_id: string | null;
  status: string;
}
```

### Interface ListEntriesParams (modification)

```typescript
export interface ListEntriesParams {
  client_id?: string;
  status?: string;
  tags?: string[];
  tags_mode?: "and" | "or";
  limit: number;
  cursor?: number;
}
```

### Interface SingleEntryProof (modification)

Ajout de `tags: string[]` dans le bloc `entry` de `SingleEntryProof`.

## 6. Fichiers impactes

| Fichier | Modification |
|---------|-------------|
| `services/db/init/01-schema.sql` | Colonne `tags`, index GIN, trigger |
| `services/api/src/services/entry.service.ts` | Interface Entry, createEntry, listEntries |
| `services/api/src/routes/entries.ts` | Schemas Zod, passage des tags aux services, tags dans les preuves |
| `services/api/src/shared/types.ts` | Ajout tags dans SingleEntryProof.entry |

## 7. Hors perimetre

- Pas d'endpoint dedie a la gestion des tags (CRUD sur tags)
- Pas de suggestions/autocompletion de tags
- Pas de modification des tags apres creation
