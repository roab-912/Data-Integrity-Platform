# Entry Tags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add free-form tags to entries, with filtering by tags on listing and proof generation endpoints.

**Architecture:** Add a `tags TEXT[]` column to the `entries` table with a GIN index. Update the API layer (Zod schemas, service, route handlers) to accept tags on creation and filter by tags on listing/proofs. Tags are immutable (append-only trigger) and normalized to lowercase.

**Tech Stack:** PostgreSQL (TEXT[], GIN index), Express, Zod, TypeScript

---

### Task 1: Database Schema — Add tags column, index, and trigger update

**Files:**
- Modify: `services/db/init/01-schema.sql:1-13` (entries table definition)
- Modify: `services/db/init/01-schema.sql:96-112` (prevent_mutation trigger)

- [ ] **Step 1: Add `tags` column to `entries` table**

In `services/db/init/01-schema.sql`, modify the `CREATE TABLE entries` statement to add the `tags` column after `status`:

```sql
CREATE TABLE entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL,
    data_hash CHAR(66) NOT NULL,
    sequence_number BIGSERIAL UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    first_anchor_l2_id UUID DEFAULT NULL,
    latest_anchor_l2_id UUID DEFAULT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'anchored_l2', 'anchored_l1')),
    tags TEXT[] NOT NULL DEFAULT '{}'
);
```

- [ ] **Step 2: Add GIN index for tags**

Add this line after the existing indexes (after line 20):

```sql
CREATE INDEX idx_entries_tags ON entries USING GIN(tags);
```

- [ ] **Step 3: Update the prevent_mutation trigger to protect tags**

In the same file, update the `prevent_mutation` function. Add `tags` to the immutable fields check. Replace the existing IF block inside the `TG_OP = 'UPDATE'` check:

```sql
CREATE OR REPLACE FUNCTION prevent_mutation() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'DELETE interdit sur table append-only: %', TG_TABLE_NAME;
    END IF;
    IF TG_OP = 'UPDATE' THEN
        IF NEW.payload IS DISTINCT FROM OLD.payload
           OR NEW.data_hash IS DISTINCT FROM OLD.data_hash
           OR NEW.client_id IS DISTINCT FROM OLD.client_id
           OR NEW.created_at IS DISTINCT FROM OLD.created_at
           OR NEW.sequence_number IS DISTINCT FROM OLD.sequence_number
           OR NEW.tags IS DISTINCT FROM OLD.tags THEN
            RAISE EXCEPTION 'Modification des données interdite sur table append-only';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

- [ ] **Step 4: Commit**

```bash
git add services/db/init/01-schema.sql
git commit -m "feat(db): add tags column with GIN index and append-only protection"
```

---

### Task 2: TypeScript Types — Update Entry and ListEntriesParams interfaces

**Files:**
- Modify: `services/api/src/services/entry.service.ts:4-14` (Entry interface)
- Modify: `services/api/src/services/entry.service.ts:16-22` (ListEntriesParams interface)
- Modify: `services/api/src/shared/types.ts:125-158` (SingleEntryProof interface)

- [ ] **Step 1: Add `tags` to the `Entry` interface**

In `services/api/src/services/entry.service.ts`, update the `Entry` interface to add `tags` after `data_hash`:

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

- [ ] **Step 2: Add `tags` and `tags_mode` to `ListEntriesParams`**

In the same file, update `ListEntriesParams`:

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

- [ ] **Step 3: Update `rowToEntry` to include tags**

In the same file, update the `rowToEntry` function (line 29-41):

```typescript
function rowToEntry(row: Record<string, unknown>): Entry {
  return {
    id: row.id as string,
    client_id: row.client_id as string,
    payload: row.payload,
    data_hash: row.data_hash as string,
    tags: (row.tags as string[]) || [],
    sequence_number: Number(row.sequence_number),
    created_at: (row.created_at as Date).toISOString(),
    first_anchor_l2_id: row.first_anchor_l2_id as string | null,
    latest_anchor_l2_id: row.latest_anchor_l2_id as string | null,
    status: row.status as string,
  };
}
```

- [ ] **Step 4: Add `tags` to `SingleEntryProof` entry block**

In `services/api/src/shared/types.ts`, update the `entry` field inside `SingleEntryProof` (line 147):

```typescript
  entry: {
    leaf_index: number;
    entry_id: string;
    client_id: string;
    tags: string[];
    payload: unknown;
    data_hash: string;
    created_at: string;
    sequence_number: number;
  };
