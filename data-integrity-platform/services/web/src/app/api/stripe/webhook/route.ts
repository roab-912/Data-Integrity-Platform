import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { requireEnv } from "@/lib/env";
import { pool } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import {
  activateSubscription,
  cancelSubscription,
  planIdForStripePrice,
  type SubscriptionStatus,
} from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

const FREE_LIMIT_FALLBACK = 100;
const FREE_PROOF_LIMIT_FALLBACK = 1;

function mapStatus(s: Stripe.Subscription.Status): SubscriptionStatus {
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

/** Marks an event processed; returns false if it was already handled. */
async function claimEvent(id: string, type: string): Promise<boolean> {
  const res = await pool.query(
    `INSERT INTO stripe_events (id, type) VALUES ($1, $2)
     ON CONFLICT (id) DO NOTHING RETURNING id`,
    [id, type],
  );
  return (res.rowCount ?? 0) > 0;
}

async function handleSubscription(sub: Stripe.Subscription): Promise<void> {
  const meta = sub.metadata || {};
  const userId = meta.user_id;
  const clientId = meta.client_id;

  // Resolve the plan from metadata, falling back to the line item's price.
  let planId: string | undefined = meta.plan_id;
  if (!planId) {
    const priceId = sub.items.data[0]?.price.id;
    if (priceId) planId = (await planIdForStripePrice(priceId)) ?? undefined;
  }
  if (!userId || !clientId || !planId) return;

  const plan = await getPlan(planId);
  if (!plan) return;

  const periodEnd = (sub as unknown as { current_period_end?: number })
    .current_period_end;

  await activateSubscription({
    userId,
    clientId,
    plan,
    status: mapStatus(sub.status),
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
  });
}

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  if (!sig) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const rawBody = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(
      rawBody,
      sig,
      requireEnv("STRIPE_WEBHOOK_SECRET"),
    );
  } catch (err) {
    return NextResponse.json(
      { error: `Webhook signature verification failed: ${(err as Error).message}` },
      { status: 400 },
    );
  }

  // Idempotency — skip events we've already processed.
  const fresh = await claimEvent(event.id, event.type);
  if (!fresh) {
    return NextResponse.json({ data: { received: true, duplicate: true } });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.subscription) {
        const subId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription.id;
        const sub = await stripe().subscriptions.retrieve(subId);
        // Carry the checkout metadata onto the subscription object if absent.
        sub.metadata = { ...(session.metadata || {}), ...(sub.metadata || {}) };
        await handleSubscription(sub);
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated": {
      await handleSubscription(event.data.object as Stripe.Subscription);
      break;
    }
    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const freePlan = await getPlan("free");
      await cancelSubscription(
        sub.id,
        freePlan?.monthly_write_limit ?? FREE_LIMIT_FALLBACK,
        freePlan?.monthly_proof_limit ?? FREE_PROOF_LIMIT_FALLBACK,
      );
      break;
    }
    default:
      // Unhandled event types are acknowledged without action.
      break;
  }

  return NextResponse.json({ data: { received: true } });
}
