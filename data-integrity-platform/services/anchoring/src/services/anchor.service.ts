import { pool } from "../db/client";
import { config, type BlockchainConfig } from "../config";
import { logger } from "../utils/logger";
import { getHashAlgorithm } from "../shared/hash";
import { MerkleTree } from "../merkle/tree";
import { timestampAnchor, type TimestampToken } from "./timestamp.service";

/**
 * On-chain anchoring is active for a layer only when an RPC, a signing key and a
 * contract address are all configured (mirrors blockchain/client isLayerConfigured).
 * When active, entries progress to `anchored_l2`/`anchored_l1` only once the
 * blockchain transaction is confirmed on-chain (handled by the processor).
 * When inactive (e.g. local/dev), there is nothing to confirm, so anchors are
 * marked confirmed and entries progress immediately.
 */
function isOnChainEnabled(bc: BlockchainConfig): boolean {
  return !!(bc.rpc_url && bc.private_key && bc.contract_address);
}

export interface AnchorL2Result {
  anchored: boolean;
  anchor?: {
    id: string;
    chain: string;
    merkle_root: string;
    tree_size: number;
    entries_count: number;
    anchored_at: string;
    status: string;
  };
  rfc3161_timestamp?: TimestampToken | null;
  message?: string;
}

export interface AnchorL1Result {
  anchored: boolean;
  anchor?: {
    id: string;
    chain: string;
    merkle_root: string;
    tree_size: number;
    l2_anchors_count: number;
    entries_count: number;
    anchored_at: string;
    status: string;
  };
  rfc3161_timestamp?: TimestampToken | null;
  message?: string;
}

/**
 * Ancrage L2 (horaire) : prend les entries pending, construit un arbre de Merkle,
 * crée l'ancrage L2 et génère le fichier de preuve.
 */
