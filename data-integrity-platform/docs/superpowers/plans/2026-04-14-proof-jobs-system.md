# Proof Jobs System — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the per-anchor proof file system with an async job-based `client_proof` generation, download, and verification system.

**Architecture:** The API service exposes 4 new routes under `/api/v1/proofs` (generate, list jobs, job status, download). It creates `proof_jobs` rows in PostgreSQL. The anchoring service polls `proof_jobs` for pending jobs, builds the `client_proof` JSON file (entries + L2/L1 merkle proofs + blockchain refs), writes it to the `proof-data` volume, and marks the job as `ready`. The verify endpoint is refactored to accept only `client_proof` format via JSON body or multipart file upload.

**Tech Stack:** Node.js/Express, PostgreSQL (pg), Zod validation, multer (new dep for multipart), ethers (keccak256), node-cron

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `services/db/init/06-proof-jobs.sql` | **Create** | `proof_jobs` table + indexes |
| `services/api/src/routes/proofs.ts` | **Create** | Routes: POST generate, GET jobs, GET jobs/:id, GET jobs/:id/download |
| `services/api/src/routes/verify.ts` | **Rewrite** | Accept only `client_proof` type, add multipart support via multer |
| `services/api/src/index.ts` | **Modify** | Mount `/api/v1/proofs` route, add multer middleware for verify |
| `services/api/src/openapi.ts` | **Modify** | Remove old proof routes, add new proof jobs + client_proof routes |
| `services/api/src/routes/entries.ts` | **Modify** | Remove `GET /:id/proof` and `GET /proofs/by-client/:client_id` |
| `services/api/src/routes/anchors.ts` | **Modify** | Remove `GET /l2/:id/proof` and `GET /l1/:id/proof` |
| `services/anchoring/src/services/proof-job.service.ts` | **Create** | Worker: poll proof_jobs, build client_proof JSON, write file |
| `services/anchoring/src/services/proof.service.ts` | **Modify** | Remove auto-generation calls to `proof_files` table (keep helpers) |
| `services/anchoring/src/services/anchor.service.ts` | **Modify** | Remove `generateL2ProofFile`/`generateL1ProofFile` calls |
| `services/anchoring/src/index.ts` | **Modify** | Start proof job worker polling loop |
| `services/api/package.json` | **Modify** | Add `multer` + `@types/multer` dependencies |

---

### Task 1: Database — Create `proof_jobs` table

**Files:**
- Create: `services/db/init/06-proof-jobs.sql`

- [ ] **Step 1: Write the SQL migration file**

```sql
-- 06-proof-jobs.sql
-- Async proof generation job queue

CREATE TABLE proof_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    filters JSONB NOT NULL,
    file_path TEXT,
    file_hash CHAR(66),
    file_size_bytes BIGINT,
    entries_count INT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_proof_jobs_client_id ON proof_jobs(client_id, created_at DESC);
CREATE INDEX idx_proof_jobs_status ON proof_jobs(status) WHERE status = 'pending';
```

- [ ] **Step 2: Verify the SQL is valid**

Run: `docker compose exec db psql -U integrity -d integrity -f /docker-entrypoint-initdb.d/06-proof-jobs.sql 2>&1 || echo "Run manually if init scripts don't auto-reload"`

If the container is already running, execute directly:

```bash
docker compose exec db psql -U integrity -d integrity -c "
CREATE TABLE IF NOT EXISTS proof_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'generating', 'ready', 'failed')),
    filters JSONB NOT NULL,
    file_path TEXT,
    file_hash CHAR(66),
    file_size_bytes BIGINT,
    entries_count INT,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_proof_jobs_client_id ON proof_jobs(client_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proof_jobs_status ON proof_jobs(status) WHERE status = 'pending';
"
```

Expected: `CREATE TABLE`, `CREATE INDEX` x2

- [ ] **Step 3: Commit**

```bash
git add services/db/init/06-proof-jobs.sql
git commit -m "feat(db): add proof_jobs table for async proof generation"
```

---

### Task 2: API — Create proof routes (generate + list + status + download)

**Files:**
- Create: `services/api/src/routes/proofs.ts`
- Modify: `services/api/src/index.ts` (lines 6, 42-44)

- [ ] **Step 1: Create `services/api/src/routes/proofs.ts` with Zod schemas and all 4 routes**

