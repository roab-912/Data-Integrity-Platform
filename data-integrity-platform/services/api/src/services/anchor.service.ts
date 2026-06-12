import { pool } from "../db/client";

// ── Cursor helpers ─────────────────────────────────────────────
// Cursors encode both anchored_at and id to guarantee stable pagination
// even when two anchors share the same millisecond timestamp.
//
// Format: base64(JSON.stringify({ at: "<iso>", id: "<uuid>" }))

interface CursorPayload {
  at: string;
  id: string;
}

function encodeCursor(anchoredAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ at: anchoredAt, id })).toString("base64url");
}

function decodeCursor(cursor: string): CursorPayload | null {
  try {
    return JSON.parse(Buffer.from(cursor, "base64url").toString("utf-8")) as CursorPayload;
  } catch {
    return null;
  }
}

// ── L2 Anchors ─────────────────────────────────────────────────

export interface AnchorL2 {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  anchored_at: string;
  status: string;
  /** On-chain broadcast status from blockchain_transactions (null = not broadcast). */
  onchain_status: string | null;
  chain_id: number | null;
  l1_anchor_id: string | null;
  entries_count?: number;
}

export interface ListAnchorsL2Params {
  limit: number;
  cursor?: string;
  /** Newest-first ("desc") for dashboards, oldest-first ("asc", default) for stable forward pagination. */
  order?: "asc" | "desc";
}

export interface ListAnchorsL2Result {
  anchors: AnchorL2[];
  next_cursor: string | null;
  has_more: boolean;
}

function rowToAnchorL2(row: Record<string, unknown>): AnchorL2 {
  const anchor: AnchorL2 = {
    id: row.id as string,
    chain: row.chain as string,
    tx_hash: (row.onchain_tx_hash as string | null) ?? (row.tx_hash as string | null),
    merkle_root: row.merkle_root as string,
    tree_size: Number(row.tree_size),
    tree_config: row.tree_config as Record<string, unknown>,
    anchored_at: (row.anchored_at as Date).toISOString(),
    status: row.status as string,
    onchain_status: (row.onchain_status as string | null) ?? null,
    chain_id: row.onchain_chain_id != null ? Number(row.onchain_chain_id) : null,
    l1_anchor_id: row.l1_anchor_id as string | null,
  };
  if (row.entries_count !== undefined) {
    anchor.entries_count = Number(row.entries_count);
  }
  return anchor;
}

/** Latest blockchain_transactions row per anchor, exposed as onchain_* columns. */
const ONCHAIN_LATERAL = (layer: "l2" | "l1") => `
  LEFT JOIN LATERAL (
    SELECT status, chain_id, tx_hash
    FROM blockchain_transactions
    WHERE layer = '${layer}' AND anchor_id = a.id
    ORDER BY created_at DESC
    LIMIT 1
  ) bt ON TRUE`;

const ONCHAIN_SELECT = `bt.status AS onchain_status, bt.chain_id AS onchain_chain_id, bt.tx_hash AS onchain_tx_hash`;
const ONCHAIN_GROUP = `bt.status, bt.chain_id, bt.tx_hash`;

