import { promises as fs } from "fs";
import path from "path";
import { pool } from "../db/client";
import { config } from "../config";
import { logger } from "../utils/logger";
import { hashBytes, getAlgorithmDescriptor } from "../shared/hash";
import { getTimestampsForAnchors } from "./timestamp.service";
import { getSigningService } from "./signing.service";
import { buildProofPdf } from "./proof-pdf.service";

// ── Types ──────────────────────────────────────────────────────

interface ProofJobFilters {
  client_id: string;
  entry_ids?: string[];
  from?: string;
  to?: string;
  tags?: string[];
  tags_mode?: "and" | "or";
}

interface ProofJobRow {
  id: string;
  client_id: string;
  filters: ProofJobFilters;
  created_at: Date;
}

// ── Worker state ───────────────────────────────────────────────

let workerInterval: ReturnType<typeof setInterval> | null = null;
let isProcessing = false;

// ── Worker control ─────────────────────────────────────────────

export function startProofJobWorker(): void {
  if (workerInterval) return;
  logger.info("Proof job worker started (polling every 10s)");
  workerInterval = setInterval(() => {
    if (!isProcessing) {
      isProcessing = true;
      processNextJob()
        .catch((err) => logger.error({ err }, "Proof job worker error"))
        .finally(() => {
          isProcessing = false;
        });
    }
  }, 10_000);
}

export function stopProofJobWorker(): void {
  if (workerInterval) {
    clearInterval(workerInterval);
    workerInterval = null;
    logger.info("Proof job worker stopped");
  }
}

// ── Core processing ────────────────────────────────────────────

