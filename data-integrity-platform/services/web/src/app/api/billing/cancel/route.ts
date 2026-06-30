import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/session";
import { setCancelAtPeriodEnd } from "@/lib/subscriptions";
import { stripeConfigured } from "@/lib/stripe";

export const dynamic = "force-dynamic";

const schema = z.object({
  // `false` resumes a previously-scheduled cancellation.
  cancel: z.boolean().optional().default(true),
});

/**
 * Cancels (or resumes) the user's subscription at the end of the current period
 * or trial. Access is retained until then and no further payment is taken.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  if (!stripeConfigured()) {
    return NextResponse.json({ error: "Le paiement n'est pas configuré" }, { status: 503 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const done = await setCancelAtPeriodEnd(user.id, parsed.data.cancel);
  if (!done) {
    return NextResponse.json({ error: "Aucun abonnement à résilier" }, { status: 400 });
  }

  return NextResponse.json({ data: { cancel_at_period_end: parsed.data.cancel } });
}
