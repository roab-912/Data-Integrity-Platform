import { NextRequest, NextResponse } from "next/server";
import { getUserByEmail } from "@/lib/users";
import { verifyPassword } from "@/lib/password";
import { createSession } from "@/lib/session";
import { credentialsSchema, formatZodError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = credentialsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const record = await getUserByEmail(parsed.data.email);
  // Same generic message whether the email is unknown or the password is wrong.
  const invalid = NextResponse.json(
    { error: "Email ou mot de passe incorrect" },
    { status: 401 },
  );

  if (!record) {
    // Still run a hash to reduce timing side-channel on account existence.
    await verifyPassword(parsed.data.password, "scrypt$00$00");
    return invalid;
  }

  const ok = await verifyPassword(parsed.data.password, record.password_hash);
  if (!ok) return invalid;

  await createSession(record.id);
  const { password_hash: _omit, ...user } = record;
  return NextResponse.json({ data: { user } });
}
