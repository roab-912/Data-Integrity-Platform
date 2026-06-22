import { NextRequest, NextResponse } from "next/server";
import { getClientApiKey } from "@/lib/client-api";
import { requireUserApi } from "@/lib/route-helpers";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * "Try it" proxy for the in-app API explorer. Forwards a request to the core API
 * using the signed-in user's own client key (injected server-side, never exposed
 * to the browser). Permissions are still enforced by the core API on that key.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const key = await getClientApiKey(auth.user.id);
  if (!key) {
    return NextResponse.json(
      { error: "Aucune clé API — souscrivez un plan pour utiliser l'API" },
      { status: 402 },
    );
  }

  const { method, path, body } = (await req.json().catch(() => ({}))) as {
    method?: string;
    path?: string;
    body?: unknown;
  };

  if (typeof path !== "string" || !path.startsWith("/api/v1/") || path.includes("..")) {
    return NextResponse.json({ error: "Chemin invalide" }, { status: 400 });
  }
  const m = (typeof method === "string" ? method : "GET").toUpperCase();
  if (!["GET", "POST"].includes(m)) {
    return NextResponse.json({ error: "Méthode non autorisée ici (GET/POST)" }, { status: 400 });
  }

  const headers: Record<string, string> = { "x-api-key": key };
  let payload: string | undefined;
  if (m === "POST" && body !== undefined && body !== null && body !== "") {
    headers["Content-Type"] = "application/json";
    payload = typeof body === "string" ? body : JSON.stringify(body);
  }

  try {
    const upstream = await fetch(`${env.apiBaseUrl}${path}`, {
      method: m,
      headers,
      body: payload,
      cache: "no-store",
    });
    const text = await upstream.text();
    let parsed: unknown = text;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      /* non-JSON (e.g. a file) — return raw text */
    }
    return NextResponse.json({
      data: { status: upstream.status, ok: upstream.ok, body: parsed },
    });
  } catch {
    return NextResponse.json({ error: "Service API indisponible" }, { status: 503 });
  }
}
