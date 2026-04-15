import { Request, Response, NextFunction } from "express";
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

  // Check admin key
  if (config.adminApiKey && apiKey === config.adminApiKey) {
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
  next();
}
