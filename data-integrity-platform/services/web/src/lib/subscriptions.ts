import type Stripe from "stripe";
import { pool } from "./db";
import { apiAdminFetch, type ApiError } from "./api";
import { encryptSecret } from "./crypto";
import { stripe, stripeConfigured } from "./stripe";
import { getPlan, type Plan } from "./plans";

export type SubscriptionStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "trialing"
  | "incomplete";

/** Maps a Stripe subscription status onto our local status enum. */
export function mapStripeStatus(s: Stripe.Subscription.Status): SubscriptionStatus {
  switch (s) {
    case "active":
      return "active";
    case "trialing":
      return "trialing";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "canceled":
    case "incomplete_expired":
      return "canceled";
    default:
      return "incomplete";
  }
}

/**
 * Current-period end (unix seconds) of a Stripe subscription, resilient across
 * API versions: top-level on older versions, on the item on newer ("dahlia")
 * ones; `trial_end` during a trial. Returns null when none is available.
 */
export function stripePeriodEndUnix(sub: Stripe.Subscription): number | null {
  const s = sub as unknown as {
    current_period_end?: number | null;
    trial_end?: number | null;
    items?: { data?: Array<{ current_period_end?: number | null }> };
  };
  return s.current_period_end ?? s.items?.data?.[0]?.current_period_end ?? s.trial_end ?? null;
}

export interface ActiveSubscription {
  id: string;
  plan_id: string;
  plan_name: string;
  status: SubscriptionStatus;
  current_period_end: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  cancel_at_period_end: boolean;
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

/** True if the user has ever held a subscription (any status). Used to decide
 * trial eligibility: the 14-day free trial is granted only on the FIRST
 * purchase, so a user who has never subscribed is eligible. */
export async function hasEverSubscribed(userId: string): Promise<boolean> {
  const res = await pool.query(
    "SELECT 1 FROM subscriptions WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  return (res.rowCount ?? 0) > 0;
}

interface ActivateParams {
  userId: string;
  clientId: string;
  plan: Plan;
  status: SubscriptionStatus;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  currentPeriodEnd?: Date | null;
  cancelAtPeriodEnd?: boolean;
  /** Stripe billing interval of the subscribed price — drives the admin MRR. */
  billingInterval?: "month" | "year";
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
    cancelAtPeriodEnd = false,
    billingInterval = "month",
  } = params;

  // Provision/adjust the API key before touching subscription rows.
  await ensureApiKey(
    userId,
    clientId,
    plan.monthly_write_limit,
    proofLimitForPlan(plan.monthly_proof_limit),
  );

  // Enforce a single live subscription per user: collect any OTHER live Stripe
  // subscriptions so we can cancel them in Stripe after the local commit. This
  // keeps Stripe and the SaaS in sync if a duplicate ever slips through.
  let staleStripeSubs: string[] = [];
  if (stripeSubscriptionId) {
    const others = await pool.query<{ stripe_subscription_id: string }>(
      `SELECT stripe_subscription_id FROM subscriptions
       WHERE user_id = $1 AND stripe_subscription_id IS NOT NULL
         AND stripe_subscription_id <> $2
         AND status IN ('active','trialing','past_due')`,
      [userId, stripeSubscriptionId],
    );
    staleStripeSubs = others.rows.map((r) => r.stripe_subscription_id);
  }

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
           (user_id, plan_id, status, stripe_customer_id, stripe_subscription_id,
            current_period_end, cancel_at_period_end, billing_interval, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
         ON CONFLICT (stripe_subscription_id)
         DO UPDATE SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status,
                       stripe_customer_id = EXCLUDED.stripe_customer_id,
                       current_period_end = EXCLUDED.current_period_end,
                       cancel_at_period_end = EXCLUDED.cancel_at_period_end,
                       billing_interval = EXCLUDED.billing_interval, updated_at = NOW()`,
        [userId, plan.id, status, stripeCustomerId, stripeSubscriptionId, currentPeriodEnd, cancelAtPeriodEnd, billingInterval],
      );
    } else {
      // Free plan (no Stripe subscription) — always treated as monthly.
      await client.query(
        `INSERT INTO subscriptions (user_id, plan_id, status, current_period_end, billing_interval, updated_at)
         VALUES ($1, $2, $3, $4, 'month', NOW())`,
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

  // Cancel any now-stale duplicate subscriptions in Stripe (best-effort) so the
  // customer is never billed for two plans at once. Their `subscription.deleted`
  // webhook is harmless: the local rows are already 'canceled'.
  if (staleStripeSubs.length > 0 && stripeConfigured()) {
    for (const id of staleStripeSubs) {
      try {
        await stripe().subscriptions.cancel(id);
      } catch {
        /* best-effort */
      }
    }
  }
}

/**
 * Marks a Stripe subscription canceled. The API key is re-aligned to whatever
 * plan the user is left with: if they still have another live subscription
 * (e.g. they just switched plans and the OLD one is now being deleted), the key
 * keeps that plan's limits; otherwise it is downgraded to the free limits.
 */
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
  const userId = res.rows[0].user_id;

  const creds = await pool.query<{ client_id: string }>(
    "SELECT client_id FROM user_api_credentials WHERE user_id = $1",
    [userId],
  );
  if (creds.rows.length === 0) return;

  // If another live subscription remains, keep ITS limits; else go free.
  const remaining = await getActiveSubscription(userId);
  let writeLimit = freeWriteLimit;
  let proofLimit = freeProofLimit;
  if (
    remaining &&
    remaining.stripe_subscription_id !== stripeSubscriptionId &&
    hasAccess(remaining)
  ) {
    const plan = await getPlan(remaining.plan_id);
    if (plan) {
      writeLimit = plan.monthly_write_limit;
      proofLimit = proofLimitForPlan(plan.monthly_proof_limit);
    }
  }

  await apiAdminFetch(
    `/api/v1/api-keys/${encodeURIComponent(creds.rows[0].client_id)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ monthly_write_limit: writeLimit, monthly_proof_limit: proofLimit }),
    },
  ).catch(() => {
    // Best-effort — don't fail the webhook over it.
  });
}

