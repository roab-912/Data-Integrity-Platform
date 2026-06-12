import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";
import { getClientApiKey, rotateClientApiKey } from "@/lib/client-api";

export const dynamic = "force-dynamic";

/** Rotates the user's client API key and returns the new value (shown once). */
export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const existing = await getClientApiKey(user.id);
  if (!existing) {
    return NextResponse.json(
      { error: "Aucune clé API à renouveler — souscrivez un plan" },
      { status: 402 },
    );
  }

  const newKey = await rotateClientApiKey(user.id, user.client_id);
  return NextResponse.json({ data: { api_key: newKey } });
}
