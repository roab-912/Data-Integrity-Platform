import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Public proxy to the core API's public verification endpoint.
 * No authentication — anyone can verify a proof. Accepts either a multipart
 * upload (proof `file` + optional `original` file to match) or a raw JSON proof,
 * and forwards it to the core API as-is.
 */
export async function POST(req: NextRequest) {
  const contentType = req.headers.get("content-type") || "";

  let init: RequestInit;
  if (contentType.includes("multipart/form-data")) {
    const form = await req.formData();
    const fwd = new FormData();
    const file = form.get("file");
    if (file instanceof File && file.size > 0) fwd.set("file", file, file.name);
    const original = form.get("original");
    if (original instanceof File && original.size > 0) fwd.set("original", original, original.name);
    // Large originals are hashed in the browser: forward only the empreinte.
    for (const field of ["original_hash", "original_algo", "original_name"]) {
      const v = form.get(field);
      if (typeof v === "string" && v) fwd.set(field, v);
    }
    if (!fwd.has("file")) {
      return NextResponse.json({ error: "Aucun fichier de preuve" }, { status: 400 });
    }
    // No explicit Content-Type — fetch sets the multipart boundary.
    init = { method: "POST", body: fwd, cache: "no-store" };
  } else {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
    }
    init = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    };
  }

  try {
    const upstream = await fetch(`${env.apiBaseUrl}/api/v1/verify`, init);
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: "Service de vérification indisponible" },
      { status: 503 },
    );
  }
}
