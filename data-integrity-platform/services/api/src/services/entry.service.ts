import { randomUUID } from "crypto";
import { pool } from "../db/client";
import { computeHash } from "../shared/hash";

export interface Entry {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  tags: string[];
  // Global counter — internal ordering / cursor pagination only.
  sequence_number: number;
  // Per-client number shown to the user (1, 2, 3… for each client).
  client_sequence_number: number;
  created_at: string;
  first_anchor_l2_id: string | null;
  latest_anchor_l2_id: string | null;
  status: string;
}

export interface ListEntriesParams {
  client_id?: string;
  status?: string;
  tags?: string[];
  tags_mode?: "and" | "or";
  limit: number;
  cursor?: number;
  /** Sort by sequence number. Default 'asc' (oldest first) for back-compat. */
  order?: "asc" | "desc";
}

export interface ListEntriesResult {
  entries: Entry[];
  next_cursor: number | null;
  has_more: boolean;
}

function rowToEntry(row: Record<string, unknown>): Entry {
  return {
    id: row.id as string,
    client_id: row.client_id as string,
    payload: row.payload,
    data_hash: row.data_hash as string,
    tags: (row.tags as string[]) || [],
    sequence_number: Number(row.sequence_number),
    client_sequence_number: Number(row.client_sequence_number),
    created_at: (row.created_at as Date).toISOString(),
    first_anchor_l2_id: row.first_anchor_l2_id as string | null,
    latest_anchor_l2_id: row.latest_anchor_l2_id as string | null,
    status: row.status as string,
  };
}

export async function createEntry(
  clientId: string,
  payload: unknown,
  tags: string[] = [],
): Promise<Entry> {
  const entryId = randomUUID();
  const dataHash = computeHash(entryId, payload);

  // Assign the per-client number atomically: the counter UPSERT locks the
  // client's row, serialising concurrent inserts for that client without gaps
  // or collisions, then the entry is inserted with the returned number.
  const result = await pool.query(
    `WITH seq AS (
       INSERT INTO client_entry_counters (client_id, last_seq)
       VALUES ($2, 1)
       ON CONFLICT (client_id)
       DO UPDATE SET last_seq = client_entry_counters.last_seq + 1
       RETURNING last_seq
     )
     INSERT INTO entries (id, client_id, payload, data_hash, tags, client_sequence_number)
     SELECT $1, $2, $3, $4, $5, seq.last_seq FROM seq
     RETURNING *`,
    [entryId, clientId, JSON.stringify(payload), dataHash, tags],
  );

  return rowToEntry(result.rows[0]);
}

export async function getEntryById(id: string): Promise<Entry | null> {
  const result = await pool.query(
    `SELECT id, client_id, payload, data_hash, tags, sequence_number,
            client_sequence_number, created_at, first_anchor_l2_id,
            latest_anchor_l2_id, status
     FROM entries WHERE id = $1`,
    [id],
  );

  if (result.rows.length === 0) {
    return null;
  }

  return rowToEntry(result.rows[0]);
}

export async function listEntries(
  params: ListEntriesParams,
): Promise<ListEntriesResult> {
  const desc = params.order === "desc";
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
    conditions.push(`sequence_number ${desc ? "<" : ">"} $${paramIndex++}`);
    values.push(params.cursor);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT * FROM entries
    ${whereClause}
    ORDER BY sequence_number ${desc ? "DESC" : "ASC"}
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
