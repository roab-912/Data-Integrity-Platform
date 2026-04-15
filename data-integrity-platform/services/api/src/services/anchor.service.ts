import { pool } from "../db/client";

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
  l1_anchor_id: string | null;
  entries_count?: number;
}

export interface ListAnchorsL2Params {
  limit: number;
  cursor?: string;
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
    tx_hash: row.tx_hash as string | null,
    merkle_root: row.merkle_root as string,
    tree_size: Number(row.tree_size),
    tree_config: row.tree_config as Record<string, unknown>,
    anchored_at: (row.anchored_at as Date).toISOString(),
    status: row.status as string,
    l1_anchor_id: row.l1_anchor_id as string | null,
  };
  if (row.entries_count !== undefined) {
    anchor.entries_count = Number(row.entries_count);
  }
  return anchor;
}

export async function listAnchorsL2(
  params: ListAnchorsL2Params,
): Promise<ListAnchorsL2Result> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (params.cursor) {
    conditions.push(`a.anchored_at > $${paramIndex++}`);
    values.push(params.cursor);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT a.*, COUNT(ae.id)::int AS entries_count
    FROM anchors_l2 a
    LEFT JOIN anchor_l2_entries ae ON ae.anchor_id = a.id
    ${whereClause}
    GROUP BY a.id
    ORDER BY a.anchored_at ASC
    LIMIT $${paramIndex}
  `;

  const result = await pool.query(query, values);

  const hasMore = result.rows.length > params.limit;
  const anchors = result.rows.slice(0, params.limit).map(rowToAnchorL2);
  const nextCursor = hasMore ? anchors[anchors.length - 1].anchored_at : null;

  return { anchors, next_cursor: nextCursor, has_more: hasMore };
}

export async function getAnchorL2ById(id: string): Promise<AnchorL2 | null> {
  const result = await pool.query(
    `SELECT a.*, COUNT(ae.id)::int AS entries_count
     FROM anchors_l2 a
     LEFT JOIN anchor_l2_entries ae ON ae.anchor_id = a.id
     WHERE a.id = $1
     GROUP BY a.id`,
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
  l2_anchors_count?: number;
}

export interface ListAnchorsL1Params {
  limit: number;
  cursor?: string;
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
    tx_hash: row.tx_hash as string | null,
    merkle_root: row.merkle_root as string,
    tree_size: Number(row.tree_size),
    tree_config: row.tree_config as Record<string, unknown>,
    anchored_at: (row.anchored_at as Date).toISOString(),
    status: row.status as string,
  };
  if (row.l2_anchors_count !== undefined) {
    anchor.l2_anchors_count = Number(row.l2_anchors_count);
  }
  return anchor;
}

export async function listAnchorsL1(
  params: ListAnchorsL1Params,
): Promise<ListAnchorsL1Result> {
  const conditions: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (params.cursor) {
    conditions.push(`a.anchored_at > $${paramIndex++}`);
    values.push(params.cursor);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const fetchLimit = params.limit + 1;
  values.push(fetchLimit);

  const query = `
    SELECT a.*, COUNT(al.id)::int AS l2_anchors_count
    FROM anchors_l1 a
    LEFT JOIN anchor_l1_l2 al ON al.anchor_l1_id = a.id
    ${whereClause}
    GROUP BY a.id
    ORDER BY a.anchored_at ASC
    LIMIT $${paramIndex}
  `;

  const result = await pool.query(query, values);

  const hasMore = result.rows.length > params.limit;
  const anchors = result.rows.slice(0, params.limit).map(rowToAnchorL1);
  const nextCursor = hasMore ? anchors[anchors.length - 1].anchored_at : null;

  return { anchors, next_cursor: nextCursor, has_more: hasMore };
}

export async function getAnchorL1ById(id: string): Promise<AnchorL1 | null> {
  const result = await pool.query(
    `SELECT a.*, COUNT(al.id)::int AS l2_anchors_count
     FROM anchors_l1 a
     LEFT JOIN anchor_l1_l2 al ON al.anchor_l1_id = a.id
     WHERE a.id = $1
     GROUP BY a.id`,
    [id],
  );

  if (result.rows.length === 0) return null;
  return rowToAnchorL1(result.rows[0]);
}