```typescript
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import fs from "fs/promises";
import path from "path";
import { pool } from "../db/client";
import { hashUtf8 } from "../shared/hash";
import { AppError } from "../middleware/error";

const router = Router();

const PROOF_BASE_DIR = path.resolve(process.env.PROOF_DIR || "/data/proofs");

// ── Zod schemas ─────────────────────────────────────────────

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const generateSchema = z.object({
  client_id: z.string().min(1).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  tags: z.array(z.string().min(1)).optional(),
  tags_mode: z.enum(["and", "or"]).default("and"),
  entry_ids: z.array(z.string().regex(uuidRegex, "Invalid UUID")).optional(),
}).refine(
  (data) => data.from || data.to || data.tags || data.entry_ids,
  { message: "At least one filter must be provided (from, to, tags, or entry_ids)" },
).refine(
  (data) => {
    if (data.from && data.to) {
      return new Date(data.from) <= new Date(data.to);
    }
    return true;
  },
  { message: "from must be <= to" },
);

const listJobsSchema = z.object({
  client_id: z.string().optional(),
  status: z.enum(["pending", "generating", "ready", "failed"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

// ── POST /api/v1/proofs/generate ────────────────────────────

router.post(
  "/generate",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = generateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          `Invalid request: ${parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
        );
      }

      const data = parsed.data;

      // Determine client_id: non-admin clients always use their own
      let clientId: string;
      if (req.isAdmin) {
        if (!data.client_id) {
          throw new AppError(400, "client_id is required for admin requests");
        }
        clientId = data.client_id;
      } else {
        clientId = req.clientId!;
      }

      // Build filters object (entry_ids takes priority)
      const filters: Record<string, unknown> = { client_id: clientId };
      if (data.entry_ids) {
        filters.entry_ids = data.entry_ids;
      } else {
        if (data.from) filters.from = data.from;
        if (data.to) filters.to = data.to;
        if (data.tags) {
          filters.tags = data.tags;
          filters.tags_mode = data.tags_mode;
        }
      }

      const result = await pool.query(
        `INSERT INTO proof_jobs (client_id, filters)
         VALUES ($1, $2)
         RETURNING id, status, created_at, filters`,
        [clientId, JSON.stringify(filters)],
      );

      const job = result.rows[0];
      res.status(201).json({
        data: {
          job_id: job.id,
          status: job.status,
          created_at: job.created_at,
          filters: job.filters,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ── GET /api/v1/proofs/jobs ─────────────────────────────────

router.get(
  "/jobs",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = listJobsSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(400, `Invalid query: ${parsed.error.errors.map((e) => e.message).join(", ")}`);
      }

      const { status, limit, cursor } = parsed.data;

      // Non-admin clients can only see their own jobs
      const clientFilter = req.isAdmin ? parsed.data.client_id : req.clientId!;

      const conditions: string[] = [];
      const params: unknown[] = [];
      let paramIdx = 1;

      if (clientFilter) {
        conditions.push(`client_id = $${paramIdx++}`);
        params.push(clientFilter);
      }
      if (status) {
        conditions.push(`status = $${paramIdx++}`);
        params.push(status);
      }
      if (cursor) {
        conditions.push(`created_at < (SELECT created_at FROM proof_jobs WHERE id = $${paramIdx++})`);
        params.push(cursor);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
      const queryLimit = limit + 1; // fetch one extra to determine has_more
      params.push(queryLimit);

      const result = await pool.query(
        `SELECT id, client_id, status, filters, entries_count, file_size_bytes, file_hash,
                error, created_at, started_at, completed_at
         FROM proof_jobs
         ${where}
         ORDER BY created_at DESC
         LIMIT $${paramIdx}`,
        params,
      );

      const hasMore = result.rows.length > limit;
      const jobs = hasMore ? result.rows.slice(0, limit) : result.rows;

      const mapped = jobs.map((j: Record<string, unknown>) => ({
        job_id: j.id,
        client_id: j.client_id,
        status: j.status,
        filters: j.filters,
        entries_count: j.entries_count,
        file_size_bytes: j.file_size_bytes,
        file_hash: j.file_hash,
        error: j.error,
        created_at: j.created_at,
        started_at: j.started_at,
        completed_at: j.completed_at,
      }));

      res.json({
        data: {
          jobs: mapped,
          next_cursor: hasMore ? jobs[jobs.length - 1].id : null,
          has_more: hasMore,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ── GET /api/v1/proofs/jobs/:id ─────────────────────────────

router.get(
  "/jobs/:id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const jobId = req.params.id;
      const result = await pool.query(
        `SELECT id, client_id, status, filters, entries_count, file_size_bytes, file_hash,
                error, created_at, started_at, completed_at
         FROM proof_jobs WHERE id = $1`,
        [jobId],
      );

      if (result.rows.length === 0) {
        throw new AppError(404, "Job not found");
      }

      const job = result.rows[0];

      // Access control: non-admin can only see their own jobs
      if (!req.isAdmin && job.client_id !== req.clientId) {
        throw new AppError(404, "Job not found");
      }

      res.json({
        data: {
          job_id: job.id,
          status: job.status,
          created_at: job.created_at,
          started_at: job.started_at,
          completed_at: job.completed_at,
          filters: job.filters,
          entries_count: job.entries_count,
          file_size_bytes: job.file_size_bytes,
          file_hash: job.file_hash,
          ...(job.error ? { error: job.error } : {}),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ── GET /api/v1/proofs/jobs/:id/download ────────────────────

router.get(
  "/jobs/:id/download",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const jobId = req.params.id;
      const result = await pool.query(
        `SELECT id, client_id, status, file_path, file_hash, filters
         FROM proof_jobs WHERE id = $1`,
        [jobId],
      );

      if (result.rows.length === 0) {
        throw new AppError(404, "Job not found");
      }

      const job = result.rows[0];

      if (!req.isAdmin && job.client_id !== req.clientId) {
        throw new AppError(404, "Job not found");
      }

      if (job.status !== "ready") {
        throw new AppError(409, `Job is not ready (current status: ${job.status})`);
      }

      // Read and verify file integrity
      const resolved = path.resolve(job.file_path);
      if (!resolved.startsWith(PROOF_BASE_DIR)) {
        throw new AppError(403, "Access denied: proof file path outside allowed directory");
      }

      let content: string;
      try {
        content = await fs.readFile(resolved, "utf-8");
      } catch {
        throw new AppError(404, "Proof file missing from filesystem");
      }

      const actualHash = hashUtf8(content);
      if (actualHash !== job.file_hash) {
        throw new AppError(500, "Proof file integrity check failed: hash mismatch");
      }

      const filters = job.filters as { client_id?: string; from?: string; to?: string };
      const clientSlug = filters.client_id || job.client_id;
      const dateRange = filters.from && filters.to
        ? `_${filters.from.slice(0, 10)}_${filters.to.slice(0, 10)}`
        : "";
      const filename = `proof_${clientSlug}${dateRange}.json`;

      res.setHeader("Content-Type", "application/json");
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      res.send(content);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
```

- [ ] **Step 2: Mount the proofs router in `services/api/src/index.ts`**

Add import at line 7:
```typescript
import proofsRouter from "./routes/proofs";
```

Add route mount after line 43 (after entries router):
```typescript
app.use("/api/v1/proofs", proofsRouter);
```

- [ ] **Step 3: Verify the API service compiles**

Run: `cd services/api && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add services/api/src/routes/proofs.ts services/api/src/index.ts
git commit -m "feat(api): add proof generation job routes (generate, list, status, download)"
```

---

### Task 3: Anchoring — Create proof job worker

**Files:**
- Create: `services/anchoring/src/services/proof-job.service.ts`
- Modify: `services/anchoring/src/index.ts`

- [ ] **Step 1: Create the proof job worker `services/anchoring/src/services/proof-job.service.ts`**

```typescript
import fs from "fs";
import path from "path";
import { pool } from "../db/client";
import { config } from "../config";
import {
  hashUtf8,
  getAlgorithmDescriptor,
  getHashAlgorithm,
  deterministicStringify,
} from "../shared/hash";
import { getTimestampForAnchor } from "./timestamp.service";

interface ProofJobRow {
  id: string;
  client_id: string;
  filters: {
    client_id: string;
    from?: string;
    to?: string;
    tags?: string[];
    tags_mode?: "and" | "or";
    entry_ids?: string[];
  };
}

interface EntryRow {
  id: string;
  client_id: string;
  payload: unknown;
  data_hash: string;
  tags: string[];
  created_at: Date;
  sequence_number: number;
  l2_anchor_id: string;
  l2_leaf_index: number;
  l2_merkle_path: Array<{ hash: string; position: "left" | "right" }>;
  l1_anchor_id: string | null;
}

interface L2AnchorRow {
  id: string;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  chain: string;
  chain_id: number | null;
  contract_address: string;
  tx_hash: string | null;
  block_number: number | null;
  anchored_at: Date;
}

interface L1AnchorRow {
  id: string;
  merkle_root: string;
  tree_size: number;
  tree_config: Record<string, unknown>;
  chain: string;
  chain_id: number | null;
  contract_address: string;
  tx_hash: string | null;
  block_number: number | null;
  anchored_at: Date;
}

interface L1L2LinkRow {
  anchor_l1_id: string;
  anchor_l2_id: string;
  leaf_index: number;
  merkle_path: Array<{ hash: string; position: "left" | "right" }>;
}

/**
 * Build the SQL WHERE clause for entry filtering based on job filters.
 */
function buildEntryFilter(
  filters: ProofJobRow["filters"],
): { where: string; params: unknown[] } {
  const conditions: string[] = ["e.status IN ('anchored_l2', 'anchored_l1')"];
  const params: unknown[] = [];
  let idx = 1;

  conditions.push(`e.client_id = $${idx++}`);
  params.push(filters.client_id);

  if (filters.entry_ids) {
    conditions.push(`e.id = ANY($${idx++})`);
    params.push(filters.entry_ids);
  } else {
    if (filters.from) {
      conditions.push(`e.created_at >= $${idx++}`);
      params.push(filters.from);
    }
    if (filters.to) {
      conditions.push(`e.created_at <= $${idx++}`);
      params.push(filters.to);
    }
    if (filters.tags && filters.tags.length > 0) {
      if (filters.tags_mode === "or") {
        conditions.push(`e.tags && $${idx++}`);
      } else {
        conditions.push(`e.tags @> $${idx++}`);
      }
      params.push(filters.tags);
    }
  }

  return { where: conditions.join(" AND "), params };
}

/**
 * Process a single proof job: fetch entries, build client_proof JSON, write file.
 */
async function processJob(job: ProofJobRow): Promise<void> {
  const client = await pool.connect();
  try {
    // Mark as generating
    await client.query(
      `UPDATE proof_jobs SET status = 'generating', started_at = NOW() WHERE id = $1`,
      [job.id],
    );

    const { where, params } = buildEntryFilter(job.filters);

    // Fetch entries with their L2 anchor data
    const entriesRes = await client.query(
      `SELECT e.id, e.client_id, e.payload, e.data_hash, e.tags,
              e.created_at, e.sequence_number,
              ae.anchor_id AS l2_anchor_id,
              ae.leaf_index AS l2_leaf_index,
              ae.merkle_path AS l2_merkle_path,
              a2.l1_anchor_id
       FROM entries e
       JOIN anchor_l2_entries ae ON ae.entry_id = e.id
              AND ae.anchor_id = e.latest_anchor_l2_id
       JOIN anchors_l2 a2 ON a2.id = ae.anchor_id
       WHERE ${where}
       ORDER BY e.sequence_number ASC`,
      params,
    );

    if (entriesRes.rows.length === 0) {
      await client.query(
        `UPDATE proof_jobs SET status = 'failed', error = 'No matching entries found', completed_at = NOW() WHERE id = $1`,
        [job.id],
      );
      return;
    }

    const entries: EntryRow[] = entriesRes.rows;

    // Collect unique L2 anchor IDs
    const l2AnchorIds = [...new Set(entries.map((e) => e.l2_anchor_id))];

    // Fetch L2 anchors with blockchain info
    const l2Res = await client.query(
      `SELECT a.id, a.merkle_root, a.tree_size, a.tree_config,
              a.chain, a.tx_hash, a.anchored_at, a.l1_anchor_id,
              bt.chain_id, bt.contract_address, bt.block_number
       FROM anchors_l2 a
       LEFT JOIN blockchain_transactions bt ON bt.layer = 'l2' AND bt.anchor_id = a.id AND bt.status = 'confirmed'
       WHERE a.id = ANY($1)`,
      [l2AnchorIds],
    );
    const l2Map = new Map<string, L2AnchorRow>();
    for (const row of l2Res.rows) {
      l2Map.set(row.id, row);
    }

    // Collect unique L1 anchor IDs
    const l1AnchorIds = [...new Set(
      entries.map((e) => e.l1_anchor_id).filter(Boolean) as string[],
    )];

    // Fetch L1 anchors
    const l1Map = new Map<string, L1AnchorRow>();
    if (l1AnchorIds.length > 0) {
      const l1Res = await client.query(
        `SELECT a.id, a.merkle_root, a.tree_size, a.tree_config,
                a.chain, a.tx_hash, a.anchored_at,
                bt.chain_id, bt.contract_address, bt.block_number
         FROM anchors_l1 a
         LEFT JOIN blockchain_transactions bt ON bt.layer = 'l1' AND bt.anchor_id = a.id AND bt.status = 'confirmed'
         WHERE a.id = ANY($1)`,
        [l1AnchorIds],
      );
      for (const row of l1Res.rows) {
        l1Map.set(row.id, row);
      }
    }

    // Fetch L1-L2 links (merkle proofs from L2 root to L1 root)
    const l1l2Map = new Map<string, L1L2LinkRow>();
    if (l1AnchorIds.length > 0) {
      const l1l2Res = await client.query(
        `SELECT anchor_l1_id, anchor_l2_id, leaf_index, merkle_path
         FROM anchor_l1_l2
         WHERE anchor_l2_id = ANY($1)`,
        [l2AnchorIds],
      );
      for (const row of l1l2Res.rows) {
        l1l2Map.set(row.anchor_l2_id, row);
      }
    }

    // Fetch RFC 3161 timestamps for all anchors
    const tsL2Map = new Map<string, Record<string, unknown>>();
    for (const anchorId of l2AnchorIds) {
      const ts = await getTimestampForAnchor("l2", anchorId);
      if (ts) {
        tsL2Map.set(anchorId, {
          tsa_url: ts.tsa_url,
          hash_algorithm: ts.hash_algorithm,
          hashed_message: ts.hashed_message,
          token_base64: ts.token_base64,
          tsa_timestamp: ts.tsa_timestamp,
        });
      }
    }

    const tsL1Map = new Map<string, Record<string, unknown>>();
    for (const anchorId of l1AnchorIds) {
      const ts = await getTimestampForAnchor("l1", anchorId);
      if (ts) {
        tsL1Map.set(anchorId, {
          tsa_url: ts.tsa_url,
          hash_algorithm: ts.hash_algorithm,
          hashed_message: ts.hashed_message,
          token_base64: ts.token_base64,
          tsa_timestamp: ts.tsa_timestamp,
        });
      }
    }

    // Build L2 anchors section
    const l2AnchorsList = l2AnchorIds.map((id) => {
      const a = l2Map.get(id)!;
      return {
        id: a.id,
        merkle_root: a.merkle_root,
        tree_size: a.tree_size,
        tree_config: {
          hash_function: (a.tree_config as { hashFunction?: string }).hashFunction || getHashAlgorithm(),
          leaf_encoding: "raw-hash",
          padding_strategy: "duplicate-last",
          sort_leaves: false,
          padded_size: (a.tree_config as { paddedSize?: number }).paddedSize,
        },
        chain: a.chain,
        chain_id: a.chain_id || config.l2.blockchain.chain_id,
        contract_address: a.contract_address || config.l2.blockchain.contract_address,
        tx_hash: a.tx_hash,
        block_number: a.block_number,
        block_timestamp: a.anchored_at instanceof Date ? a.anchored_at.toISOString() : a.anchored_at,
        rfc3161_timestamp: tsL2Map.get(id) || null,
      };
    });

    // Build L1 anchors section
    const l1AnchorsList = l1AnchorIds.map((id) => {
      const a = l1Map.get(id)!;
      // Collect L2 anchor IDs that belong to this L1
      const linkedL2Ids = [...l1l2Map.entries()]
        .filter(([, link]) => link.anchor_l1_id === id)
        .map(([l2Id]) => l2Id);
      const l2MerkleProofs: Record<string, { siblings: Array<{ hash: string; position: string }> }> = {};
      for (const l2Id of linkedL2Ids) {
        const link = l1l2Map.get(l2Id)!;
        l2MerkleProofs[l2Id] = { siblings: link.merkle_path };
      }

      return {
        id: a.id,
        merkle_root: a.merkle_root,
        tree_size: a.tree_size,
        tree_config: {
          hash_function: (a.tree_config as { hashFunction?: string }).hashFunction || getHashAlgorithm(),
          leaf_encoding: "raw-hash",
          padding_strategy: "duplicate-last",
          sort_leaves: false,
          padded_size: (a.tree_config as { paddedSize?: number }).paddedSize,
        },
        l2_anchor_ids: linkedL2Ids,
        l2_merkle_proofs: l2MerkleProofs,
        chain: a.chain,
        chain_id: a.chain_id || config.l1.blockchain.chain_id,
        contract_address: a.contract_address || config.l1.blockchain.contract_address,
        tx_hash: a.tx_hash,
        block_number: a.block_number,
        block_timestamp: a.anchored_at instanceof Date ? a.anchored_at.toISOString() : a.anchored_at,
        rfc3161_timestamp: tsL1Map.get(id) || null,
      };
    });

    // Build entries section
    const entriesList = entries.map((e) => {
      const l2Anchor = l2Map.get(e.l2_anchor_id)!;
      const l1Link = l1l2Map.get(e.l2_anchor_id);

      return {
        entry_id: e.id,
        client_id: e.client_id,
        payload: e.payload,
        data_hash: e.data_hash,
        tags: e.tags || [],
        created_at: e.created_at instanceof Date ? e.created_at.toISOString() : e.created_at,
        sequence_number: Number(e.sequence_number),
        l2_anchor_id: e.l2_anchor_id,
        l2_merkle_proof: { siblings: e.l2_merkle_path },
        l1_anchor_id: l1Link ? l1Link.anchor_l1_id : null,
        l1_merkle_proof: l1Link ? { siblings: l1Link.merkle_path } : null,
      };
    });

    // Assemble client_proof
    const clientProof = {
      version: "1.0",
      type: "client_proof",
      generated_at: new Date().toISOString(),
      hash_algorithm: getAlgorithmDescriptor(),
      client_id: job.client_id,
      filters: {
        ...(job.filters.from ? { from: job.filters.from } : {}),
        ...(job.filters.to ? { to: job.filters.to } : {}),
        ...(job.filters.tags ? { tags: job.filters.tags, tags_mode: job.filters.tags_mode } : {}),
        ...(job.filters.entry_ids ? { entry_ids: job.filters.entry_ids } : {}),
      },
      entries: entriesList,
      anchors: {
        l2: l2AnchorsList,
        l1: l1AnchorsList,
      },
      verification_instructions: {
        steps: [
          "1. Pour chaque entree : recalculer hash(entry_id + deterministicStringify(payload)) et comparer a data_hash",
          "2. Pour chaque entree : remonter l2_merkle_proof.siblings avec data_hash jusqu'a la merkle_root de l'anchor L2 correspondant (l2_anchor_id)",
          "3. Pour chaque L2 anchor reference par les entrees : verifier que sa merkle_root remonte via l1_merkle_proofs jusqu'a la merkle_root du L1 anchor correspondant",
          "4. Optionnel : pour chaque anchor, appeler getAnchor(merkle_root) sur le smart contract (contract_address) de la chain (chain_id) pour verifier l'existence on-chain",
        ],
      },
    };

    // Write file
    const proofDir = path.join(config.proofDir, "client", job.client_id);
    fs.mkdirSync(proofDir, { recursive: true });
    const filePath = path.join(proofDir, `${job.id}.json`);
    const content = JSON.stringify(clientProof, null, 2);
    fs.writeFileSync(filePath, content, "utf-8");

    const fileHash = hashUtf8(content);
    const fileSizeBytes = Buffer.byteLength(content, "utf-8");

    // Update job as ready
    await client.query(
      `UPDATE proof_jobs
       SET status = 'ready',
           file_path = $1,
           file_hash = $2,
           file_size_bytes = $3,
           entries_count = $4,
           completed_at = NOW()
       WHERE id = $5`,
      [filePath, fileHash, fileSizeBytes, entries.length, job.id],
    );

    console.log(`Proof job ${job.id} completed: ${entries.length} entries, ${fileSizeBytes} bytes`);
  } finally {
    client.release();
  }
}

let pollInterval: ReturnType<typeof setInterval> | null = null;
let processing = false;

/**
 * Poll for pending proof jobs and process them one at a time.
 */
async function pollJobs(): Promise<void> {
  if (processing) return;
  processing = true;

  try {
    const result = await pool.query(
      `SELECT id, client_id, filters
       FROM proof_jobs
       WHERE status = 'pending'
       ORDER BY created_at ASC
       LIMIT 1
       FOR UPDATE SKIP LOCKED`,
    );

    if (result.rows.length === 0) {
      return;
    }

    const job: ProofJobRow = result.rows[0];
    console.log(`Processing proof job ${job.id} for client ${job.client_id}...`);

    try {
      await processJob(job);
    } catch (err) {
      console.error(`Proof job ${job.id} failed:`, err);
      await pool.query(
        `UPDATE proof_jobs SET status = 'failed', error = $1, completed_at = NOW() WHERE id = $2`,
        [(err as Error).message, job.id],
      );
    }
  } catch (err) {
    console.error("Proof job poll error:", err);
  } finally {
    processing = false;
  }
}

export function startProofJobWorker(): void {
  console.log("Proof job worker started (polling every 10s)");
  pollInterval = setInterval(pollJobs, 10_000);
  // Run once immediately
  pollJobs();
}

export function stopProofJobWorker(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}
```

- [ ] **Step 2: Register the worker in `services/anchoring/src/index.ts`**

Add import at line 8 (after the existing imports):
```typescript
import { startProofJobWorker, stopProofJobWorker } from "./services/proof-job.service";
```

Add in the `app.listen` callback, after line 161 (`startProcessor();`):
```typescript
  startProofJobWorker();
```

Add `stopProofJobWorker();` in both SIGTERM and SIGINT handlers (before `process.exit(0)`):
```typescript
process.on("SIGTERM", () => {
  stopProcessor();
  stopProofJobWorker();
  process.exit(0);
});

process.on("SIGINT", () => {
  stopProcessor();
  stopProofJobWorker();
  process.exit(0);
});
```

- [ ] **Step 3: Verify the anchoring service compiles**

Run: `cd services/anchoring && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add services/anchoring/src/services/proof-job.service.ts services/anchoring/src/index.ts
git commit -m "feat(anchoring): add proof job worker for async client_proof generation"
```

---

### Task 4: Rewrite verify endpoint — client_proof only + multipart upload

**Files:**
- Modify: `services/api/src/routes/verify.ts` (full rewrite)
- Modify: `services/api/package.json` (add multer)

- [ ] **Step 1: Install multer**

Run: `cd services/api && npm install multer && npm install -D @types/multer`

- [ ] **Step 2: Rewrite `services/api/src/routes/verify.ts`**

Replace the entire file with:

```typescript
import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import { keccak256, toUtf8Bytes, concat } from "ethers";
import { deterministicStringify } from "../utils/hash";
import { config } from "../config";
import { AppError } from "../middleware/error";
import { createHash } from "crypto";
import multer from "multer";
import fs from "fs/promises";
import os from "os";
import path from "path";

const router = Router();

// ── Multer setup: disk storage to avoid memory issues with large files ──

const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, _file, cb) => cb(null, `proof-verify-${Date.now()}-${Math.random().toString(36).slice(2)}.json`),
  }),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/json" || file.originalname.endsWith(".json")) {
      cb(null, true);
    } else {
      cb(new AppError(400, "Only JSON files are accepted") as unknown as Error);
    }
  },
});

// ── Zod schemas ─────────────────────────────────────────────

const hashRegex = /^0x[0-9a-fA-F]{64}$/;

const siblingSchema = z.object({
  hash: z.string().regex(hashRegex, "Invalid hash format"),
  position: z.enum(["left", "right"]),
});

const merkleProofSchema = z.object({
  siblings: z.array(siblingSchema),
});

const clientProofEntrySchema = z.object({
  entry_id: z.string().uuid(),
  client_id: z.string().min(1),
  payload: z.unknown(),
  data_hash: z.string().regex(hashRegex),
  tags: z.array(z.string()).optional(),
  created_at: z.string(),
  sequence_number: z.number().int(),
  l2_anchor_id: z.string().uuid(),
  l2_merkle_proof: merkleProofSchema,
  l1_anchor_id: z.string().uuid().nullable(),
  l1_merkle_proof: merkleProofSchema.nullable(),
}).passthrough();

const anchorSchema = z.object({
  id: z.string().uuid(),
  merkle_root: z.string().regex(hashRegex),
}).passthrough();

const l1AnchorSchema = z.object({
  id: z.string().uuid(),
  merkle_root: z.string().regex(hashRegex),
  l2_anchor_ids: z.array(z.string().uuid()),
  l2_merkle_proofs: z.record(z.string(), merkleProofSchema),
}).passthrough();

const clientProofSchema = z.object({
  type: z.literal("client_proof"),
  client_id: z.string().min(1),
  entries: z.array(clientProofEntrySchema).min(1),
  anchors: z.object({
    l2: z.array(anchorSchema).min(1),
    l1: z.array(l1AnchorSchema).default([]),
  }),
}).passthrough();

// ── Helpers ─────────────────────────────────────────────────

function hashPairWithAlgo(left: string, right: string, algo: "keccak-256" | "sha-256"): string {
  if (algo === "sha-256") {
    const leftBuf = Buffer.from(left.replace("0x", ""), "hex");
    const rightBuf = Buffer.from(right.replace("0x", ""), "hex");
    return "0x" + createHash("sha256").update(Buffer.concat([leftBuf, rightBuf])).digest("hex");
  }
  return keccak256(concat([left, right]));
}

function detectAlgoFromProof(proof: Record<string, unknown>): "keccak-256" | "sha-256" {
  const hashAlgo = proof.hash_algorithm as { data_hash?: string } | undefined;
  if (hashAlgo?.data_hash?.includes("sha256")) return "sha-256";
  return "keccak-256";
}

function recalculateDataHash(entryId: string, payload: unknown, algo: "keccak-256" | "sha-256"): string {
  const canonical = deterministicStringify(payload);
  const input = entryId + canonical;
  if (algo === "sha-256") {
    return "0x" + createHash("sha256").update(input, "utf-8").digest("hex");
  }
  return keccak256(toUtf8Bytes(input));
}

function rebuildRootFromProof(
  leaf: string,
  siblings: Array<{ hash: string; position: "left" | "right" }>,
  algo: "keccak-256" | "sha-256",
): string {
  let current = leaf;
  for (const sibling of siblings) {
    if (sibling.position === "right") {
      current = hashPairWithAlgo(current, sibling.hash, algo);
    } else {
      current = hashPairWithAlgo(sibling.hash, current, algo);
    }
  }
  return current;
}

interface IntegrityError {
  entry_id?: string;
  error: string;
}

interface VerificationResult {
  valid: boolean;
  type: "client_proof";
  client_id: string;
  entries_total: number;
  entries_verified: number;
  l2_anchors_verified: number;
  l1_anchors_verified: number;
  blockchain_verified: boolean | null;
  integrity_errors: IntegrityError[];
}

async function verifyRootOnChain(
  layer: "l2" | "l1",
  merkleRoot: string,
): Promise<boolean | null> {
  try {
    const response = await fetch(`${config.anchoringUrl}/verify-root`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ layer, merkle_root: merkleRoot }),
    });
    if (!response.ok) return false;
    const { data } = await response.json() as { data: { exists: boolean } };
    return data.exists;
  } catch {
    return null;
  }
}

/**
 * Verify a client_proof object and return the verification result.
 */
async function verifyClientProof(proof: z.infer<typeof clientProofSchema>): Promise<VerificationResult> {
  const algo = detectAlgoFromProof(proof as unknown as Record<string, unknown>);

  const result: VerificationResult = {
    valid: true,
    type: "client_proof",
    client_id: proof.client_id,
    entries_total: proof.entries.length,
    entries_verified: 0,
    l2_anchors_verified: 0,
    l1_anchors_verified: 0,
    blockchain_verified: null,
    integrity_errors: [],
  };

  // Build anchor lookup maps
  const l2AnchorMap = new Map<string, { merkle_root: string }>();
  for (const a of proof.anchors.l2) {
    l2AnchorMap.set(a.id, { merkle_root: a.merkle_root });
  }
  const l1AnchorMap = new Map<string, z.infer<typeof l1AnchorSchema>>();
  for (const a of proof.anchors.l1) {
    l1AnchorMap.set(a.id, a);
  }

  // Track verified anchors
  const verifiedL2Roots = new Set<string>();
  const verifiedL1Roots = new Set<string>();

  // Step 1+2: For each entry, verify data_hash and L2 merkle proof
  for (const entry of proof.entries) {
    // Step 1: Recalculate data_hash
    const recalculated = recalculateDataHash(entry.entry_id, entry.payload, algo);
    if (recalculated !== entry.data_hash) {
      result.valid = false;
      result.integrity_errors.push({
        entry_id: entry.entry_id,
        error: `data_hash mismatch: expected ${recalculated}, got ${entry.data_hash}`,
      });
      continue;
    }

    // Step 2: Verify L2 merkle proof
    const l2Anchor = l2AnchorMap.get(entry.l2_anchor_id);
    if (!l2Anchor) {
      result.valid = false;
      result.integrity_errors.push({
        entry_id: entry.entry_id,
        error: `l2_anchor_id ${entry.l2_anchor_id} not found in anchors.l2`,
      });
      continue;
    }

    const computedL2Root = rebuildRootFromProof(entry.data_hash, entry.l2_merkle_proof.siblings, algo);
    if (computedL2Root !== l2Anchor.merkle_root) {
      result.valid = false;
      result.integrity_errors.push({
        entry_id: entry.entry_id,
        error: `l2 merkle proof invalid: computed root ${computedL2Root} does not match anchor root ${l2Anchor.merkle_root}`,
      });
      continue;
    }

    verifiedL2Roots.add(entry.l2_anchor_id);
    result.entries_verified++;
  }

  result.l2_anchors_verified = verifiedL2Roots.size;

  // Step 3: Verify L1 merkle proofs (L2 root → L1 root)
  for (const l1Anchor of proof.anchors.l1) {
    let l1Valid = true;
    for (const l2Id of l1Anchor.l2_anchor_ids) {
      const l2Anchor = l2AnchorMap.get(l2Id);
      const l2Proof = l1Anchor.l2_merkle_proofs[l2Id];
      if (!l2Anchor || !l2Proof) continue;

      const computedL1Root = rebuildRootFromProof(l2Anchor.merkle_root, l2Proof.siblings, algo);
      if (computedL1Root !== l1Anchor.merkle_root) {
        result.valid = false;
        l1Valid = false;
        result.integrity_errors.push({
          error: `l1 merkle proof invalid for l2 anchor ${l2Id}: computed root ${computedL1Root} does not match l1 anchor root ${l1Anchor.merkle_root}`,
        });
      }
    }
    if (l1Valid) {
      verifiedL1Roots.add(l1Anchor.id);
    }
  }

  result.l1_anchors_verified = verifiedL1Roots.size;

  // Step 4: Optional blockchain verification
  let blockchainVerified: boolean | null = null;
  for (const l2Anchor of proof.anchors.l2) {
    const onChain = await verifyRootOnChain("l2", l2Anchor.merkle_root);
    if (onChain === false) {
      blockchainVerified = false;
      break;
    }
    if (onChain === true && blockchainVerified === null) {
      blockchainVerified = true;
    }
  }
  for (const l1Anchor of proof.anchors.l1) {
    const onChain = await verifyRootOnChain("l1", l1Anchor.merkle_root);
    if (onChain === false) {
      blockchainVerified = false;
      break;
    }
    if (onChain === true && blockchainVerified === null) {
      blockchainVerified = true;
    }
  }

  result.blockchain_verified = blockchainVerified;

  return result;
}

// ── POST /api/v1/verify ─────────────────────────────────────

router.post(
  "/",
  upload.single("file"),
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    let tmpFilePath: string | null = null;

    try {
      let proofData: unknown;

      // Multipart file upload
      if (req.file) {
        tmpFilePath = req.file.path;
        const content = await fs.readFile(tmpFilePath, "utf-8");
        proofData = JSON.parse(content);
      } else {
        // JSON body (existing behavior)
        proofData = req.body?.data ?? req.body;
      }

      // Reject old proof types
      const rawType = (proofData as Record<string, unknown>)?.type;
      if (rawType && rawType !== "client_proof") {
        throw new AppError(
          400,
          `Unsupported proof type "${rawType}". Only "client_proof" is accepted. ` +
          `The types "single_entry_proof", "l2_anchor_proof", and "l1_anchor_proof" have been deprecated. ` +
          `Use POST /api/v1/proofs/generate to create a client_proof file.`,
        );
      }

      const parsed = clientProofSchema.safeParse(proofData);
      if (!parsed.success) {
        throw new AppError(
          400,
          `Invalid client_proof format: ${parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ")}`,
        );
      }

      const result = await verifyClientProof(parsed.data);
      res.json({ data: result });
    } catch (err) {
      next(err);
    } finally {
      // Clean up temp file
      if (tmpFilePath) {
        await fs.unlink(tmpFilePath).catch(() => {});
      }
    }
  },
);

export default router;
```

- [ ] **Step 3: Update JSON body limit in `services/api/src/index.ts`**

The verify route now uses multer for multipart. The `express.json({ limit: "50mb" })` on line 36 should still be present for JSON-body verification. No change needed — multer handles multipart, express.json handles JSON bodies. Both co-exist.

- [ ] **Step 4: Verify the API service compiles**

Run: `cd services/api && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add services/api/src/routes/verify.ts services/api/package.json services/api/package-lock.json
git commit -m "feat(verify): rewrite verification to accept only client_proof format with multipart upload support"
```

---

### Task 5: Remove old proof routes from entries and anchors

**Files:**
- Modify: `services/api/src/routes/entries.ts`
- Modify: `services/api/src/routes/anchors.ts`

- [ ] **Step 1: Remove `GET /:id/proof` route from `services/api/src/routes/entries.ts`**

Find the route handler for `GET /:id/proof` (starts around line 230 with `router.get("/:id/proof", ...)`). Delete the entire route handler block including the `buildVerificationSteps` helper function above it (lines ~334-357) and the `fetchTimestamp` helper (lines ~20-45) if no longer used elsewhere in the file.

Also remove the `GET /proofs/by-client/:client_id` route handler (starts around line 360).

Remove unused imports that were only needed by these routes:
- `getEntryL2ProofData`, `getEntryL1ProofData` from `../services/anchor.service`
- `hashPair`, `getAlgorithmDescriptor`, `getHashAlgorithm` from `../shared/hash`
- `VerificationStep`, `SingleEntryProof` from `../shared/types`
- `config` from `../config`
- The `TimestampBlock` interface and `fetchTimestamp` function

Keep: `Router`, `Request`, `Response`, `NextFunction` from express, `z` from zod, `createEntry`, `getEntryById`, `listEntries` from entry service, `AppError`, `isValidUUID`.

- [ ] **Step 2: Remove `GET /l2/:id/proof` and `GET /l1/:id/proof` routes from `services/api/src/routes/anchors.ts`**

Delete the two route handlers for `GET /l2/:id/proof` and `GET /l1/:id/proof`.

Remove unused imports/helpers:
- `readProofFileSafe` function (lines ~40-62) — only used by proof download routes
- `getProofFilePath` from `../services/anchor.service`
- `hashUtf8` from `../shared/hash`
- `PROOF_BASE_DIR` constant

Keep all other anchor routes (trigger, list, get by id, blockchain status, retry).

- [ ] **Step 3: Verify the API service compiles**

Run: `cd services/api && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 4: Commit**

```bash
git add services/api/src/routes/entries.ts services/api/src/routes/anchors.ts
git commit -m "feat(api): remove deprecated proof routes from entries and anchors endpoints"
```

---

### Task 6: Remove auto-generation of proof files from anchoring service

**Files:**
- Modify: `services/anchoring/src/services/anchor.service.ts`

- [ ] **Step 1: Remove proof file generation from `performAnchorL2()`**

In `services/anchoring/src/services/anchor.service.ts`:

1. Remove the import of `generateL2ProofFile` and `generateL1ProofFile` from `./proof.service` (line 5)
2. In `performAnchorL2()` — remove the call to `generateL2ProofFile` (lines 123-129) and the `proof_file` field from the return object (lines 165-169)
3. In `performAnchorL1()` — remove the call to `generateL1ProofFile` (lines 259-266) and the `proof_file` field from the return object (lines 302-306)
4. Remove `proof_file` from the `AnchorL2Result` and `AnchorL1Result` interfaces

- [ ] **Step 2: Verify the anchoring service compiles**

Run: `cd services/anchoring && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add services/anchoring/src/services/anchor.service.ts
git commit -m "feat(anchoring): remove automatic proof file generation from anchor workflows"
```

---

### Task 7: Update OpenAPI specification

**Files:**
- Modify: `services/api/src/openapi.ts`

- [ ] **Step 1: Remove old proof-related paths from `openapi.ts`**

Remove these path entries:
- `/api/v1/entries/{id}/proof`
- `/api/v1/entries/proofs/by-client/{client_id}`
- `/api/v1/anchors/l2/{id}/proof`
- `/api/v1/anchors/l1/{id}/proof`

Remove old proof schemas:
- `SingleEntryProof`
- `L2AnchorProof`
- `L1AnchorProof`
- `ClientProofsBatch`

- [ ] **Step 2: Add new proof jobs paths**

Add these new path entries to the `paths` object:

**`/api/v1/proofs/generate`** — POST:
- Summary: "Demander la generation d'un fichier de preuve client_proof"
- Tags: ["Proofs"]
- Security: API key
- Request body: JSON with client_id, from, to, tags, tags_mode, entry_ids
- Response 201: job_id, status, created_at, filters

**`/api/v1/proofs/jobs`** — GET:
- Summary: "Lister ses jobs de generation"
- Tags: ["Proofs"]
- Parameters: client_id, status, limit, cursor
- Response 200: jobs array with pagination

**`/api/v1/proofs/jobs/{id}`** — GET:
- Summary: "Statut d'un job de generation"
- Tags: ["Proofs"]
- Response 200: full job details

**`/api/v1/proofs/jobs/{id}/download`** — GET:
- Summary: "Telecharger le fichier de preuve"
- Tags: ["Proofs"]
- Response 200: application/json file download
- Response 409: Job not ready

**Update `/api/v1/verify`** — POST:
- Update description to say only `client_proof` type is accepted
- Add multipart/form-data as accepted content type alongside application/json
- Update request body schema to reference new `ClientProof` schema
- Update response schema to match new verification result format

- [ ] **Step 3: Add new schemas**

Add `ClientProof` schema:
```
ClientProof:
  type: object
  required: [type, client_id, entries, anchors]
  properties:
    type: { type: string, enum: [client_proof] }
    version: { type: string }
    client_id: { type: string }
    entries: array of ClientProofEntry
    anchors: { l2: array, l1: array }
    verification_instructions: object
```

Add `ClientProofEntry` schema:
```
ClientProofEntry:
  type: object
  properties:
    entry_id: { type: string, format: uuid }
    client_id: { type: string }
    payload: { type: object }
    data_hash: { type: string, pattern: "^0x[0-9a-fA-F]{64}$" }
    tags: { type: array, items: string }
    l2_anchor_id: { type: string, format: uuid }
    l2_merkle_proof: { siblings: array }
    l1_anchor_id: { type: string, format: uuid, nullable: true }
    l1_merkle_proof: { nullable: true, siblings: array }
```

Add `ProofJob` schema:
```
ProofJob:
  type: object
  properties:
    job_id: { type: string, format: uuid }
    status: { type: string, enum: [pending, generating, ready, failed] }
    client_id: { type: string }
    filters: { type: object }
    entries_count: { type: integer, nullable: true }
    file_size_bytes: { type: integer, nullable: true }
    file_hash: { type: string, nullable: true }
    error: { type: string, nullable: true }
    created_at: { type: string, format: date-time }
    started_at: { type: string, format: date-time, nullable: true }
    completed_at: { type: string, format: date-time, nullable: true }
```

Add `VerificationResult` schema:
```
VerificationResult:
  type: object
  properties:
    valid: { type: boolean }
    type: { type: string, enum: [client_proof] }
    client_id: { type: string }
    entries_total: { type: integer }
    entries_verified: { type: integer }
    l2_anchors_verified: { type: integer }
    l1_anchors_verified: { type: integer }
    blockchain_verified: { type: boolean, nullable: true }
    integrity_errors: array of { entry_id: string, error: string }
```

- [ ] **Step 4: Verify the API service compiles**

Run: `cd services/api && npx tsc --noEmit`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add services/api/src/openapi.ts
git commit -m "docs(openapi): update spec with proof jobs routes and client_proof verification"
```

---

### Task 8: Integration test — end-to-end proof generation and verification

This task is manual testing to validate the full flow works.

- [ ] **Step 1: Rebuild and restart services**

```bash
docker compose down && docker compose up --build -d
```

Wait for services to be healthy:
```bash
docker compose exec db psql -U integrity -d integrity -c "SELECT COUNT(*) FROM proof_jobs;"
```
Expected: `0`

- [ ] **Step 2: Create test entries**

```bash
# Create an API key
curl -s -X POST http://localhost:3000/api/v1/api-keys \
  -H "Content-Type: application/json" \
  -H "x-api-key: admin-dev-key" \
  -d '{"client_id": "test-client"}' | jq .

# Create entries
for i in 1 2 3; do
  curl -s -X POST http://localhost:3000/api/v1/entries \
    -H "Content-Type: application/json" \
    -H "x-api-key: <returned-key>" \
    -d "{\"client_id\": \"test-client\", \"payload\": {\"order\": $i, \"amount\": $((i * 100))}, \"tags\": [\"test\"]}" | jq .
done
```

- [ ] **Step 3: Trigger L2 anchoring**

```bash
curl -s -X POST http://localhost:3000/api/v1/anchors/l2/trigger \
  -H "x-api-key: admin-dev-key" | jq .
```

Expected: `anchored: true` with entries_count = 3

- [ ] **Step 4: Generate a proof file**

```bash
curl -s -X POST http://localhost:3000/api/v1/proofs/generate \
  -H "Content-Type: application/json" \
  -H "x-api-key: <returned-key>" \
  -d '{"tags": ["test"]}' | jq .
```

Expected: 201 with job_id and status "pending"

- [ ] **Step 5: Poll job status until ready**

```bash
curl -s http://localhost:3000/api/v1/proofs/jobs/<job_id> \
  -H "x-api-key: <returned-key>" | jq .
```

Expected: status transitions from "pending" → "generating" → "ready" within ~10-20 seconds

- [ ] **Step 6: Download the proof file**

```bash
curl -s http://localhost:3000/api/v1/proofs/jobs/<job_id>/download \
  -H "x-api-key: <returned-key>" -o proof.json
cat proof.json | jq .type
```

Expected: `"client_proof"` with entries array containing 3 entries

- [ ] **Step 7: Verify the proof via JSON body**

```bash
curl -s -X POST http://localhost:3000/api/v1/verify \
  -H "Content-Type: application/json" \
  -d @proof.json | jq .
```

Expected: `valid: true`, `entries_verified: 3`

- [ ] **Step 8: Verify the proof via file upload**

```bash
curl -s -X POST http://localhost:3000/api/v1/verify \
  -F "file=@proof.json" | jq .
```

Expected: Same result — `valid: true`, `entries_verified: 3`

- [ ] **Step 9: Verify old proof types are rejected**

```bash
curl -s -X POST http://localhost:3000/api/v1/verify \
  -H "Content-Type: application/json" \
  -d '{"type": "single_entry_proof", "entry": {}}' | jq .
```

Expected: 400 error with message about deprecated proof type

- [ ] **Step 10: Verify old routes are removed**

```bash
curl -s http://localhost:3000/api/v1/entries/<entry_id>/proof \
  -H "x-api-key: <returned-key>"
```

Expected: 404 or route not found

- [ ] **Step 11: Commit any fixes from integration testing**

```bash
git add -A
git commit -m "fix: integration test fixes for proof jobs system"
```
