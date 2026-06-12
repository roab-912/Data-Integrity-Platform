import { Router, Request, Response, NextFunction } from "express";
import { z } from "zod";
import path from "path";
import fs from "fs/promises";
import { pool } from "../db/client";
import { AppError } from "../middleware/error";
import { getAdminStats } from "../services/stats.service";
import { logAuditEvent } from "../services/audit.service";

const router = Router();

const PROOF_BASE_DIR = path.resolve(process.env.PROOF_DIR || "/data/proofs");

// All admin routes require admin access
router.use((req: Request, _res: Response, next: NextFunction) => {
  if (!req.isAdmin) {
    return next(new AppError(403, "Admin access required"));
  }
  next();
});

// ── Platform-wide aggregates for the admin dashboard ───────────
router.get(
  "/stats",
  async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const stats = await getAdminStats();
      res.json({ data: stats });
    } catch (err) {
      next(err);
    }
  },
);

// ── Client erasure (right-to-be-forgotten) ─────────────────────
// Scrubs cleartext owned by a client while preserving the hash chain:
//   - entries: payload + tags wiped, data_hash / sequence / anchors kept
//   - proof jobs and their on-disk files deleted (they embed cleartext)
//   - API key revoked (cascade-deletes usage)
// Entries themselves are NOT deleted — their leaves are needed to rebuild trees.

const eraseSchema = z.object({
  client_id: z.string().min(1, "client_id is required").max(255),
});

router.post(
  "/erase-client",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = eraseSchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(400, parsed.error.errors.map((e) => e.message).join(", "));
      }
      const { client_id } = parsed.data;

      // 1. Scrub cleartext from entries (keep hash + Merkle structure).
      const scrub = await pool.query(
        `UPDATE entries
         SET payload = '{"_erased": true}'::jsonb, tags = '{}'
         WHERE client_id = $1`,
        [client_id],
      );

      // 2. Delete proof job rows.
      const proofs = await pool.query(
        `DELETE FROM proof_jobs WHERE client_id = $1`,
        [client_id],
      );

      // 3. Delete the client's proof files on disk (cleartext copies).
      if (/^[a-zA-Z0-9_\-.]{1,100}$/.test(client_id)) {
        const dir = path.join(PROOF_BASE_DIR, "client", client_id);
        if (dir.startsWith(PROOF_BASE_DIR)) {
          await fs.rm(dir, { recursive: true, force: true }).catch(() => {
            /* best-effort — DB rows are the source of truth for access */
          });
        }
      }

      // 4. Revoke the API key (ON DELETE CASCADE removes api_key_usage).
      await pool.query(`DELETE FROM api_keys WHERE client_id = $1`, [client_id]);

      logAuditEvent({
        action: "client.erased",
        targetType: "client",
        targetId: client_id,
        metadata: {
          entries_scrubbed: scrub.rowCount ?? 0,
          proofs_deleted: proofs.rowCount ?? 0,
        },
      });

      res.json({
        data: {
          client_id,
          entries_scrubbed: scrub.rowCount ?? 0,
          proofs_deleted: proofs.rowCount ?? 0,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