export async function listAnchorsL2(
  params: ListAnchorsL2Params,
): Promise<ListAnchorsL2Result> {
  const desc = params.order === "desc";
  const cmp = desc ? "<" : ">";
  const dir = desc ? "DESC" : "ASC";
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (params.cursor) {
    const decoded = decodeCursor(params.cursor);
    if (decoded) {
      conditions.push(`(a.anchored_at, a.id::text) ${cmp} ($${paramIndex++}::timestamptz, $${paramIndex++})`);
      values.push(decoded.at, decoded.id);
    }
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT a.*, COUNT(ae.id)::int AS entries_count, ${ONCHAIN_SELECT}
    FROM anchors_l2 a
    LEFT JOIN anchor_l2_entries ae ON ae.anchor_id = a.id
    ${ONCHAIN_LATERAL("l2")}
    ${whereClause}
    GROUP BY a.id, ${ONCHAIN_GROUP}
    ORDER BY a.anchored_at ${dir}, a.id ${dir}
    LIMIT $${paramIndex}
  `;

  const result = await pool.query(query, values);

  const hasMore = result.rows.length > params.limit;
  const anchors = result.rows.slice(0, params.limit).map(rowToAnchorL2);
  const nextCursor = hasMore
    ? encodeCursor(anchors[anchors.length - 1].anchored_at, anchors[anchors.length - 1].id)
    : null;

  return { anchors, next_cursor: nextCursor, has_more: hasMore };
}

export async function getAnchorL2ById(id: string): Promise<AnchorL2 | null> {
  const result = await pool.query(
    `SELECT a.*, COUNT(ae.id)::int AS entries_count, ${ONCHAIN_SELECT}
     FROM anchors_l2 a
     LEFT JOIN anchor_l2_entries ae ON ae.anchor_id = a.id
     ${ONCHAIN_LATERAL("l2")}
     WHERE a.id = $1
     GROUP BY a.id, ${ONCHAIN_GROUP}`,
    [id],
  );

  if (result.rows.length === 0) return null;
  return rowToAnchorL2(result.rows[0]);
}

// ── L1 Anchors ─────────────────────────────────────────────────

export interface AnchorL1 {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  anchored_at: string;
  status: string;
  onchain_status: string | null;
  chain_id: number | null;
  l2_anchors_count?: number;
}

export interface ListAnchorsL1Params {
  limit: number;
  cursor?: string;
  order?: "asc" | "desc";
}

export interface ListAnchorsL1Result {
  anchors: AnchorL1[];
  next_cursor: string | null;
  has_more: boolean;
}

function rowToAnchorL1(row: Record<string, unknown>): AnchorL1 {
  const anchor: AnchorL1 = {
    id: row.id as string,
    chain: row.chain as string,
    tx_hash: (row.onchain_tx_hash as string | null) ?? (row.tx_hash as string | null),
    merkle_root: row.merkle_root as string,
    tree_size: Number(row.tree_size),
    tree_config: row.tree_config as Record<string, unknown>,
    anchored_at: (row.anchored_at as Date).toISOString(),
    status: row.status as string,
    onchain_status: (row.onchain_status as string | null) ?? null,
    chain_id: row.onchain_chain_id != null ? Number(row.onchain_chain_id) : null,
  };
  if (row.l2_anchors_count !== undefined) {
    anchor.l2_anchors_count = Number(row.l2_anchors_count);
  }
  return anchor;
}

export async function listAnchorsL1(
  params: ListAnchorsL1Params,
): Promise<ListAnchorsL1Result> {
  const desc = params.order === "desc";
  const cmp = desc ? "<" : ">";
  const dir = desc ? "DESC" : "ASC";
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (params.cursor) {
    const decoded = decodeCursor(params.cursor);
    if (decoded) {
      conditions.push(`(a.anchored_at, a.id::text) ${cmp} ($${paramIndex++}::timestamptz, $${paramIndex++})`);
      values.push(decoded.at, decoded.id);
    }
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT a.*, COUNT(al.id)::int AS l2_anchors_count, ${ONCHAIN_SELECT}
    FROM anchors_l1 a
    LEFT JOIN anchor_l1_l2 al ON al.anchor_l1_id = a.id
    ${ONCHAIN_LATERAL("l1")}
    ${whereClause}
    GROUP BY a.id, ${ONCHAIN_GROUP}
    ORDER BY a.anchored_at ${dir}, a.id ${dir}
    LIMIT $${paramIndex}
  `;

  const result = await pool.query(query, values);

  const hasMore = result.rows.length > params.limit;
  const anchors = result.rows.slice(0, params.limit).map(rowToAnchorL1);
  const nextCursor = hasMore
    ? encodeCursor(anchors[anchors.length - 1].anchored_at, anchors[anchors.length - 1].id)
    : null;

  return { anchors, next_cursor: nextCursor, has_more: hasMore };
}

export async function getAnchorL1ById(id: string): Promise<AnchorL1 | null> {
  const result = await pool.query(
    `SELECT a.*, COUNT(al.id)::int AS l2_anchors_count, ${ONCHAIN_SELECT}
     FROM anchors_l1 a
     LEFT JOIN anchor_l1_l2 al ON al.anchor_l1_id = a.id
     ${ONCHAIN_LATERAL("l1")}
     WHERE a.id = $1
     GROUP BY a.id, ${ONCHAIN_GROUP}`,
    [id],
  );

  if (result.rows.length === 0) return null;
  return rowToAnchorL1(result.rows[0]);
}