async function processNextJob(): Promise<void> {
  // Step 1: Claim a pending job atomically
  const client = await pool.connect();
  let job: ProofJobRow | null = null;

  try {
    await client.query("BEGIN");

    const res = await client.query<ProofJobRow>(
      `SELECT id, client_id, filters, created_at
       FROM proof_jobs
       WHERE status = 'pending'
       ORDER BY created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
    );

    if (res.rows.length === 0) {
      await client.query("ROLLBACK");
      return;
    }

    job = res.rows[0];

    await client.query(
      `UPDATE proof_jobs SET status = 'generating', started_at = NOW() WHERE id = $1`,
      [job.id],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  if (!job) return;

  // Step 2: Generate the proof file
  try {
    const result = await generateClientProof(job.id, job.client_id, job.filters);

    // No matching entries → this is not an error and shouldn't surface as a
    // failed attempt or count against the monthly proof quota. Refund the quota
    // (incremented at job creation) and drop the job entirely.
    if (result === null) {
      const yearMonth = job.created_at.toISOString().slice(0, 7); // 'YYYY-MM'
      await pool.query(
        `UPDATE api_key_usage
         SET proof_count = GREATEST(proof_count - 1, 0)
         WHERE client_id = $1 AND year_month = $2`,
        [job.client_id, yearMonth],
      );
      await pool.query(`DELETE FROM proof_jobs WHERE id = $1`, [job.id]);
      logger.info(
        { jobId: job.id, clientId: job.client_id },
        "Proof job had no matching entries — discarded, quota refunded",
      );
      return;
    }

    await pool.query(
      `UPDATE proof_jobs
       SET status = 'ready',
           file_path = $1,
           file_hash = $2,
           file_size_bytes = $3,
           entries_count = $4,
           completed_at = NOW()
       WHERE id = $5`,
      [result.filePath, result.fileHash, result.fileSize, result.entriesCount, job.id],
    );

    logger.info({ jobId: job.id, entriesCount: result.entriesCount, filePath: result.filePath }, "Proof job completed");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ jobId: job.id, clientId: job.client_id, error: message }, "Proof job failed");

    await pool.query(
      `UPDATE proof_jobs
       SET status = 'failed', error = $1, completed_at = NOW()
       WHERE id = $2`,
      [message, job.id],
    );
  }
}

// ── Entry query ────────────────────────────────────────────────

async function queryEntries(filters: ProofJobFilters) {
  const params: unknown[] = [filters.client_id];
  const conditions: string[] = [
    "e.client_id = $1",
    "e.status IN ('anchored_l2', 'anchored_l1')",
  ];

  if (filters.entry_ids && filters.entry_ids.length > 0) {
    params.push(filters.entry_ids);
    conditions.push(`e.id = ANY($${params.length})`);
  } else {
    if (filters.from) {
      params.push(filters.from);
      conditions.push(`e.created_at >= $${params.length}`);
    }
    if (filters.to) {
      params.push(filters.to);
      conditions.push(`e.created_at <= $${params.length}`);
    }
    if (filters.tags && filters.tags.length > 0) {
      params.push(filters.tags);
      if (filters.tags_mode === "or") {
        conditions.push(`e.tags && $${params.length}`);
      } else {
        conditions.push(`e.tags @> $${params.length}`);
      }
    }
  }

  const res = await pool.query(
    `SELECT e.id, e.client_id, e.payload, e.data_hash, e.tags,
            e.created_at, e.sequence_number, e.client_sequence_number,
            e.latest_anchor_l2_id,
            al2.l1_anchor_id,
            ae.merkle_path AS l2_merkle_path
     FROM entries e
     JOIN anchor_l2_entries ae ON ae.entry_id = e.id AND ae.anchor_id = e.latest_anchor_l2_id
     JOIN anchors_l2 al2 ON al2.id = e.latest_anchor_l2_id
     WHERE ${conditions.join(" AND ")}
     ORDER BY e.sequence_number ASC`,
    params,
  );
  return res.rows;
}

// ── Main proof generation ──────────────────────────────────────

async function generateClientProof(
  jobId: string,
  clientId: string,
  filters: ProofJobFilters,
): Promise<{ filePath: string; fileHash: string; fileSize: number; entriesCount: number } | null> {
  // 1. Query entries
  const entries = await queryEntries(filters);

  // No matching entries: signal "empty" (null) to the caller rather than erroring.
  if (entries.length === 0) {
    return null;
  }

  // 2. Collect unique L2 anchor IDs
  const l2AnchorIds = [...new Set(entries.map((e: { latest_anchor_l2_id: string }) => e.latest_anchor_l2_id))];

  // 3. Fetch L2 anchors with blockchain info
  const l2AnchorMap = new Map<string, Record<string, unknown>>();
  const l2Res = await pool.query(
    `SELECT al2.id, al2.merkle_root, al2.tree_size, al2.tree_config,
            al2.chain, al2.tx_hash, al2.anchored_at, al2.l1_anchor_id,
            bt.chain_id, bt.contract_address, bt.block_number
     FROM anchors_l2 al2
     LEFT JOIN blockchain_transactions bt ON bt.anchor_id = al2.id AND bt.layer = 'l2' AND bt.status = 'confirmed'
     WHERE al2.id = ANY($1)`,
    [l2AnchorIds],
  );
  for (const row of l2Res.rows) {
    l2AnchorMap.set(row.id as string, row);
  }

  // 4. Collect unique L1 anchor IDs
  const l1AnchorIdSet = new Set<string>();
  for (const l2 of l2AnchorMap.values()) {
    if (l2.l1_anchor_id) l1AnchorIdSet.add(l2.l1_anchor_id as string);
  }
  const l1AnchorIds = [...l1AnchorIdSet];

  // 5. Fetch L1 anchors
  const l1AnchorMap = new Map<string, Record<string, unknown>>();
  if (l1AnchorIds.length > 0) {
    const l1Res = await pool.query(
      `SELECT al1.id, al1.merkle_root, al1.tree_size, al1.tree_config,
              al1.chain, al1.tx_hash, al1.anchored_at,
              bt.chain_id, bt.contract_address, bt.block_number
       FROM anchors_l1 al1
       LEFT JOIN blockchain_transactions bt ON bt.anchor_id = al1.id AND bt.layer = 'l1' AND bt.status = 'confirmed'
       WHERE al1.id = ANY($1)`,
      [l1AnchorIds],
    );
    for (const row of l1Res.rows) {
      l1AnchorMap.set(row.id as string, row);
    }
  }

  // 6. Fetch L1-L2 links (merkle proofs of L2 roots in L1 tree)
  const l1l2Map = new Map<string, { anchor_l1_id: string; merkle_path: Array<{ hash: string; position: string }> }>();
  if (l1AnchorIds.length > 0) {
    const l1l2Res = await pool.query(
      `SELECT anchor_l1_id, anchor_l2_id, merkle_path
       FROM anchor_l1_l2
       WHERE anchor_l2_id = ANY($1)`,
      [l2AnchorIds],
    );
    for (const row of l1l2Res.rows) {
      l1l2Map.set(row.anchor_l2_id as string, row);
    }
  }

  // 7. Fetch RFC 3161 timestamps — single bulk query instead of N+1
  const tsMap = await getTimestampsForAnchors(l2AnchorIds, l1AnchorIds);

  // 8. Build client_proof JSON

  // Entries section
  const entriesOutput = entries.map((e: Record<string, unknown>) => {
    const l2Anchor = l2AnchorMap.get(e.latest_anchor_l2_id as string);
    const l1AnchorId = (l2Anchor?.l1_anchor_id as string) ?? null;
    const l1l2Link = l1l2Map.get(e.latest_anchor_l2_id as string);

    return {
      entry_id: e.id,
      client_id: e.client_id,
      payload: e.payload,
      data_hash: e.data_hash,
      tags: (e.tags as string[]) ?? [],
      created_at: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
      // Per-client number (the user-facing one); the global counter is never
      // exposed in the proof to avoid leaking other clients' write volume.
      sequence_number: Number(e.client_sequence_number),
      l2_anchor_id: e.latest_anchor_l2_id,
      l2_merkle_proof: { siblings: e.l2_merkle_path ?? [] },
      l1_anchor_id: l1AnchorId,
      l1_merkle_proof: l1l2Link ? { siblings: l1l2Link.merkle_path } : null,
    };
  });

  // L2 anchors section
  const l2AnchorsOutput = l2AnchorIds.map((id) => {
    const a = l2AnchorMap.get(id)!;
    const tc = (a.tree_config as Record<string, unknown>) || {};
    const ts = tsMap.get(`l2:${id}`);
    return {
      id: a.id,
      merkle_root: a.merkle_root,
      tree_size: a.tree_size,
      tree_config: {
        hash_function: (tc.hashFunction as string) ?? "keccak-256",
        leaf_encoding: "raw-hash",
        padding_strategy: "duplicate-last",
        sort_leaves: false,
        padded_size: (tc.paddedSize as number) ?? a.tree_size,
      },
      chain: a.chain,
      chain_id: a.chain_id ?? config.l2.blockchain.chain_id,
      contract_address: a.contract_address ?? config.l2.blockchain.contract_address,
      tx_hash: a.tx_hash ?? null,
      block_number: a.block_number ?? null,
      block_timestamp: a.anchored_at instanceof Date ? (a.anchored_at as Date).toISOString() : a.anchored_at,
      rfc3161_timestamp: ts
        ? { tsa_url: ts.tsa_url, hash_algorithm: ts.hash_algorithm, hashed_message: ts.hashed_message, token_base64: ts.token_base64, tsa_timestamp: ts.tsa_timestamp }
        : null,
    };
  });

  // L1 anchors section — spec format: l2_merkle_proofs is a map { l2_id: { siblings: [...] } }
  const l1AnchorsOutput = l1AnchorIds.map((id) => {
    const a = l1AnchorMap.get(id)!;
    const tc = (a.tree_config as Record<string, unknown>) || {};
    const ts = tsMap.get(`l1:${id}`);

    const linkedL2Ids = l2AnchorIds.filter((l2Id) => {
      const l2 = l2AnchorMap.get(l2Id);
      return l2 && l2.l1_anchor_id === id;
    });

    const l2MerkleProofs: Record<string, { siblings: Array<{ hash: string; position: string }> }> = {};
    for (const l2Id of linkedL2Ids) {
      const link = l1l2Map.get(l2Id);
      if (link) {
        l2MerkleProofs[l2Id] = { siblings: link.merkle_path };
      }
    }

    return {
      id: a.id,
      merkle_root: a.merkle_root,
      tree_size: a.tree_size,
      tree_config: {
        hash_function: (tc.hashFunction as string) ?? "keccak-256",
        leaf_encoding: "raw-hash",
        padding_strategy: "duplicate-last",
        sort_leaves: false,
        padded_size: (tc.paddedSize as number) ?? a.tree_size,
      },
      l2_anchor_ids: linkedL2Ids,
      l2_merkle_proofs: l2MerkleProofs,
      chain: a.chain,
      chain_id: a.chain_id ?? config.l1.blockchain.chain_id,
      contract_address: a.contract_address ?? config.l1.blockchain.contract_address,
      tx_hash: a.tx_hash ?? null,
      block_number: a.block_number ?? null,
      block_timestamp: a.anchored_at instanceof Date ? (a.anchored_at as Date).toISOString() : a.anchored_at,
      rfc3161_timestamp: ts
        ? { tsa_url: ts.tsa_url, hash_algorithm: ts.hash_algorithm, hashed_message: ts.hashed_message, token_base64: ts.token_base64, tsa_timestamp: ts.tsa_timestamp }
        : null,
    };
  });

  // Filters block (for output)
  const filtersBlock: Record<string, unknown> = {};
  if (filters.from) filtersBlock.from = filters.from;
  if (filters.to) filtersBlock.to = filters.to;
  if (filters.tags) filtersBlock.tags = filters.tags;
  if (filters.tags_mode) filtersBlock.tags_mode = filters.tags_mode;
  if (filters.entry_ids) filtersBlock.entry_ids = filters.entry_ids;

  const clientProof = {
    version: "1.0",
    type: "client_proof",
    generated_at: new Date().toISOString(),
    hash_algorithm: getAlgorithmDescriptor(),
    client_id: clientId,
    filters: filtersBlock,
    entries: entriesOutput,
    anchors: {
      l2: l2AnchorsOutput,
      l1: l1AnchorsOutput,
    },
    verification_instructions: {
      steps: [
        "1. For each entry: recompute hash(entry_id + deterministicStringify(payload)) and compare to data_hash",
        "2. For each entry: walk up l2_merkle_proof.siblings starting from data_hash to rebuild the merkle_root of the corresponding L2 anchor (l2_anchor_id)",
        "3. For each L2 anchor referenced by entries: verify that its merkle_root walks up via l1_merkle_proofs to the merkle_root of the corresponding L1 anchor",
        "4. Optional: for each anchor, call getAnchor(merkle_root) on the smart contract (contract_address) on the chain (chain_id) to verify on-chain existence",
      ],
    },
  };

  // 9. Sign the proof (Ed25519 / ECDSA P-256). The signature is appended last so
  // verifiers reproduce the signed payload by stripping `signature` and
  // re-serialising the remaining fields. Skipped when signing is disabled.
  const signingService = getSigningService();
  const signedProof = signingService
    ? { ...clientProof, signature: signingService.sign(clientProof) }
    : clientProof;

  // 10. Write file — validate clientId to prevent path traversal
  if (!/^[a-zA-Z0-9_\-.]{1,100}$/.test(clientId)) {
    throw new Error(`Invalid client_id for file system use: "${clientId}"`);
  }
  const outDir = path.join(config.proofDir, "client", clientId);
  await fs.mkdir(outDir, { recursive: true });

  // The JSON proof is embedded inside a human-readable PDF, which becomes the
  // user-facing artifact. Verification re-extracts this exact JSON from the PDF.
  const content = JSON.stringify(signedProof, null, 2);
  const pdfBytes = await buildProofPdf(signedProof, content);

  const filePath = path.join(outDir, `${jobId}.pdf`);
  await fs.writeFile(filePath, pdfBytes);

  // 11. Compute hash and size over the delivered PDF bytes
  const fileHash = hashBytes(pdfBytes);
  const fileSize = pdfBytes.byteLength;

  return { filePath, fileHash, fileSize, entriesCount: entries.length };
}
