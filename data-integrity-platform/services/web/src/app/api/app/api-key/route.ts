import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getClientApiKey } from "@/lib/client-api";

export const dynamic = "force-dynamic";

/** Reveals the user's current client API key (decrypted). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const key = await getClientApiKey(user.id);
  if (!key) {
    return NextResponse.json(
      { error: "Aucune clé API — souscrivez un plan" },
      { status: 402 },
    );
  }

  return NextResponse.json({ data: { api_key: key } });
}
