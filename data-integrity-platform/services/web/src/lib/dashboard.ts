import { pool } from "./db";

/**
 * Per-client aggregates for the user dashboard, read straight from the core
 * integrity tables (same database) — same pattern as lib/usage.ts.
 */

export interface ClientStats {
  entries: { total: number; pending: number; anchored_l2: number; anchored_l1: number };
  proofs: { total: number; pending: number; generating: number; ready: number; failed: number };
}

export interface DailyPoint {
  /** ISO day, 'YYYY-MM-DD'. */
  date: string;
  count: number;
}

/**
 * Daily write counts over the last `days` days for one client, gap-filled with
 * zeros so the chart has a continuous axis. Backed by idx_entries_created_at.
 */
export async function getClientActivity(clientId: string, days = 30): Promise<DailyPoint[]> {
  const res = await pool.query<{ day: string; count: string }>(
    `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COUNT(e.id) AS count
       FROM generate_series(
              CURRENT_DATE - (($2::int - 1) * INTERVAL '1 day'),
              CURRENT_DATE,
              INTERVAL '1 day'
            ) AS d(day)
       LEFT JOIN entries e
         ON e.client_id = $1
        AND e.created_at >= d.day
        AND e.created_at <  d.day + INTERVAL '1 day'
      GROUP BY d.day
      ORDER BY d.day`,
    [clientId, days],
  );
  return res.rows.map((r) => ({ date: r.day, count: Number(r.count) }));
}

/**
 * Daily proof-generation counts over the last `days` days for one client,
 * gap-filled with zeros. Mirror of getClientActivity on proof_jobs.created_at.
 */
export async function getClientProofActivity(clientId: string, days = 30): Promise<DailyPoint[]> {
  const res = await pool.query<{ day: string; count: string }>(
    `SELECT to_char(d.day, 'YYYY-MM-DD') AS day, COUNT(pj.id) AS count
       FROM generate_series(
              CURRENT_DATE - (($2::int - 1) * INTERVAL '1 day'),
              CURRENT_DATE,
              INTERVAL '1 day'
            ) AS d(day)
       LEFT JOIN proof_jobs pj
         ON pj.client_id = $1
        AND pj.created_at >= d.day
        AND pj.created_at <  d.day + INTERVAL '1 day'
      GROUP BY d.day
      ORDER BY d.day`,
    [clientId, days],
  );
  return res.rows.map((r) => ({ date: r.day, count: Number(r.count) }));
}

export async function getClientStats(clientId: string): Promise<ClientStats> {
  const [entriesRes, proofsRes] = await Promise.all([
    pool.query<{ status: string; count: string }>(
      "SELECT status, COUNT(*) AS count FROM entries WHERE client_id = $1 GROUP BY status",
      [clientId],
    ),
    pool.query<{ status: string; count: string }>(
      "SELECT status, COUNT(*) AS count FROM proof_jobs WHERE client_id = $1 GROUP BY status",
      [clientId],
    ),
  ]);

  const entries = { total: 0, pending: 0, anchored_l2: 0, anchored_l1: 0 };
  for (const r of entriesRes.rows) {
    const n = Number(r.count);
    entries.total += n;
    if (r.status in entries) entries[r.status as keyof typeof entries] = n;
  }

  const proofs = { total: 0, pending: 0, generating: 0, ready: 0, failed: 0 };
  for (const r of proofsRes.rows) {
    const n = Number(r.count);
    proofs.total += n;
    if (r.status in proofs) proofs[r.status as keyof typeof proofs] = n;
  }

  return { entries, proofs };
}
