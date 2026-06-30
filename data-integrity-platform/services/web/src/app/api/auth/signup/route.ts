import { NextRequest, NextResponse } from "next/server";
import { createUser, EmailTakenError } from "@/lib/users";
import { createSession } from "@/lib/session";
import { issueEmailVerification } from "@/lib/email-verification";
import { signupSchema, formatZodError } from "@/lib/validation";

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

    // No subscription is created at signup. The 14-day free trial is attached to
    // the FIRST subscription the user purchases (see api/billing/checkout), so
    // the trial clock starts when they pick a plan — not at account creation.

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
