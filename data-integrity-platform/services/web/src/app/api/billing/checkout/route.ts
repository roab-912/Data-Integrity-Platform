import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/session";
import { getPlan } from "@/lib/plans";
import {
  hasEverSubscribed,
  getActiveSubscription,
  activateSubscription,
  hasAccess,
  mapStripeStatus,
  stripePeriodEndUnix,
} from "@/lib/subscriptions";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { env } from "@/lib/env";

/** Free-trial length granted on a user's first paid subscription. */
const TRIAL_DAYS = 14;

export const dynamic = "force-dynamic";

const schema = z.object({
  plan_id: z.string().min(1),
  billing: z.enum(["monthly", "annual"]).optional().default("monthly"),
});

export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "plan_id requis" }, { status: 400 });
  }

  const plan = await getPlan(parsed.data.plan_id);
  if (!plan || !plan.is_active) {
    return NextResponse.json({ error: "Plan introuvable" }, { status: 404 });
  }
  if (plan.features?.contact === true) {
    return NextResponse.json(
      { error: "Ce plan est sur devis — contactez-nous" },
      { status: 400 },
    );
  }
  const billing = parsed.data.billing;
  const priceId = billing === "annual" ? plan.stripe_price_id_annual : plan.stripe_price_id;
  if (!stripeConfigured() || !priceId) {
    return NextResponse.json(
      { error: "Le paiement n'est pas encore configuré pour ce plan" },
      { status: 503 },
    );
  }

  const metadata = {
    user_id: user.id,
    plan_id: plan.id,
    client_id: user.client_id,
  };

  // ── Plan change ──────────────────────────────────────────────────────────
  // If the user already has a LIVE Stripe subscription, switch its plan IN PLACE
  // instead of opening a second Checkout. This keeps exactly one subscription so
  // Stripe and the SaaS never diverge (and avoids double billing). Changing plan
  // ends any running trial immediately — you start paying for the new plan now.
  const current = await getActiveSubscription(user.id);
  if (current?.stripe_subscription_id && hasAccess(current) && current.status !== "canceled") {
    if (current.plan_id === plan.id) {
      return NextResponse.json({ error: "C'est déjà votre offre actuelle." }, { status: 400 });
    }
    const sc = stripe();
    const sub = await sc.subscriptions.retrieve(current.stripe_subscription_id);
    const itemId = sub.items.data[0]?.id;
    if (!itemId) {
      return NextResponse.json({ error: "Abonnement Stripe introuvable" }, { status: 500 });
    }
    const updated = await sc.subscriptions.update(current.stripe_subscription_id, {
      items: [{ id: itemId, price: priceId }],
      proration_behavior: "create_prorations",
      // End the trial on plan change → immediate switch to the paid new plan.
      ...(sub.status === "trialing" ? { trial_end: "now" as const } : {}),
      metadata,
    });

    // Sync locally right away so the UI reflects the change without waiting for
    // the webhook (which will also arrive and converge to the same state).
    const periodEnd = stripePeriodEndUnix(updated);
    await activateSubscription({
      userId: user.id,
      clientId: user.client_id,
      plan,
      status: mapStripeStatus(updated.status),
      stripeCustomerId:
        typeof updated.customer === "string" ? updated.customer : updated.customer.id,
      stripeSubscriptionId: updated.id,
      currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
      cancelAtPeriodEnd: updated.cancel_at_period_end ?? false,
    });

    return NextResponse.json({ data: { url: `${env.appUrl}/app/billing?status=updated` } });
  }

  // ── First subscription ───────────────────────────────────────────────────
  // The 14-day free trial is granted only on the user's FIRST subscription.
  // During the trial Stripe takes no payment, so cancelling before it ends costs
  // nothing ("remboursement complet"). The trial clock starts now (at purchase).
  const eligibleForTrial = !(await hasEverSubscribed(user.id));

  const checkout = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: user.email,
    client_reference_id: user.id,
    metadata,
    subscription_data: {
      metadata,
      ...(eligibleForTrial ? { trial_period_days: TRIAL_DAYS } : {}),
    },
    success_url: `${env.appUrl}/app/billing?status=success`,
    cancel_url: `${env.appUrl}/pricing?status=cancel`,
  });

  return NextResponse.json({ data: { url: checkout.url } });
}
