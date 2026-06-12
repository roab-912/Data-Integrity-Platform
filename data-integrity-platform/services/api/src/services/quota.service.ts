import { pool } from "../db/client";

export interface QuotaResult {
  allowed: boolean;
  used: number;
  limit: number;
}

/**
 * Atomically checks and increments the monthly write quota for a client.
 *
 * Uses a two-step pattern on the same connection:
 *   1. INSERT ... ON CONFLICT DO NOTHING — ensures the usage row for the current
 *      month exists without overwriting an existing counter.
 *   2. UPDATE ... WHERE write_count < monthly_write_limit RETURNING ... — increments
 *      the counter only if still within the limit.  PostgreSQL row-level locking
 *      serialises concurrent updates on the same row, making this concurrent-safe.
 *
 * Returns { allowed: false } when the limit has been reached for the current month.
 */
export async function checkAndIncrementQuota(clientId: string): Promise<QuotaResult> {
  const yearMonth = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

  // Ensure a row exists for this client × month (no-op if already present)
  await pool.query(
    `INSERT INTO api_key_usage (client_id, year_month, write_count)
     VALUES ($1, $2, 0)
     ON CONFLICT (client_id, year_month) DO NOTHING`,
    [clientId, yearMonth],
  );

  // Increment only if below the limit; JOIN pulls the configured limit
  const result = await pool.query<{ write_count: number; monthly_write_limit: number }>(
    `UPDATE api_key_usage u
     SET write_count = u.write_count + 1
     FROM api_keys k
     WHERE u.client_id = $1
       AND k.client_id = $1
       AND u.year_month = $2
       AND u.write_count < k.monthly_write_limit
     RETURNING u.write_count, k.monthly_write_limit`,
    [clientId, yearMonth],
  );

  if (result.rowCount === 0) {
    // Limit reached — fetch current state to include in the error response
    const current = await pool.query<{ write_count: number; monthly_write_limit: number }>(
      `SELECT u.write_count, k.monthly_write_limit
       FROM api_key_usage u
       JOIN api_keys k ON k.client_id = u.client_id
       WHERE u.client_id = $1 AND u.year_month = $2`,
      [clientId, yearMonth],
    );
    return {
      allowed: false,
      used: current.rows[0]?.write_count ?? 0,
      limit: current.rows[0]?.monthly_write_limit ?? 0,
    };
  }

  return {
    allowed: true,
    used: result.rows[0].write_count,
    limit: result.rows[0].monthly_write_limit,
  };
}

/**
 * Atomically checks and increments the monthly proof-generation quota for a
 * client. Same concurrency-safe two-step pattern as checkAndIncrementQuota,
 * but on the proof_count column / monthly_proof_limit.
 *
 * Returns { allowed: false } when the limit has been reached for the current month.
 */
export async function checkAndIncrementProofQuota(clientId: string): Promise<QuotaResult> {
  const yearMonth = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

  // Ensure a row exists for this client × month (no-op if already present)
  await pool.query(
    `INSERT INTO api_key_usage (client_id, year_month, proof_count)
     VALUES ($1, $2, 0)
     ON CONFLICT (client_id, year_month) DO NOTHING`,
    [clientId, yearMonth],
  );

  // Increment only if below the limit; JOIN pulls the configured limit
  const result = await pool.query<{ proof_count: number; monthly_proof_limit: number }>(
    `UPDATE api_key_usage u
     SET proof_count = u.proof_count + 1
     FROM api_keys k
     WHERE u.client_id = $1
       AND k.client_id = $1
       AND u.year_month = $2
       AND u.proof_count < k.monthly_proof_limit
     RETURNING u.proof_count, k.monthly_proof_limit`,
    [clientId, yearMonth],
  );

  if (result.rowCount === 0) {
    // Limit reached — fetch current state to include in the error response
    const current = await pool.query<{ proof_count: number; monthly_proof_limit: number }>(
      `SELECT u.proof_count, k.monthly_proof_limit
       FROM api_key_usage u
       JOIN api_keys k ON k.client_id = u.client_id
       WHERE u.client_id = $1 AND u.year_month = $2`,
      [clientId, yearMonth],
    );
    return {
      allowed: false,
      used: current.rows[0]?.proof_count ?? 0,
      limit: current.rows[0]?.monthly_proof_limit ?? 0,
    };
  }

  return {
    allowed: true,
    used: result.rows[0].proof_count,
    limit: result.rows[0].monthly_proof_limit,
  };
}
