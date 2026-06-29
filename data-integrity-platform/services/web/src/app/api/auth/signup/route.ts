import { NextRequest, NextResponse } from "next/server";
import { createUser, EmailTakenError } from "@/lib/users";
import { createSession } from "@/lib/session";
import { issueEmailVerification } from "@/lib/email-verification";
import { signupSchema, formatZodError } from "@/lib/validation";
import { getPlan } from "@/lib/plans";
import { activateSubscription } from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const user = await createUser(parsed.data.email, parsed.data.password, parsed.data.workspace);
    await createSession(user.id);

    // Start a 14-day trial of the Starter plan so the account is immediately
    // usable (provisions an API key + a `trialing` subscription that expires).
    // Best-effort: if the core API is momentarily unavailable, the user can
    // still pick a plan later from billing.
    try {
      const starter = await getPlan("starter");
      if (starter && starter.is_active) {
        const trialEnd = new Date(Date.now() + 14 * 24 * 3600 * 1000);
        await activateSubscription({
          userId: user.id,
          clientId: user.client_id,
          plan: starter,
          status: "trialing",
          currentPeriodEnd: trialEnd,
        });
      }
    } catch {
      // non-blocking
    }

    // Fire off an e-mail verification link (best-effort, non-blocking).
    await issueEmailVerification(user.id, user.email).catch(() => {});
    return NextResponse.json({ data: { user } }, { status: 201 });
  } catch (err) {
    if (err instanceof EmailTakenError) {
      return NextResponse.json(
        { error: "Un compte existe déjà avec cette adresse email" },
        { status: 409 },
      );
    }
    throw err;
  }
}
