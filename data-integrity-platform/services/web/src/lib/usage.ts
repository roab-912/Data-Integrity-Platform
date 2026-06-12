import { pool } from "./db";

export interface Usage {
  used: number;
  limit: number;
}

/**
 * Reads the current month's write usage for a client from the core API's
 * own tables (same database). Returns null when the client has no API key yet.
 */
export async function getUsage(clientId: string): Promise<Usage | null> {
  const res = await pool.query<{ limit: number; used: number }>(
    `SELECT k.monthly_write_limit AS limit,
            COALESCE(u.write_count, 0) AS used
     FROM api_keys k
     LEFT JOIN api_key_usage u
       ON u.client_id = k.client_id
       AND u.year_month = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM')
     WHERE k.client_id = $1`,
    [clientId],
  );
  if (res.rows.length === 0) return null;
  return { used: Number(res.rows[0].used), limit: Number(res.rows[0].limit) };
}

/**
 * Current month's proof-generation usage for a client (mirror of getUsage on the
 * proof_count / monthly_proof_limit columns). Null when no API key yet.
 */
export async function getProofUsage(clientId: string): Promise<Usage | null> {
  const res = await pool.query<{ limit: number; used: number }>(
    `SELECT k.monthly_proof_limit AS limit,
            COALESCE(u.proof_count, 0) AS used
     FROM api_keys k
     LEFT JOIN api_key_usage u
       ON u.client_id = k.client_id
       AND u.year_month = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM')
     WHERE k.client_id = $1`,
    [clientId],
  );
  if (res.rows.length === 0) return null;
  return { used: Number(res.rows[0].used), limit: Number(res.rows[0].limit) };
}