/** Returns the user's current subscription (joined with its plan), or null. */
export async function getActiveSubscription(
  userId: string,
): Promise<ActiveSubscription | null> {
  const res = await pool.query<ActiveSubscription>(
    `SELECT s.id, s.plan_id, p.name AS plan_name, s.status,
            s.current_period_end, s.stripe_customer_id, s.stripe_subscription_id,
            s.cancel_at_period_end,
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

/**
 * Schedules (or undoes) cancellation of the user's Stripe subscription at the
 * end of the current period / trial. Stripe keeps it active until then — no
 * further charge — so the user retains access until `current_period_end`.
 * Updates the local row optimistically so the UI reflects it without waiting
 * for the webhook. Returns false when there is no Stripe subscription to act on.
 */
export async function setCancelAtPeriodEnd(
  userId: string,
  cancel: boolean,
): Promise<boolean> {
  const sub = await getActiveSubscription(userId);
  if (!sub?.stripe_subscription_id) return false;

  await stripe().subscriptions.update(sub.stripe_subscription_id, {
    cancel_at_period_end: cancel,
  });

  await pool.query(
    `UPDATE subscriptions SET cancel_at_period_end = $2, updated_at = NOW()
     WHERE stripe_subscription_id = $1`,
    [sub.stripe_subscription_id, cancel],
  );
  return true;
}

/**
 * Immediately cancels the user's active Stripe subscription (used on account
 * deletion — billing must stop now, not at period end). Best-effort: a billing
 * hiccup must not block account erasure. Returns the canceled subscription id.
 */
export async function cancelStripeSubscriptionNow(userId: string): Promise<string | null> {
  const res = await pool.query<{ stripe_subscription_id: string | null }>(
    `SELECT stripe_subscription_id FROM subscriptions
     WHERE user_id = $1 AND stripe_subscription_id IS NOT NULL
       AND status IN ('active','trialing','past_due')
     ORDER BY updated_at DESC LIMIT 1`,
    [userId],
  );
  const subId = res.rows[0]?.stripe_subscription_id;
  if (!subId) return null;
  if (stripeConfigured()) {
    try {
      await stripe().subscriptions.cancel(subId);
    } catch {
      /* best-effort — don't block erasure on a billing hiccup */
    }
  }
  return subId;
}

/** Whether a subscription currently grants access (incl. canceled-but-not-expired). */
export function hasAccess(sub: ActiveSubscription | null): boolean {
  if (!sub) return false;
  if (sub.status === "active" || sub.status === "past_due") return true;
  // A trial grants access only until its end date (14-day trial on first purchase).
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
