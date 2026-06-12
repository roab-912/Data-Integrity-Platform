import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getEmailVerifiedAt } from "@/lib/users";
import { issueEmailVerification } from "@/lib/email-verification";

export const dynamic = "force-dynamic";

/** Re-sends a verification link for the current (unverified) e-mail. */
export async function POST() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const verifiedAt = await getEmailVerifiedAt(session.id);
  if (verifiedAt) {
    return NextResponse.json({ data: { ok: true, already_verified: true } });
  }

  await issueEmailVerification(session.id, session.email).catch(() => {});
  return NextResponse.json({ data: { ok: true } });
}