```

- [ ] **Step 5: Commit**

```bash
git add services/api/src/services/entry.service.ts services/api/src/shared/types.ts
git commit -m "feat(types): add tags to Entry, ListEntriesParams, and SingleEntryProof"
```

---

### Task 3: Service Layer — Update createEntry and listEntries

**Files:**
- Modify: `services/api/src/services/entry.service.ts:43-57` (createEntry function)
- Modify: `services/api/src/services/entry.service.ts:69-117` (listEntries function)

- [ ] **Step 1: Update `createEntry` to accept and insert tags**

In `services/api/src/services/entry.service.ts`, replace the `createEntry` function:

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

- [ ] **Step 2: Update `listEntries` to filter by tags**

In the same file, replace the `listEntries` function:

```typescript
export async function listEntries(
  params: ListEntriesParams,
): Promise<ListEntriesResult> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (params.client_id) {
    conditions.push(`client_id = $${paramIndex++}`);
    values.push(params.client_id);
  }

  if (params.status) {
    conditions.push(`status = $${paramIndex++}`);
    values.push(params.status);
  }

  if (params.tags && params.tags.length > 0) {
    if (params.tags_mode === "or") {
      conditions.push(`tags && $${paramIndex++}::text[]`);
    } else {
      conditions.push(`tags @> $${paramIndex++}::text[]`);
    }
    values.push(params.tags);
  }

  if (params.cursor) {
    conditions.push(`sequence_number > $${paramIndex++}`);
    values.push(params.cursor);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT * FROM entries
    ${whereClause}
    ORDER BY sequence_number ASC
    LIMIT $${paramIndex}
  `;

  const result = await pool.query(query, values);

  const hasMore = result.rows.length > params.limit;
  const entries = result.rows.slice(0, params.limit).map(rowToEntry);
  const nextCursor = hasMore
    ? entries[entries.length - 1].sequence_number
    : null;

  return {
    entries,
    next_cursor: nextCursor,
    has_more: hasMore,
  };
}
```

- [ ] **Step 3: Commit**

```bash
git add services/api/src/services/entry.service.ts
git commit -m "feat(service): support tags in createEntry and listEntries"
```

---

### Task 4: Route Layer — Update Zod schemas and handlers

**Files:**
- Modify: `services/api/src/routes/entries.ts:18-32` (Zod schemas)
- Modify: `services/api/src/routes/entries.ts:34-52` (POST handler)
- Modify: `services/api/src/routes/entries.ts:54-72` (GET listing handler)

- [ ] **Step 1: Update `createEntrySchema` to accept tags**

In `services/api/src/routes/entries.ts`, replace the `createEntrySchema` (lines 18-23):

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

- [ ] **Step 2: Update `listEntriesSchema` to accept tags and tags_mode**

In the same file, replace the `listEntriesSchema` (lines 25-32):

```typescript
const listEntriesSchema = z.object({
  client_id: z.string().optional(),
  status: z
    .enum(["pending", "anchored_l2", "anchored_l1"])
    .optional(),
  tags: z
    .string()
    .optional()
    .transform((val) =>
      val
        ? val.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
        : undefined,
    ),
  tags_mode: z.enum(["and", "or"]).default("and"),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.coerce.number().int().positive().optional(),
});
```

- [ ] **Step 3: Update POST handler to pass tags to createEntry**

In the same file, update the POST handler (line 46). Replace:

```typescript
const entry = await createEntry(parsed.data.client_id, parsed.data.payload);
```

with:

```typescript
const entry = await createEntry(parsed.data.client_id, parsed.data.payload, parsed.data.tags);
```

- [ ] **Step 4: Commit**

```bash
git add services/api/src/routes/entries.ts
git commit -m "feat(routes): add tags to create/list Zod schemas and POST handler"
```

---

### Task 5: Proofs Endpoint — Add tag filtering and tags in proof output

**Files:**
- Modify: `services/api/src/routes/entries.ts:74-231` (proofs/by-client handler)
- Modify: `services/api/src/routes/entries.ts:278-430` (single entry proof handler)

- [ ] **Step 1: Add tag filtering to proofs/by-client handler**

In `services/api/src/routes/entries.ts`, update the proofs/by-client handler. After the `clientId` validation (line 82), add tag parsing and pass tags to `listEntries`:

Replace lines 84-88:

```typescript
      // Get all anchored entries for this client
      const result = await listEntries({
        client_id: clientId,
        limit: 200,
      });
```

with:

```typescript
      // Parse optional tag filters
      const tagsParam = req.query.tags as string | undefined;
      const parsedTags = tagsParam
        ? tagsParam.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
        : undefined;
      const tagsMode = (req.query.tags_mode as string) === "or" ? "or" as const : "and" as const;

      // Get all anchored entries for this client
      const result = await listEntries({
        client_id: clientId,
        limit: 200,
        tags: parsedTags,
        tags_mode: tagsMode,
      });
```

- [ ] **Step 2: Add `tags` to the entry object in proof output (proofs/by-client)**

In the same handler, find the `entry` block inside the `proof` object (around line 148-155). Add `tags` after `client_id`:

```typescript
          entry: {
            leaf_index: l2Data.leaf_index,
            entry_id: l2Data.entry.id as string,
            client_id: l2Data.entry.client_id as string,
            tags: (l2Data.entry.tags as string[]) || [],
            payload: l2Data.entry.payload,
            data_hash: dataHash,
            created_at: l2Data.entry.created_at as string,
            sequence_number: l2Data.entry.sequence_number as number,
          },
```

- [ ] **Step 3: Add `tags` to the entry object in single entry proof handler**

In the `/:id/proof` handler, find the similar `entry` block (around line 347-354). Add `tags` after `client_id`:

```typescript
        entry: {
          leaf_index: l2Data.leaf_index,
          entry_id: l2Data.entry.id as string,
          client_id: l2Data.entry.client_id as string,
          tags: (l2Data.entry.tags as string[]) || [],
          payload: l2Data.entry.payload,
          data_hash: dataHash,
          created_at: l2Data.entry.created_at as string,
          sequence_number: l2Data.entry.sequence_number as number,
        },
```

- [ ] **Step 4: Commit**

```bash
git add services/api/src/routes/entries.ts
git commit -m "feat(routes): add tag filtering to proofs endpoint and tags in proof output"
```

---

### Task 6: Build and Verify

**Files:**
- No new files

- [ ] **Step 1: Build the TypeScript project**

```bash
cd services/api && npx tsc --noEmit
```

Expected: no errors.

- [ ] **Step 2: Fix any type errors if present**

If there are type errors, fix them based on the compiler output.

- [ ] **Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix: resolve any type errors from tags implementation"
```

Only commit if there were fixes needed.
