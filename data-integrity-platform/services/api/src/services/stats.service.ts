import { pool } from "../db/client";

export interface AdminStats {
  entries: {
    total: number;
    by_status: { pending: number; anchored_l2: number; anchored_l1: number };
  };
  proofs: {
    total: number;
    by_status: { pending: number; generating: number; ready: number; failed: number };
  };
  anchors: { l2_total: number; l1_total: number };
  api_keys: { total: number };
  writes_this_month: number;
}

/**
 * Aggregates platform-wide counters for the admin dashboard.
 * Runs a handful of cheap COUNT queries in parallel.
 */
export async function getAdminStats(): Promise<AdminStats> {
  const yearMonth = new Date().toISOString().slice(0, 7); // 'YYYY-MM'

  const [entriesRes, proofsRes, anchorsRes, apiKeysRes, writesRes] = await Promise.all([
    pool.query<{ status: string; count: string }>(
      "SELECT status, COUNT(*) AS count FROM entries GROUP BY status",
    ),
    pool.query<{ status: string; count: string }>(
      "SELECT status, COUNT(*) AS count FROM proof_jobs GROUP BY status",
    ),
    pool.query<{ l2_total: string; l1_total: string }>(
      `SELECT
         (SELECT COUNT(*) FROM anchors_l2) AS l2_total,
         (SELECT COUNT(*) FROM anchors_l1) AS l1_total`,
    ),
    pool.query<{ count: string }>("SELECT COUNT(*) AS count FROM api_keys"),
    pool.query<{ total: string }>(
      "SELECT COALESCE(SUM(write_count), 0) AS total FROM api_key_usage WHERE year_month = $1",
      [yearMonth],
    ),
  ]);

  const entriesByStatus = { pending: 0, anchored_l2: 0, anchored_l1: 0 };
  let entriesTotal = 0;
  for (const row of entriesRes.rows) {
    const n = Number(row.count);
    entriesTotal += n;
    if (row.status in entriesByStatus) {
      entriesByStatus[row.status as keyof typeof entriesByStatus] = n;
    }
  }

  const proofsByStatus = { pending: 0, generating: 0, ready: 0, failed: 0 };
  let proofsTotal = 0;
  for (const row of proofsRes.rows) {
    const n = Number(row.count);
    proofsTotal += n;
    if (row.status in proofsByStatus) {
      proofsByStatus[row.status as keyof typeof proofsByStatus] = n;
    }
  }

  return {
    entries: { total: entriesTotal, by_status: entriesByStatus },
    proofs: { total: proofsTotal, by_status: proofsByStatus },
    anchors: {
      l2_total: Number(anchorsRes.rows[0]?.l2_total ?? 0),
      l1_total: Number(anchorsRes.rows[0]?.l1_total ?? 0),
    },
    api_keys: { total: Number(apiKeysRes.rows[0]?.count ?? 0) },
    writes_this_month: Number(writesRes.rows[0]?.total ?? 0),
  };
}
