import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/session";
import { getPlan } from "@/lib/plans";
import { activateSubscription } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

const schema = z.object({ plan_id: z.string().min(1) });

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
  if (plan.price_cents !== 0) {
    return NextResponse.json(
      { error: "Ce plan est payant — utilisez le paiement Stripe" },
      { status: 400 },
    );
  }

  await activateSubscription({
    userId: user.id,
    clientId: user.client_id,
    plan,
    status: "active",
  });

  return NextResponse.json({ data: { ok: true, redirect: "/app/billing" } });
}
