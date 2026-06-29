import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/session";
import { getPlan } from "@/lib/plans";
import { stripe, stripeConfigured } from "@/lib/stripe";
import { env } from "@/lib/env";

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

  const checkout = await stripe().checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    customer_email: user.email,
    client_reference_id: user.id,
    metadata,
    subscription_data: { metadata },
    success_url: `${env.appUrl}/app/billing?status=success`,
    cancel_url: `${env.appUrl}/pricing?status=cancel`,
  });

  return NextResponse.json({ data: { url: checkout.url } });
}
