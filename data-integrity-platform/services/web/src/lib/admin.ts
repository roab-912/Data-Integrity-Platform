import { pool } from "./db";
import { apiAdminFetch } from "./api";

/**
 * Admin-only data access for the SaaS back-office.
 *
 * Two sources are combined:
 *  - SaaS tables (users, subscriptions, plans) — queried directly via SQL.
 *  - Core integrity API (stats, anchors, blockchain) — via the admin key.
 * Everything here runs server-side only.
 */

// ── Core API stats (mirror of services/api stats.service) ──────

export interface CoreStats {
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

export function getCoreStats(): Promise<CoreStats> {
  return apiAdminFetch<CoreStats>("/api/v1/admin/stats");
}

export interface AnchorAverages {
  anchored_entries: number;
  l2_anchors: number;
  avg_entries_per_l2: number;
}

/** Average number of entries per L2 anchor (entries anchored / number of L2 anchors). */
export async function getAnchorAverages(): Promise<AnchorAverages> {
  const res = await pool.query<{ anchored_entries: string; l2_anchors: string }>(
    `SELECT (SELECT COUNT(*) FROM anchor_l2_entries) AS anchored_entries,
            (SELECT COUNT(*) FROM anchors_l2)        AS l2_anchors`,
  );
  const anchored_entries = Number(res.rows[0]?.anchored_entries ?? 0);
  const l2_anchors = Number(res.rows[0]?.l2_anchors ?? 0);
  return {
    anchored_entries,
    l2_anchors,
    avg_entries_per_l2: l2_anchors > 0 ? anchored_entries / l2_anchors : 0,
  };
}

// ── SaaS aggregates ────────────────────────────────────────────

export interface PlanBreakdownRow {
  plan_id: string;
  plan_name: string;
  price_cents: number;
  /** All access-granting subs (trialing + paying). */
  active_subs: number;
  /** Subs currently in their free trial. */
  trialing_subs: number;
  /** Paying subs (active + past_due) — these generate MRR. */
  paying_subs: number;
}

export interface SaasStats {
  total_users: number;
  active_subscriptions: number;
  /** How many of the active subscriptions are still in their free trial. */
  trialing_subscriptions: number;
  mrr_cents: number;
  by_plan: PlanBreakdownRow[];
}

const ACCESS_STATUSES = "('active','trialing','past_due')";

// Admin accounts are operational (they exist to run/observe the platform, not to
// "sell"), so they are excluded from every business metric below.
export async function getSaasStats(): Promise<SaasStats> {
  const [usersRes, planRes, mrrRes] = await Promise.all([
    pool.query<{ count: string }>("SELECT COUNT(*) AS count FROM users WHERE role <> 'admin'"),
    pool.query<{
      plan_id: string;
      plan_name: string;
      price_cents: number;
      active_subs: string;
      trialing_subs: string;
      paying_subs: string;
    }>(
      `SELECT p.id AS plan_id, p.name AS plan_name, p.price_cents,
              COUNT(s.id) FILTER (WHERE s.status IN ${ACCESS_STATUSES}    AND u.role <> 'admin') AS active_subs,
              COUNT(s.id) FILTER (WHERE s.status = 'trialing'             AND u.role <> 'admin') AS trialing_subs,
              COUNT(s.id) FILTER (WHERE s.status IN ('active','past_due') AND u.role <> 'admin') AS paying_subs
       FROM plans p
       LEFT JOIN subscriptions s ON s.plan_id = p.id
       LEFT JOIN users u ON u.id = s.user_id
       WHERE p.id <> 'free'   -- plan technique (limites de repli après downgrade), pas une offre vendue
       GROUP BY p.id, p.name, p.price_cents, p.sort_order
       ORDER BY p.sort_order ASC`,
    ),
    // MRR normalisé au mois : un abonnement annuel compte pour son prix annuel
    // divisé par 12 (soit −20 % vs le mensuel), pas pour le prix mensuel plein.
    pool.query<{ mrr_cents: string }>(
      `SELECT COALESCE(ROUND(SUM(
                CASE WHEN s.billing_interval = 'year'
                     THEN COALESCE(p.price_cents_annual, p.price_cents * 12) / 12.0
                     ELSE p.price_cents
                END)), 0) AS mrr_cents
       FROM subscriptions s
       JOIN plans p ON p.id = s.plan_id
       JOIN users u ON u.id = s.user_id
       WHERE s.status IN ('active', 'past_due') AND u.role <> 'admin' AND p.id <> 'free'`,
    ),
  ]);

  const by_plan: PlanBreakdownRow[] = planRes.rows.map((r) => ({
    plan_id: r.plan_id,
    plan_name: r.plan_name,
    price_cents: r.price_cents,
    active_subs: Number(r.active_subs),
    trialing_subs: Number(r.trialing_subs),
    paying_subs: Number(r.paying_subs),
  }));

  const active_subscriptions = by_plan.reduce((acc, p) => acc + p.active_subs, 0);
  const trialing_subscriptions = by_plan.reduce((acc, p) => acc + p.trialing_subs, 0);
  // MRR counts only paying subscriptions (trials generate no revenue) and is
  // normalised to a monthly figure — annual plans contribute price/12 (−20 %).
  const mrr_cents = Number(mrrRes.rows[0]?.mrr_cents ?? 0);

  return {
    total_users: Number(usersRes.rows[0]?.count ?? 0),
    active_subscriptions,
    trialing_subscriptions,
    mrr_cents,
    by_plan,
  };
}

// ── Users listing ──────────────────────────────────────────────

export interface AdminUserRow {
  id: string;
  email: string;
  role: "user" | "admin";
  client_id: string;
  created_at: string;
  plan_id: string | null;
  plan_name: string | null;
  sub_status: string | null;
  current_period_end: string | null;
  monthly_write_limit: number | null;
  writes_this_month: number;
  monthly_proof_limit: number | null;
  proofs_this_month: number;
  // Plan minimums (floor an admin cannot go below). Null when no plan.
  plan_write_limit: number | null;
  plan_proof_limit: number | null;
}

export async function listAdminUsers(limit = 100): Promise<AdminUserRow[]> {
  const res = await pool.query<AdminUserRow>(
    `SELECT u.id, u.email, u.role, u.client_id, u.created_at,
            s.plan_id, p.name AS plan_name, s.status AS sub_status,
            s.current_period_end,
            p.monthly_write_limit AS plan_write_limit,
            p.monthly_proof_limit AS plan_proof_limit,
            k.monthly_write_limit, k.monthly_proof_limit,
            COALESCE(usg.write_count, 0) AS writes_this_month,
            COALESCE(usg.proof_count, 0) AS proofs_this_month
     FROM users u
     LEFT JOIN LATERAL (
       SELECT plan_id, status, current_period_end
       FROM subscriptions
       WHERE user_id = u.id
       ORDER BY updated_at DESC
       LIMIT 1
     ) s ON TRUE
     LEFT JOIN plans p ON p.id = s.plan_id
     LEFT JOIN api_keys k ON k.client_id = u.client_id
     LEFT JOIN api_key_usage usg
       ON usg.client_id = u.client_id
       AND usg.year_month = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM')
     ORDER BY u.created_at DESC
     LIMIT $1`,
    [limit],
  );
  return res.rows.map((r) => ({
    ...r,
    monthly_write_limit:
      r.monthly_write_limit === null ? null : Number(r.monthly_write_limit),
    writes_this_month: Number(r.writes_this_month),
    monthly_proof_limit:
      r.monthly_proof_limit === null ? null : Number(r.monthly_proof_limit),
    proofs_this_month: Number(r.proofs_this_month),
    plan_write_limit:
      r.plan_write_limit === null ? null : Number(r.plan_write_limit),
    plan_proof_limit:
      r.plan_proof_limit === null ? null : Number(r.plan_proof_limit),
  }));
}

/** Resolves a user's client_id (used by admin action routes). */
export async function getUserClientId(userId: string): Promise<string | null> {
  const res = await pool.query<{ client_id: string }>(
    "SELECT client_id FROM users WHERE id = $1",
    [userId],
  );
  return res.rows[0]?.client_id ?? null;
}

// ── Entries / proofs detail (admin, metadata only) ─────────────
// Deliberately NEVER selects the entry payload — admins see status/ownership,
// not the protected data itself.

export interface AdminEntryRow {
  id: string;
  client_id: string;
  email: string | null;
  status: string;
  created_at: string;
}

export async function listAdminEntries(limit = 200, status?: string): Promise<AdminEntryRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (status) {
    params.push(status);
    conditions.push(`e.status = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit);

  const res = await pool.query<AdminEntryRow>(
    `SELECT e.id, e.client_id, u.email, e.status, e.created_at
     FROM entries e
     LEFT JOIN users u ON u.client_id = e.client_id
     ${where}
     ORDER BY e.created_at DESC
     LIMIT $${params.length}`,
    params,
  );
  return res.rows;
}

export interface AdminProofRow {
  id: string;
  client_id: string;
  email: string | null;
  status: string;
  entries_count: number | null;
  created_at: string;
}

export async function listAdminProofs(limit = 200, status?: string): Promise<AdminProofRow[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (status) {
    params.push(status);
    conditions.push(`pj.status = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  params.push(limit);

  const res = await pool.query<AdminProofRow>(
    `SELECT pj.id, pj.client_id, u.email, pj.status, pj.entries_count, pj.created_at
     FROM proof_jobs pj
     LEFT JOIN users u ON u.client_id = pj.client_id
     ${where}
     ORDER BY pj.created_at DESC
     LIMIT $${params.length}`,
    params,
  );
  return res.rows.map((r) => ({
    ...r,
    entries_count: r.entries_count === null ? null : Number(r.entries_count),
  }));
}

// ── Audit log ──────────────────────────────────────────────────

export interface AuditLogRow {
  id: string;
  action: string;
  actor: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export async function listAuditLog(limit = 100): Promise<AuditLogRow[]> {
  const res = await pool.query<AuditLogRow>(
    `SELECT id, action, actor, target_type, target_id, metadata, created_at
     FROM admin_audit_log
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );
  return res.rows;
}

// ── Anchors / blockchain (core API proxies) ────────────────────

export interface AnchorL2 {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  anchored_at: string;
  status: string;
  onchain_status: string | null;
  chain_id: number | null;
  l1_anchor_id: string | null;
  entries_count?: number;
}

export interface AnchorL1 {
  id: string;
  chain: string;
  tx_hash: string | null;
  merkle_root: string;
  tree_size: number;
  anchored_at: string;
  status: string;
  onchain_status: string | null;
  chain_id: number | null;
  l2_anchors_count?: number;
}

export interface BlockchainStatus {
  layer: string;
  pending: number;
  submitted: number;
  confirmed: number;
  failed: number;
}

export function listAnchorsL2(limit = 20): Promise<{ anchors: AnchorL2[] }> {
  return apiAdminFetch(`/api/v1/anchors/l2?limit=${limit}&order=desc`);
}

export function listAnchorsL1(limit = 20): Promise<{ anchors: AnchorL1[] }> {
  return apiAdminFetch(`/api/v1/anchors/l1?limit=${limit}&order=desc`);
}

export function getBlockchainStatus(): Promise<BlockchainStatus[]> {
  return apiAdminFetch<BlockchainStatus[]>("/api/v1/anchors/blockchain/status");
}