export async function performAnchorL2(): Promise<AnchorL2Result> {
  const onChain = isOnChainEnabled(config.l2.blockchain);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Fetch entries awaiting an L2 anchor with row lock. Entries already
    //    assigned to an anchor (latest_anchor_l2_id set) but still `pending` are
    //    awaiting on-chain confirmation — they must not be re-anchored.
    const entriesRes = await client.query(
      `SELECT id, data_hash, sequence_number
       FROM entries
       WHERE status = 'pending' AND latest_anchor_l2_id IS NULL
       ORDER BY sequence_number ASC
       FOR UPDATE SKIP LOCKED`,
    );

    if (entriesRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { anchored: false, message: "No pending entries to anchor" };
    }

    const entries = entriesRes.rows as Array<{
      id: string;
      data_hash: string;
      sequence_number: number;
    }>;

    // 2. Build Merkle tree
    const leaves = entries.map((e) => e.data_hash.trim());
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    const paddedSize = result.leaves.length;
    const treeConfig = {
      ...result.config,
      treeSize: result.treeSize,
      paddedSize,
    };

    // 3. Insert L2 anchor. Off-chain: immediately `confirmed`. On-chain: stays
    //    `pending` until the blockchain transaction is confirmed.
    const anchorStatus = onChain ? "pending" : "confirmed";
    const anchorRes = await client.query(
      `INSERT INTO anchors_l2 (chain, merkle_root, tree_size, tree_config, status, hash_algorithm)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [config.l2.blockchain.chain, result.root, result.treeSize, JSON.stringify(treeConfig), anchorStatus, getHashAlgorithm()],
    );

    const anchor = anchorRes.rows[0];
    const anchorId: string = anchor.id;

    // 4. Insert anchor_l2_entries
    for (let i = 0; i < entries.length; i++) {
      const proof = result.proofs.get(i)!;
      await client.query(
        `INSERT INTO anchor_l2_entries (anchor_id, entry_id, leaf_index, merkle_path)
         VALUES ($1, $2, $3, $4)`,
        [anchorId, entries[i].id, i, JSON.stringify(proof.siblings)],
      );
    }

    // 5. Update entries. Always record the anchor link; only promote to
    //    `anchored_l2` now when off-chain (on-chain promotion happens on
    //    transaction confirmation, in the blockchain processor).
    const entryIds = entries.map((e) => e.id);
    await client.query(
      `UPDATE entries
       SET ${onChain ? "" : "status = 'anchored_l2',"}
           first_anchor_l2_id = COALESCE(first_anchor_l2_id, $1),
           latest_anchor_l2_id = $1
       WHERE id = ANY($2)`,
      [anchorId, entryIds],
    );

    // 6. Queue blockchain transaction
    const l2bc = config.l2.blockchain;
    if (onChain) {
      await client.query(
        `INSERT INTO blockchain_transactions (layer, anchor_id, merkle_root, chain, chain_id, contract_address)
         VALUES ('l2', $1, $2, $3, $4, $5)`,
        [anchorId, result.root, l2bc.chain, l2bc.chain_id, l2bc.contract_address],
      );
    }

    await client.query("COMMIT");

    // RFC 3161 timestamp (after commit — non-blocking enrichment)
    let tsToken: TimestampToken | null = null;
    try {
      tsToken = await timestampAnchor("l2", anchorId, anchor.merkle_root);
      if (tsToken) {
        logger.info({ tsaUrl: tsToken.tsa_url, tsaTimestamp: tsToken.tsa_timestamp }, "L2 RFC 3161 timestamp obtained");
      }
    } catch (err) {
      logger.warn({ error: (err as Error).message }, "L2 RFC 3161 timestamping failed (non-blocking)");
    }

    return {
      anchored: true,
      anchor: {
        id: anchorId,
        chain: anchor.chain,
        merkle_root: anchor.merkle_root,
        tree_size: anchor.tree_size,
        entries_count: entries.length,
        anchored_at: anchor.anchored_at.toISOString(),
        status: anchor.status,
      },
      rfc3161_timestamp: tsToken,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Ancrage L1 (journalier) : prend les ancrages L2 non encore ancrés en L1,
 * construit un arbre de Merkle dont les feuilles sont les merkle_root L2,
 * crée l'ancrage L1 et met à jour les entries en anchored_l1.
 */
export async function performAnchorL1(): Promise<AnchorL1Result> {
  const onChain = isOnChainEnabled(config.l1.blockchain);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Fetch L2 anchors not yet included in any L1 anchor. Only `confirmed` L2
    //    anchors are eligible — when on-chain anchoring is active this means the
    //    L2 transaction has been confirmed on-chain.
    const l2Res = await client.query(
      `SELECT id, merkle_root
       FROM anchors_l2
       WHERE status = 'confirmed' AND l1_anchor_id IS NULL
       ORDER BY anchored_at ASC
       FOR UPDATE SKIP LOCKED`,
    );

    if (l2Res.rows.length === 0) {
      await client.query("ROLLBACK");
      return { anchored: false, message: "No L2 anchors to anchor in L1" };
    }

    const l2Anchors = l2Res.rows as Array<{
      id: string;
      merkle_root: string;
    }>;

    // 2. Build Merkle tree from L2 merkle_roots
    const leaves = l2Anchors.map((a) => a.merkle_root.trim());
    const tree = new MerkleTree(leaves);
    const result = tree.getResult();

    const paddedSize = result.leaves.length;
    const treeConfig = {
      ...result.config,
      treeSize: result.treeSize,
      paddedSize,
    };

    // 3. Insert L1 anchor. Off-chain: immediately `confirmed`. On-chain: stays
    //    `pending` until the blockchain transaction is confirmed.
    const anchorStatus = onChain ? "pending" : "confirmed";
    const anchorRes = await client.query(
      `INSERT INTO anchors_l1 (chain, merkle_root, tree_size, tree_config, status, hash_algorithm)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [config.l1.blockchain.chain, result.root, result.treeSize, JSON.stringify(treeConfig), anchorStatus, getHashAlgorithm()],
    );

    const anchor = anchorRes.rows[0];
    const anchorL1Id: string = anchor.id;

    // 4. Insert anchor_l1_l2 entries
    for (let i = 0; i < l2Anchors.length; i++) {
      const proof = result.proofs.get(i)!;
      await client.query(
        `INSERT INTO anchor_l1_l2 (anchor_l1_id, anchor_l2_id, leaf_index, merkle_path)
         VALUES ($1, $2, $3, $4)`,
        [anchorL1Id, l2Anchors[i].id, i, JSON.stringify(proof.siblings)],
      );
    }

    // 5. Update L2 anchors to reference L1
    const l2Ids = l2Anchors.map((a) => a.id);
    await client.query(
      `UPDATE anchors_l2 SET l1_anchor_id = $1 WHERE id = ANY($2)`,
      [anchorL1Id, l2Ids],
    );

    // 6. Promote entries belonging to these L2 anchors to anchored_l1 — but only
    //    off-chain. On-chain, promotion waits for the L1 transaction confirmation
    //    (blockchain processor); here we just count the entries that will follow.
    let entriesCount: number;
    if (onChain) {
      const cntRes = await client.query(
        `SELECT COUNT(*)::int AS count
         FROM entries
         WHERE latest_anchor_l2_id = ANY($1) AND status = 'anchored_l2'`,
        [l2Ids],
      );
      entriesCount = cntRes.rows[0]?.count ?? 0;
    } else {
      const entriesCountRes = await client.query(
        `UPDATE entries
         SET status = 'anchored_l1'
         WHERE latest_anchor_l2_id = ANY($1) AND status = 'anchored_l2'`,
        [l2Ids],
      );
      entriesCount = entriesCountRes.rowCount || 0;
    }

    // 7. Queue blockchain transaction
    const l1bc = config.l1.blockchain;
    if (onChain) {
      await client.query(
        `INSERT INTO blockchain_transactions (layer, anchor_id, merkle_root, chain, chain_id, contract_address)
         VALUES ('l1', $1, $2, $3, $4, $5)`,
        [anchorL1Id, result.root, l1bc.chain, l1bc.chain_id, l1bc.contract_address],
      );
    }

    await client.query("COMMIT");

    // RFC 3161 timestamp (after commit — non-blocking enrichment)
    let tsToken: TimestampToken | null = null;
    try {
      tsToken = await timestampAnchor("l1", anchorL1Id, anchor.merkle_root);
      if (tsToken) {
        logger.info({ tsaUrl: tsToken.tsa_url, tsaTimestamp: tsToken.tsa_timestamp }, "L1 RFC 3161 timestamp obtained");
      }
    } catch (err) {
      logger.warn({ error: (err as Error).message }, "L1 RFC 3161 timestamping failed (non-blocking)");
    }

    return {
      anchored: true,
      anchor: {
        id: anchorL1Id,
        chain: anchor.chain,
        merkle_root: anchor.merkle_root,
        tree_size: anchor.tree_size,
        l2_anchors_count: l2Anchors.length,
        entries_count: entriesCount,
        anchored_at: anchor.anchored_at.toISOString(),
        status: anchor.status,
      },
      rfc3161_timestamp: tsToken,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
