import { Router, Request, Response, NextFunction } from "express";
import { randomUUID } from "crypto";
import { z } from "zod";
import { pool } from "../db/client";
import { AppError } from "../middleware/error";
import { hashKey } from "../utils/api-key";
import { logAuditEvent } from "../services/audit.service";

const router = Router();

const createApiKeySchema = z.object({
  client_id: z.string().min(1, "client_id is required").max(255),
});

const listApiKeysSchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().datetime().optional(),
});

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

      logAuditEvent({ action: "api_key.created", targetType: "api_key", targetId: client_id });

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

router.get(
  "/",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.isAdmin) {
        throw new AppError(403, "Only admin can list API keys");
      }

      const parsed = listApiKeysSchema.safeParse(req.query);
      if (!parsed.success) {
        throw new AppError(
          400,
          parsed.error.errors.map((e) => e.message).join(", "),
        );
      }

      const { limit, cursor } = parsed.data;

      const result = await pool.query<{
        client_id: string;
        created_at: Date;
        last_used_at: Date | null;
      }>(
        `SELECT client_id, created_at, last_used_at
         FROM api_keys
         WHERE ($1::timestamptz IS NULL OR created_at < $1)
         ORDER BY created_at DESC
         LIMIT $2`,
        [cursor ?? null, limit + 1],
      );

      const rows = result.rows;
      const has_more = rows.length > limit;
      const keys = has_more ? rows.slice(0, limit) : rows;

      res.json({
        data: {
          keys: keys.map((k) => ({
            client_id: k.client_id,
            created_at: k.created_at,
            last_used_at: k.last_used_at,
          })),
          next_cursor: has_more ? keys[keys.length - 1].created_at : null,
          has_more,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  "/:client_id",
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.isAdmin) {
        throw new AppError(403, "Only admin can delete API keys");
      }

      const client_id = req.params["client_id"] as string;
      if (!client_id || client_id.trim() === "") {
        throw new AppError(400, "client_id is required");
      }

      const result = await pool.query(
        "DELETE FROM api_keys WHERE client_id = $1 RETURNING id",
        [client_id],
      );

      if (result.rowCount === 0) {
        throw new AppError(404, "No API key found for this client_id");
      }

      logAuditEvent({ action: "api_key.deleted", targetType: "api_key", targetId: client_id });

      res.json({
        data: {
          message: "Cle API supprimee",
          client_id,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
