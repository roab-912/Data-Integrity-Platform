import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import path from "path";
import fs from "fs/promises";
import { pool } from "../db/client";
import { AppError } from "../middleware/error";
import { hashBytes } from "../shared/hash";
import { isValidUUID } from "../utils/validation";
import { checkAndIncrementProofQuota } from "../services/quota.service";

const router = Router();

const PROOF_BASE_DIR = path.resolve(process.env.PROOF_DIR || "/data/proofs");

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

const generateSchema = z
  .object({
    client_id: z.string().min(1).optional(),
    from: z
      .string()
      .refine((v) => !isNaN(Date.parse(v)), "from must be a valid ISO 8601 date")
      .optional(),
    to: z
      .string()
      .refine((v) => !isNaN(Date.parse(v)), "to must be a valid ISO 8601 date")
      .optional(),
    tags: z.array(z.string().min(1)).optional(),
    tags_mode: z.enum(["and", "or"]).default("and"),
    entry_ids: z
      .array(z.string().refine((v) => isValidUUID(v), "each entry_id must be a valid UUID"))
      .optional(),
  })
  .refine(
    (d) => d.from || d.to || (d.tags && d.tags.length > 0) || (d.entry_ids && d.entry_ids.length > 0),
    "At least one filter must be provided (from, to, tags, or entry_ids)",
  )
  .refine(
    (d) => {
      if (d.from && d.to) {
        return new Date(d.from) <= new Date(d.to);
      }
      return true;
    },
    "from must be less than or equal to to",
  );

