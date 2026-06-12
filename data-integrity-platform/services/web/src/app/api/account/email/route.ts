import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getUserByEmail, updateUserEmail, EmailTakenError } from "@/lib/users";
import { verifyPassword } from "@/lib/password";
import { issueEmailVerification } from "@/lib/email-verification";
import { changeEmailSchema, formatZodError } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** Self-service e-mail change (RGPD art. 16). Requires the current password. */
export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = changeEmailSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const record = await getUserByEmail(session.email);
  if (!record) {
    return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });
  }

  const ok = await verifyPassword(parsed.data.password, record.password_hash);
  if (!ok) {
    return NextResponse.json({ error: "Mot de passe incorrect" }, { status: 403 });
  }

  if (parsed.data.new_email === record.email.toLowerCase()) {
    return NextResponse.json({ error: "Cette adresse est déjà la vôtre." }, { status: 400 });
  }

  try {
    await updateUserEmail(record.id, parsed.data.new_email);
  } catch (err) {
    if (err instanceof EmailTakenError) {
      return NextResponse.json({ error: "Cette adresse est déjà utilisée." }, { status: 409 });
    }
    throw err;
  }

  await issueEmailVerification(record.id, parsed.data.new_email).catch(() => {});
  return NextResponse.json({ data: { ok: true } });
}
