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

// ── Proof files ────────────────────────────────────────────────

export async function getProofFilePath(
  anchorType: "l2" | "l1",
  anchorId: string,
): Promise<{ id: string; file_path: string; file_hash: string } | null> {
  const result = await pool.query(
    `SELECT id, file_path, file_hash
     FROM proof_files
     WHERE anchor_type = $1 AND anchor_id = $2
     ORDER BY generated_at DESC
     LIMIT 1`,
    [anchorType, anchorId],
  );

  if (result.rows.length === 0) return null;
  return result.rows[0];
}

// ── Blockchain transaction data ───────────────────────────────

export interface BlockchainTxData {
  chain_id: number | null;
  tx_hash: string | null;
  block_number: number | null;
  block_timestamp: string | null;
  contract_address: string | null;
}

export async function getBlockchainTxData(
  layer: "l2" | "l1",
  anchorId: string,
): Promise<BlockchainTxData | null> {
  const result = await pool.query(
    `SELECT chain_id, tx_hash, block_number, block_timestamp, contract_address
     FROM blockchain_transactions
     WHERE layer = $1 AND anchor_id = $2 AND status = 'confirmed'
     ORDER BY confirmed_at DESC
     LIMIT 1`,
    [layer, anchorId],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    chain_id: row.chain_id,
    tx_hash: row.tx_hash,
    block_number: row.block_number ? Number(row.block_number) : null,
    block_timestamp: row.block_timestamp instanceof Date
      ? row.block_timestamp.toISOString()
      : row.block_timestamp,
    contract_address: row.contract_address,
  };
}

// ── Entry proof data (L2) ──────────────────────────────────────

export async function getEntryL2ProofData(
  entryId: string,
  anchorId?: string,
): Promise<{
  entry: Record<string, unknown>;
  anchor: Record<string, unknown>;
  leaf_index: number;
  merkle_path: Array<{ hash: string; position: string }>;
} | null> {
  const anchorCondition = anchorId
    ? "AND ae.anchor_id = $2"
    : "AND ae.anchor_id = e.latest_anchor_l2_id";
  const values: unknown[] = [entryId];
  if (anchorId) values.push(anchorId);

  const result = await pool.query(
    `SELECT e.id, e.client_id, e.payload, e.data_hash, e.tags, e.created_at, e.sequence_number,
            a.id AS anchor_id, a.chain, a.tx_hash, a.merkle_root, a.tree_size, a.tree_config, a.anchored_at,
            ae.leaf_index, ae.merkle_path
     FROM entries e
     JOIN anchor_l2_entries ae ON ae.entry_id = e.id ${anchorCondition}
     JOIN anchors_l2 a ON a.id = ae.anchor_id
     WHERE e.id = $1
     LIMIT 1`,
    values,
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  const resolvedAnchorId = row.anchor_id as string;

  // Fetch blockchain data if available
  const bcData = await getBlockchainTxData("l2", resolvedAnchorId);

  return {
    entry: {
      id: row.id,
      client_id: row.client_id,
      payload: row.payload,
      data_hash: row.data_hash,
      tags: row.tags || [],
      created_at:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : row.created_at,
      sequence_number: Number(row.sequence_number),
    },
    anchor: {
      id: resolvedAnchorId,
      chain: row.chain,
      chain_id: bcData?.chain_id ?? null,
      tx_hash: row.tx_hash,
      merkle_root: row.merkle_root,
      tree_size: Number(row.tree_size),
      tree_config: row.tree_config,
      anchored_at:
        row.anchored_at instanceof Date
          ? row.anchored_at.toISOString()
          : row.anchored_at,
      block_number: bcData?.block_number ?? null,
      block_timestamp: bcData?.block_timestamp ?? null,
      contract_address: bcData?.contract_address ?? null,
    },
    leaf_index: row.leaf_index,
    merkle_path: row.merkle_path,
  };
}

// ── Entry proof data (L1) — via L2 anchor ──────────────────────

export async function getEntryL1ProofData(
  entryId: string,
): Promise<{
  anchor_l1: Record<string, unknown>;
  anchor_l2_id: string;
  l2_merkle_root: string;
  leaf_index: number;
  merkle_path: Array<{ hash: string; position: string }>;
} | null> {
  const result = await pool.query(
    `SELECT a1.id AS l1_id, a1.chain AS l1_chain, a1.tx_hash AS l1_tx_hash,
            a1.merkle_root AS l1_merkle_root, a1.tree_size AS l1_tree_size,
            a1.tree_config AS l1_tree_config, a1.anchored_at AS l1_anchored_at,
            al.leaf_index, al.merkle_path,
            a2.id AS l2_id, a2.merkle_root AS l2_merkle_root
     FROM entries e
     JOIN anchors_l2 a2 ON a2.id = e.latest_anchor_l2_id
     JOIN anchor_l1_l2 al ON al.anchor_l2_id = a2.id
     JOIN anchors_l1 a1 ON a1.id = al.anchor_l1_id
     WHERE e.id = $1
     LIMIT 1`,
    [entryId],
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  const l1Id = row.l1_id as string;

  // Fetch blockchain data if available
  const bcData = await getBlockchainTxData("l1", l1Id);

  return {
    anchor_l1: {
      id: l1Id,
      chain: row.l1_chain,
      chain_id: bcData?.chain_id ?? null,
      tx_hash: row.l1_tx_hash,
      merkle_root: row.l1_merkle_root,
      tree_size: Number(row.l1_tree_size),
      tree_config: row.l1_tree_config,
      anchored_at:
        row.l1_anchored_at instanceof Date
          ? row.l1_anchored_at.toISOString()
          : row.l1_anchored_at,
      block_number: bcData?.block_number ?? null,
      block_timestamp: bcData?.block_timestamp ?? null,
      contract_address: bcData?.contract_address ?? null,
    },
    anchor_l2_id: row.l2_id,
    l2_merkle_root: (row.l2_merkle_root as string).trim(),
    leaf_index: row.leaf_index,
    merkle_path: row.merkle_path,
  };
}
