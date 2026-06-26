import { pool } from "./db";
import { apiAdminFetch } from "./api";
import { stripe, stripeConfigured } from "./stripe";
import { getActiveSubscription } from "./subscriptions";
import { getUsage, getProofUsage } from "./usage";
import type { User } from "./users";

/** Thrown when an admin tries to self-delete (would risk an admin-less platform). */
export class AdminCannotDeleteError extends Error {
  constructor() {
    super("ADMIN_CANNOT_DELETE");
    this.name = "AdminCannotDeleteError";
  }
}

/**
 * Builds a structured export of everything we hold on a user (RGPD art. 15 &
 * 20 — droit d'accès et portabilité): profile, subscription, usage, their
 * entries (incl. payloads they submitted) and proof requests.
 */
export async function exportAccountData(user: User): Promise<Record<string, unknown>> {
  const [profileRes, entriesRes, proofsRes, sub, usage, proofUsage] = await Promise.all([
    pool.query<{ email: string; role: string; client_id: string; created_at: Date }>(
      "SELECT email, role, client_id, created_at FROM users WHERE id = $1",
      [user.id],
    ),
    pool.query(
      `SELECT id, client_sequence_number AS numero, status, tags, data_hash, payload, created_at
       FROM entries WHERE client_id = $1 ORDER BY client_sequence_number ASC`,
      [user.client_id],
    ),
    pool.query(
      `SELECT id, status, entries_count, filters, created_at, completed_at
       FROM proof_jobs WHERE client_id = $1 ORDER BY created_at DESC`,
      [user.client_id],
    ),
    getActiveSubscription(user.id),
    getUsage(user.client_id),
    getProofUsage(user.client_id),
  ]);

  const profile = profileRes.rows[0];

  return {
    export_generated_at: new Date().toISOString(),
    notice:
      "Export de vos données personnelles (RGPD art. 15 & 20). Les empreintes (data_hash) sont des engagements cryptographiques conservés pour l'intégrité.",
    profile: profile
      ? {
          email: profile.email,
          role: profile.role,
          client_id: profile.client_id,
          created_at: profile.created_at,
        }
      : null,
    subscription: sub
      ? {
          plan: sub.plan_name,
          status: sub.status,
          current_period_end: sub.current_period_end,
          monthly_write_limit: sub.monthly_write_limit,
          monthly_proof_limit: sub.monthly_proof_limit,
        }
      : null,
    usage_this_month: {
      writes: usage,
      proofs: proofUsage,
    },
    entries: entriesRes.rows,
    proof_requests: proofsRes.rows,
  };
}

/**
 * Erases a user's account (right-to-be-forgotten):
 *   - core integrity: scrub cleartext entries (hashes kept), delete proofs + files, revoke API key
 *   - billing: best-effort Stripe cancellation
 *   - SaaS: anonymize the user row, drop credentials/sessions, cancel subscription
 *
 * Admins are refused — keeping at least one administrator avoids locking the
 * platform out of its own back-office.
 */
export async function deleteAccount(user: User): Promise<void> {
  if (user.role === "admin") {
    throw new AdminCannotDeleteError();
  }

  // 1. Core-side erasure (entries scrub + proofs + files + API key revocation).
  await apiAdminFetch("/api/v1/admin/erase-client", {
    method: "POST",
    body: JSON.stringify({ client_id: user.client_id }),
  });

  // 2. Best-effort Stripe cancellation so a dead account isn't billed further.
  if (stripeConfigured()) {
    const sub = await pool.query<{ stripe_subscription_id: string | null }>(
      `SELECT stripe_subscription_id FROM subscriptions
       WHERE user_id = $1 AND stripe_subscription_id IS NOT NULL
         AND status IN ('active','trialing','past_due')
       ORDER BY updated_at DESC LIMIT 1`,
      [user.id],
    );
    const subId = sub.rows[0]?.stripe_subscription_id;
    if (subId) {
      try {
        await stripe().subscriptions.cancel(subId);
      } catch {
        /* best-effort — don't block erasure on a billing hiccup */
      }
    }
  }

  // 3. SaaS-side anonymization — keep a trace but make the account unusable and
  //    free the original email for reuse.
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM user_api_credentials WHERE user_id = $1", [user.id]);
    await client.query("DELETE FROM sessions WHERE user_id = $1", [user.id]);
    await client.query(
      `UPDATE subscriptions SET status = 'canceled', updated_at = NOW()
       WHERE user_id = $1 AND status IN ('active','trialing','past_due')`,
      [user.id],
    );
    await client.query(
      `UPDATE users
       SET email = 'deleted-' || id || '@anonymized.invalid',
           password_hash = 'account-deleted',
           deleted_at = NOW()
       WHERE id = $1`,
      [user.id],
    );
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
