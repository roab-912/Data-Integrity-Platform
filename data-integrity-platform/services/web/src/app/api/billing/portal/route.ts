import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getActiveSubscription } from "@/lib/subscriptions";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  if (!stripeConfigured()) {
    return NextResponse.json(
      { error: "Le paiement n'est pas configuré" },
      { status: 503 },
    );
  }

  const sub = await getActiveSubscription(user.id);
  if (!sub?.stripe_customer_id) {
    return NextResponse.json(
      { error: "Aucun abonnement payant à gérer" },
      { status: 400 },
    );
  }

  const session = await stripe().billingPortal.sessions.create({
    customer: sub.stripe_customer_id,
    return_url: `${env.appUrl}/app/billing`,
  });

  return NextResponse.json({ data: { url: session.url } });
}
