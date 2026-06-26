import { pool } from "../db/client";
import { config } from "../config";
import { logger } from "../utils/logger";
import { getClient } from "./client";

type Layer = "l2" | "l1";

const anchorTable: Record<Layer, string> = {
  l2: "anchors_l2",
  l1: "anchors_l1",
};

interface TxRow {
  id: string;
  layer: Layer;
  anchor_id: string;
  merkle_root: string;
  tx_hash: string | null;
  status: string;
  created_at: Date;
}

export async function processNextTransaction(layer: Layer): Promise<void> {
  const client = getClient(layer);
  if (!client) return;

  const dbClient = await pool.connect();
  try {
    await dbClient.query("BEGIN");

    const res = await dbClient.query(
      `SELECT id, layer, anchor_id, merkle_root, tx_hash, status, created_at
       FROM blockchain_transactions
       WHERE layer = $1 AND status IN ('pending', 'submitted')
       ORDER BY created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
      [layer],
    );

    if (res.rows.length === 0) {
      await dbClient.query("ROLLBACK");
      return;
    }

    const tx: TxRow = res.rows[0];

    if (tx.status === "pending") {
      await handlePending(dbClient, tx, client);
    } else if (tx.status === "submitted") {
      await handleSubmitted(dbClient, tx, client);
    }

    await dbClient.query("COMMIT");
  } catch (err) {
    await dbClient.query("ROLLBACK");
    logger.error({ err, layer }, "Blockchain processor error");
  } finally {
    dbClient.release();
  }
}

async function handlePending(
  dbClient: import("pg").PoolClient,
  tx: TxRow,
  bc: import("./client").BlockchainClient,
): Promise<void> {
  try {
    const rootBytes = tx.merkle_root.trim();
    const txResponse = await bc.contract.anchorRoot(rootBytes);

    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'submitted', tx_hash = $1, attempts = attempts + 1
       WHERE id = $2`,
      [txResponse.hash, tx.id],
    );

    logger.info({ layer: tx.layer, txId: tx.id, txHash: txResponse.hash }, "Transaction submitted");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', attempts = attempts + 1, last_error = $1
       WHERE id = $2`,
      [message, tx.id],
    );
    logger.error({ layer: tx.layer, txId: tx.id, anchorId: tx.anchor_id, merkleRoot: tx.merkle_root, error: message }, "Transaction submission failed");
  }
}

async function handleSubmitted(
  dbClient: import("pg").PoolClient,
  tx: TxRow,
  bc: import("./client").BlockchainClient,
): Promise<void> {
  if (!tx.tx_hash) {
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', last_error = 'No tx_hash on submitted transaction'
       WHERE id = $1`,
      [tx.id],
    );
    return;
  }

  const receipt = await bc.provider.getTransactionReceipt(tx.tx_hash);

  if (receipt && receipt.status === 1) {
    const block = await bc.provider.getBlock(receipt.blockNumber);
    const blockTimestamp = block
      ? new Date(block.timestamp * 1000).toISOString()
      : null;

    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'confirmed',
           block_number = $1,
           block_timestamp = $2,
           gas_used = $3,
           confirmed_at = NOW()
       WHERE id = $4`,
      [receipt.blockNumber, blockTimestamp, Number(receipt.gasUsed), tx.id],
    );

    // Mark the anchor confirmed and record its tx_hash. Until now an on-chain
    // anchor was `pending`; confirmation is what makes it (and its entries) real.
    const table = anchorTable[tx.layer as Layer];
    await dbClient.query(
      `UPDATE ${table} SET tx_hash = $1, status = 'confirmed' WHERE id = $2`,
      [tx.tx_hash, tx.anchor_id],
    );

    // Promote the entries covered by this anchor to the next state — only now
    // that the transaction is confirmed on-chain.
    if (tx.layer === "l2") {
      await dbClient.query(
        `UPDATE entries
         SET status = 'anchored_l2'
         WHERE latest_anchor_l2_id = $1 AND status = 'pending'`,
        [tx.anchor_id],
      );
    } else {
      await dbClient.query(
        `UPDATE entries
         SET status = 'anchored_l1'
         WHERE status = 'anchored_l2'
           AND latest_anchor_l2_id IN (
             SELECT id FROM anchors_l2 WHERE l1_anchor_id = $1
           )`,
        [tx.anchor_id],
      );
    }

    logger.info({ layer: tx.layer, txId: tx.id, txHash: tx.tx_hash, blockNumber: receipt.blockNumber }, "Transaction confirmed");
  } else if (receipt && receipt.status === 0) {
    await dbClient.query(
      `UPDATE blockchain_transactions
       SET status = 'failed', last_error = 'Transaction reverted on-chain'
       WHERE id = $1`,
      [tx.id],
    );
    logger.error({ layer: tx.layer, txId: tx.id, anchorId: tx.anchor_id, txHash: tx.tx_hash }, "Transaction reverted on-chain");
  } else {
    // No receipt yet — check timeout
    const elapsed = Date.now() - tx.created_at.getTime();
    if (elapsed > config.processor.txTimeout) {
      await dbClient.query(
        `UPDATE blockchain_transactions
         SET status = 'failed', last_error = 'Transaction timed out waiting for receipt'
         WHERE id = $1`,
        [tx.id],
      );
      logger.error({ layer: tx.layer, txId: tx.id, anchorId: tx.anchor_id, txHash: tx.tx_hash, elapsedMs: elapsed }, "Transaction timed out waiting for receipt");
    }
    // Otherwise, do nothing — will retry on next tick
  }
}

// ── Timer management ────────────────────────────────────────────

const timers: Map<string, ReturnType<typeof setInterval>> = new Map();

export function startProcessor(): void {
  const interval = config.processor.interval;

  for (const layer of ["l2", "l1"] as Layer[]) {
    if (!getClient(layer)) continue;

    const timer = setInterval(async () => {
      try {
        await processNextTransaction(layer);
      } catch (err) {
        logger.error({ err, layer }, "Processor tick error");
      }
    }, interval);

    timers.set(layer, timer);
    logger.info({ layer, intervalMs: interval }, "Blockchain processor started");
  }
}

export function stopProcessor(): void {
  for (const [layer, timer] of timers) {
    clearInterval(timer);
    logger.info({ layer }, "Blockchain processor stopped");
  }
  timers.clear();
}

// ── Retry helper ────────────────────────────────────────────────

export async function retryFailedTransactions(
  layer?: Layer,
): Promise<number> {
  const condition = layer ? "AND layer = $1" : "";
  const values = layer ? [layer] : [];

  const res = await pool.query(
    `UPDATE blockchain_transactions
     SET status = 'pending', last_error = NULL
     WHERE status = 'failed' ${condition}
     RETURNING id`,
    values,
  );

  return res.rowCount || 0;
}

// ── Status helper ───────────────────────────────────────────────

export interface BlockchainStatus {
  layer: string;
  pending: number;
  submitted: number;
  confirmed: number;
  failed: number;
}

export async function getBlockchainStatus(): Promise<BlockchainStatus[]> {
  const res = await pool.query(
    `SELECT layer, status, COUNT(*)::int AS count
     FROM blockchain_transactions
     GROUP BY layer, status
     ORDER BY layer, status`,
  );

  const statusMap = new Map<string, BlockchainStatus>();
  for (const layer of ["l2", "l1"]) {
    statusMap.set(layer, { layer, pending: 0, submitted: 0, confirmed: 0, failed: 0 });
  }

  for (const row of res.rows) {
    const entry = statusMap.get(row.layer);
    if (entry) {
      entry[row.status as keyof Omit<BlockchainStatus, "layer">] = row.count;
    }
  }

  return Array.from(statusMap.values());
}
