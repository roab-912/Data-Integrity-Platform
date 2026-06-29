import { pool } from "./db";
import { apiAdminFetch, type ApiError } from "./api";
import { encryptSecret } from "./crypto";
import type { Plan } from "./plans";

export type SubscriptionStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "trialing"
  | "incomplete";

export interface ActiveSubscription {
  id: string;
  plan_id: string;
  plan_name: string;
  status: SubscriptionStatus;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  monthly_write_limit: number;
  monthly_proof_limit: number | null;
}

/** A NULL plan proof limit means "sur mesure" — map it to a high ceiling so the
 * integer quota comparison on the API key stays simple. */
const UNLIMITED_PROOFS = 1_000_000;
export function proofLimitForPlan(monthlyProofLimit: number | null): number {
  return monthlyProofLimit ?? UNLIMITED_PROOFS;
}

/**
 * Ensures the client has an API key in the core API with the right write limit.
 *  - First provisioning: create the key, encrypt and store the secret.
 *  - Existing credential: patch the limit (key unchanged).
 *  - Key exists on core but secret is lost: rotate (delete + recreate).
 */
async function ensureApiKey(
  userId: string,
  clientId: string,
  writeLimit: number,
  proofLimit: number,
): Promise<void> {
  const existing = await pool.query(
    "SELECT 1 FROM user_api_credentials WHERE user_id = $1",
    [userId],
  );

  if ((existing.rowCount ?? 0) > 0) {
    await apiAdminFetch(`/api/v1/api-keys/${encodeURIComponent(clientId)}`, {
      method: "PATCH",
      body: JSON.stringify({ monthly_write_limit: writeLimit, monthly_proof_limit: proofLimit }),
    });
    return;
  }

  const createBody = JSON.stringify({
    client_id: clientId,
    monthly_write_limit: writeLimit,
    monthly_proof_limit: proofLimit,
  });

  let rawKey: string;
  try {
    const created = await apiAdminFetch<{ api_key: string }>("/api/v1/api-keys", {
      method: "POST",
      body: createBody,
    });
    rawKey = created.api_key;
  } catch (err) {
    if ((err as ApiError).status === 409) {
      // Core has a key but we lost the secret — rotate it.
      await apiAdminFetch(`/api/v1/api-keys/${encodeURIComponent(clientId)}`, {
        method: "DELETE",
      });
      const recreated = await apiAdminFetch<{ api_key: string }>("/api/v1/api-keys", {
        method: "POST",
        body: createBody,
      });
      rawKey = recreated.api_key;
    } else {
      throw err;
    }
  }

  await pool.query(
    `INSERT INTO user_api_credentials (user_id, client_id, api_key_enc)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id)
     DO UPDATE SET client_id = EXCLUDED.client_id, api_key_enc = EXCLUDED.api_key_enc`,
    [userId, clientId, encryptSecret(rawKey)],
  );
}

interface ActivateParams {
  userId: string;
  clientId: string;
  plan: Plan;
  status: SubscriptionStatus;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  currentPeriodEnd?: Date | null;
}

/**
 * Activates (or updates) a user's subscription and provisions the matching
 * API key. Transactional on the SaaS tables; the key provisioning hits the
 * core API and is performed first so a failure aborts before any DB change.
 */
export async function activateSubscription(params: ActivateParams): Promise<void> {
  const {
    userId,
    clientId,
    plan,
    status,
    stripeCustomerId = null,
    stripeSubscriptionId = null,
    currentPeriodEnd = null,
  } = params;

  // Provision/adjust the API key before touching subscription rows.
  await ensureApiKey(
    userId,
    clientId,
    plan.monthly_write_limit,
    proofLimitForPlan(plan.monthly_proof_limit),
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Retire any other currently-active subscription to satisfy the
    // "one active subscription per user" partial unique index.
    await client.query(
      `UPDATE subscriptions SET status = 'canceled', updated_at = NOW()
       WHERE user_id = $1 AND status IN ('active','trialing','past_due')
         AND ($2::text IS NULL OR stripe_subscription_id IS DISTINCT FROM $2)`,
      [userId, stripeSubscriptionId],
    );

    if (stripeSubscriptionId) {
      await client.query(
        `INSERT INTO subscriptions
           (user_id, plan_id, status, stripe_customer_id, stripe_subscription_id, current_period_end, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, NOW())
         ON CONFLICT (stripe_subscription_id)
         DO UPDATE SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status,
                       stripe_customer_id = EXCLUDED.stripe_customer_id,
                       current_period_end = EXCLUDED.current_period_end, updated_at = NOW()`,
        [userId, plan.id, status, stripeCustomerId, stripeSubscriptionId, currentPeriodEnd],
      );
    } else {
      // Free plan (no Stripe subscription).
      await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, status, current_period_end, updated_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [userId, plan.id, status, currentPeriodEnd],
      );
    }

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/** Marks a Stripe subscription canceled and downgrades the key to the free limits. */
export async function cancelSubscription(
  stripeSubscriptionId: string,
  freeWriteLimit: number,
  freeProofLimit: number,
): Promise<void> {
  const res = await pool.query<{ user_id: string }>(
    `UPDATE subscriptions SET status = 'canceled', updated_at = NOW()
     WHERE stripe_subscription_id = $1
     RETURNING user_id`,
    [stripeSubscriptionId],
  );
  if (res.rows.length === 0) return;

  const creds = await pool.query<{ client_id: string }>(
    "SELECT client_id FROM user_api_credentials WHERE user_id = $1",
    [res.rows[0].user_id],
  );
  if (creds.rows.length > 0) {
    await apiAdminFetch(
      `/api/v1/api-keys/${encodeURIComponent(creds.rows[0].client_id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          monthly_write_limit: freeWriteLimit,
          monthly_proof_limit: freeProofLimit,
        }),
      },
    ).catch(() => {
      // Best-effort downgrade — don't fail the webhook over it.
    });
  }
}

/** Returns the user's current subscription (joined with its plan), or null. */
export async function getActiveSubscription(
  userId: string,
): Promise<ActiveSubscription | null> {
  const res = await pool.query<ActiveSubscription>(
    `SELECT s.id, s.plan_id, p.name AS plan_name, s.status,
            s.current_period_end, s.stripe_customer_id,
            p.monthly_write_limit, p.monthly_proof_limit
     FROM subscriptions s
     JOIN plans p ON p.id = s.plan_id
     WHERE s.user_id = $1
     ORDER BY s.updated_at DESC
     LIMIT 1`,
    [userId],
  );
  return res.rows[0] ?? null;
}

/** Whether a subscription currently grants access (incl. canceled-but-not-expired). */
export function hasAccess(sub: ActiveSubscription | null): boolean {
  if (!sub) return false;
  if (sub.status === "active" || sub.status === "past_due") return true;
  // A trial grants access only until its end date (14-day Starter trial at signup).
  if (sub.status === "trialing") {
    return sub.current_period_end ? new Date(sub.current_period_end) > new Date() : true;
  }
  if (sub.status === "canceled" && sub.current_period_end) {
    return new Date(sub.current_period_end) > new Date();
  }
  return false;
}

/** Maps a Stripe price id (monthly or annual) back to a local plan id. */
export async function planIdForStripePrice(priceId: string): Promise<string | null> {
  const res = await pool.query<{ id: string }>(
    "SELECT id FROM plans WHERE stripe_price_id = $1 OR stripe_price_id_annual = $1",
    [priceId],
  );
  return res.rows[0]?.id ?? null;
}
