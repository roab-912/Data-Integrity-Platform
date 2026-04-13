import { Router, Request, Response, NextFunction } from "express";
import { randomUUID, createHash } from "crypto";
import { z } from "zod";
import { pool } from "../db/client";
import { AppError } from "../middleware/error";

const router = Router();

const createApiKeySchema = z.object({
  client_id: z.string().min(1, "client_id is required").max(255),
});

function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

router.post(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.isAdmin) {
        throw new AppError(403, "Only admin can create API keys");
      }

      const parsed = createApiKeySchema.safeParse(req.body);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const { client_id } = parsed.data;

      // Check if client_id already has a key
      const existing = await pool.query(
        "SELECT id FROM api_keys WHERE client_id = $1",
        [client_id],
      );
      if (existing.rows.length > 0) {
        throw new AppError(409, "API key already exists for this client_id");
      }

      const rawKey = `dip_${randomUUID()}`;
      const keyHash = hashKey(rawKey);

      await pool.query(
        "INSERT INTO api_keys (client_id, key_hash) VALUES ($1, $2)",
        [client_id, keyHash],
      );

      res.status(201).json({
        data: {
          client_id,
          api_key: rawKey,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