const listJobsSchema = z.object({
  client_id: z.string().optional(),
  status: z.enum(["pending", "generating", "ready", "failed"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});

// ---------------------------------------------------------------------------
// Route 1 — POST /generate
// ---------------------------------------------------------------------------

router.post(
  "/generate",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = generateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      let clientId: string;

      if (req.isAdmin) {
        if (!parsed.data.client_id) {
          throw new AppError(400, "client_id is required for admin");
        }
        clientId = parsed.data.client_id;
      } else {
        clientId = req.clientId!;
      }

      // Enforce the monthly proof-generation quota (admin requests are exempt).
      if (!req.isAdmin) {
        const quota = await checkAndIncrementProofQuota(clientId);
        if (!quota.allowed) {
          throw new AppError(
            402,
            `Quota mensuel de preuves depasse : ${quota.used}/${quota.limit} preuves generees ce mois-ci.`,
          );
        }
      }

      const filters: Record<string, unknown> = { client_id: clientId };
      if (parsed.data.from) filters.from = parsed.data.from;
      if (parsed.data.to) filters.to = parsed.data.to;
      if (parsed.data.tags) filters.tags = parsed.data.tags;
      filters.tags_mode = parsed.data.tags_mode;
      if (parsed.data.entry_ids) filters.entry_ids = parsed.data.entry_ids;

      const result = await pool.query(
        `INSERT INTO proof_jobs (client_id, status, filters)
         VALUES ($1, 'pending', $2)
         RETURNING id, status, created_at, filters`,
        [clientId, JSON.stringify(filters)],
      );

      const row = result.rows[0];

      res.status(201).json({
        data: {
          job_id: row.id,
          status: row.status,
          created_at: row.created_at,
          filters: row.filters,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Route 1b — POST /preview
// Counts the entries that WOULD be included in a proof for the given filters,
// without creating a job or consuming quota. Mirrors exactly the entry
// selection of the proof-job worker (status anchored + present L2 merkle path),
// so the returned count matches what the generated proof will contain.
// ---------------------------------------------------------------------------

router.post(
  "/preview",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = generateSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      let clientId: string;
      if (req.isAdmin) {
        if (!parsed.data.client_id) {
          throw new AppError(400, "client_id is required for admin");
        }
        clientId = parsed.data.client_id;
      } else {
        clientId = req.clientId!;
      }

      const params: unknown[] = [clientId];
      const conditions: string[] = [
        "e.client_id = $1",
        "e.status IN ('anchored_l2', 'anchored_l1')",
      ];

      if (parsed.data.entry_ids && parsed.data.entry_ids.length > 0) {
        params.push(parsed.data.entry_ids);
        conditions.push(`e.id = ANY($${params.length})`);
      } else {
        if (parsed.data.from) {
          params.push(parsed.data.from);
          conditions.push(`e.created_at >= $${params.length}`);
        }
        if (parsed.data.to) {
          params.push(parsed.data.to);
          conditions.push(`e.created_at <= $${params.length}`);
        }
        if (parsed.data.tags && parsed.data.tags.length > 0) {
          params.push(parsed.data.tags);
          conditions.push(
            parsed.data.tags_mode === "or"
              ? `e.tags && $${params.length}`
              : `e.tags @> $${params.length}`,
          );
        }
      }

      const result = await pool.query(
        `SELECT COUNT(*)::int AS count,
                MIN(e.created_at) AS first_entry_at,
                MAX(e.created_at) AS last_entry_at
         FROM entries e
         JOIN anchor_l2_entries ae ON ae.entry_id = e.id AND ae.anchor_id = e.latest_anchor_l2_id
         JOIN anchors_l2 al2 ON al2.id = e.latest_anchor_l2_id
         WHERE ${conditions.join(" AND ")}`,
        params,
      );

      const row = result.rows[0];
      res.json({
        data: {
          entries_count: row.count,
          from: parsed.data.from ?? null,
          to: parsed.data.to ?? null,
          tags: parsed.data.tags ?? [],
          tags_mode: parsed.data.tags_mode,
          first_entry_at: row.first_entry_at ?? null,
          last_entry_at: row.last_entry_at ?? null,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Route 2 — GET /jobs
// ---------------------------------------------------------------------------

router.get(
  "/jobs",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = listJobsSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const { status, limit, cursor } = parsed.data;

      // Determine client_id filter
      let filterClientId: string | undefined;
      if (!req.isAdmin) {
        filterClientId = req.clientId!;
      } else if (parsed.data.client_id) {
        filterClientId = parsed.data.client_id;
      }

      const conditions: string[] = [];
      const params: unknown[] = [];
      let paramIdx = 1;

      if (filterClientId) {
        conditions.push(`client_id = $${paramIdx++}`);
        params.push(filterClientId);
      }

      if (status) {
        conditions.push(`status = $${paramIdx++}`);
        params.push(status);
      }

      if (cursor) {
        if (!isValidUUID(cursor)) {
          throw new AppError(400, "cursor must be a valid UUID");
        }
        // Cursor-based: get the created_at of the cursor row, then fetch rows older than it
        conditions.push(
          `(created_at, id) < (SELECT created_at, id FROM proof_jobs WHERE id = $${paramIdx++})`,
        );
        params.push(cursor);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

      // Fetch limit + 1 to detect has_more
      const fetchLimit = limit + 1;
      params.push(fetchLimit);

      const query = `
        SELECT id, client_id, status, filters, entries_count, file_size_bytes,
               file_hash, error, created_at, started_at, completed_at
        FROM proof_jobs
        ${where}
        ORDER BY created_at DESC, id DESC
        LIMIT $${paramIdx}
      `;

      const result = await pool.query(query, params);

      const hasMore = result.rows.length > limit;
      const jobs = hasMore ? result.rows.slice(0, limit) : result.rows;

      const mapped = jobs.map((r) => ({
        job_id: r.id,
        client_id: r.client_id,
        status: r.status,
        filters: r.filters,
        entries_count: r.entries_count,
        file_size_bytes: r.file_size_bytes,
        file_hash: r.file_hash,
        error: r.error,
        created_at: r.created_at,
        started_at: r.started_at,
        completed_at: r.completed_at,
      }));

      const nextCursor = hasMore ? jobs[jobs.length - 1].id : null;

      res.json({
        data: {
          jobs: mapped,
          next_cursor: nextCursor,
          has_more: hasMore,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Route 3 — GET /jobs/:id
// ---------------------------------------------------------------------------

router.get(
  "/jobs/:id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id)) {
        throw new AppError(400, "Invalid job ID format");
      }

      const result = await pool.query(
        `SELECT id, client_id, status, filters, entries_count, file_size_bytes,
                file_hash, error, created_at, started_at, completed_at
         FROM proof_jobs WHERE id = $1`,
        [id],
      );

      if (result.rows.length === 0) {
        throw new AppError(404, "Job not found");
      }

      const row = result.rows[0];

      if (!req.isAdmin && row.client_id !== req.clientId) {
        throw new AppError(404, "Job not found");
      }

      res.json({
        data: {
          job_id: row.id,
          client_id: row.client_id,
          status: row.status,
          filters: row.filters,
          entries_count: row.entries_count,
          file_size_bytes: row.file_size_bytes,
          file_hash: row.file_hash,
          error: row.error,
          created_at: row.created_at,
          started_at: row.started_at,
          completed_at: row.completed_at,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

// ---------------------------------------------------------------------------
// Route 4 — GET /jobs/:id/download
// ---------------------------------------------------------------------------

router.get(
  "/jobs/:id/download",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = req.params.id as string;
      if (!isValidUUID(id)) {
        throw new AppError(400, "Invalid job ID format");
      }

      const result = await pool.query(
        `SELECT id, client_id, status, file_path, file_hash
         FROM proof_jobs WHERE id = $1`,
        [id],
      );

      if (result.rows.length === 0) {
        throw new AppError(404, "Job not found");
      }

      const row = result.rows[0];

      if (!req.isAdmin && row.client_id !== req.clientId) {
        throw new AppError(404, "Job not found");
      }

      if (row.status !== "ready") {
        throw new AppError(409, `Job is not ready for download (current status: ${row.status})`);
      }

      // Path traversal prevention
      const filePath = path.resolve(row.file_path);
      if (!filePath.startsWith(PROOF_BASE_DIR)) {
        throw new AppError(403, "Invalid file path");
      }

      let fileContent: Buffer;
      try {
        fileContent = await fs.readFile(filePath);
      } catch {
        throw new AppError(404, "Proof file not found on disk");
      }

      // Verify hash over the raw bytes of the delivered PDF
      const computedHash = hashBytes(fileContent);
      if (computedHash !== row.file_hash) {
        throw new AppError(500, "File integrity check failed: hash mismatch");
      }

      const fileName = `proof_${row.client_id}_${row.id}.pdf`;
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
      res.send(fileContent);
    } catch (err) {
      next(err);
    }
  },
);

export default router;
