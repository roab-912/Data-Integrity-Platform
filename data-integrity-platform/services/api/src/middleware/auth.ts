import { Request, Response, NextFunction } from "express";
import { timingSafeEqual } from "crypto";
import { pool } from "../db/client";
import { config } from "../config";
import { hashKey } from "../utils/api-key";

declare global {
  namespace Express {
    interface Request {
      clientId: string | null;
      isAdmin: boolean;
    }
  }
}

function safeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const apiKey = req.headers["x-api-key"] as string | undefined;

  if (!apiKey) {
    res.status(401).json({ error: "API key required" });
    return;
  }

  // Check admin key (timing-safe comparison)
  if (config.adminApiKey && safeCompare(apiKey, config.adminApiKey)) {
    req.clientId = null;
    req.isAdmin = true;
    return next();
  }

  // Lookup in database
  const keyHash = hashKey(apiKey);
  const result = await pool.query(
    "SELECT client_id FROM api_keys WHERE key_hash = $1",
    [keyHash],
  );

  if (result.rows.length === 0) {
    res.status(401).json({ error: "Invalid API key" });
    return;
  }

  req.clientId = result.rows[0].client_id as string;
  req.isAdmin = false;

  // Fire-and-forget: update last_used_at without blocking the request
  pool.query("UPDATE api_keys SET last_used_at = NOW() WHERE key_hash = $1", [keyHash]).catch(() => {
    // Non-critical — ignore failures silently
  });

  next();
}
