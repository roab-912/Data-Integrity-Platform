import { NextRequest, NextResponse } from "next/server";
import { getClientApiKey } from "@/lib/client-api";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

// Anchors a file by hash. The browser uploads the file here; we forward it to
// the core API on the user's behalf. Neither this BFF nor the API stores the
// file — only its hash is anchored.
export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const key = await getClientApiKey(auth.user.id);
  if (!key) {
    return NextResponse.json(
      { error: "Aucun abonnement actif — souscrivez un plan pour écrire des données" },
      { status: 402 },
    );
  }

  const incoming = await req.formData();
  const file = incoming.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Aucun fichier fourni" }, { status: 400 });
  }

  const forward = new FormData();
  forward.set("file", file, file.name);
  forward.set("client_id", auth.user.client_id ?? "");
  const tags = incoming.get("tags");
  if (typeof tags === "string" && tags.trim()) forward.set("tags", tags);

  try {
    const res = await fetch(`${env.apiBaseUrl}/api/v1/entries/file`, {
      method: "POST",
      cache: "no-store",
      headers: { "x-api-key": key },
      body: forward,
    });
    const text = await res.text();
    const body = text ? JSON.parse(text) : {};
    if (!res.ok) {
      return NextResponse.json(
        { error: (body as { error?: string }).error || `API error ${res.status}` },
        { status: res.status },
      );
    }
    return NextResponse.json({ data: (body as { data: unknown }).data }, { status: 201 });
  } catch (err) {
    return errorToResponse(err);
  }
}
