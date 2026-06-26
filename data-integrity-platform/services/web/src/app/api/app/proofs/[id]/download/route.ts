import { NextResponse } from "next/server";
import { getClientApiKey } from "@/lib/client-api";
import { getSessionUser } from "@/lib/session";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/**
 * Streams a ready proof file from the core API, authenticated with the user's
 * client key. The core enforces ownership (job.client_id must match the key).
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }

  const key = await getClientApiKey(user.id);
  if (!key) {
    return NextResponse.json({ error: "Aucune clé API" }, { status: 402 });
  }

  const { id } = await params;
  const upstream = await fetch(
    `${env.apiBaseUrl}/api/v1/proofs/jobs/${encodeURIComponent(id)}/download`,
    { headers: { "x-api-key": key }, cache: "no-store" },
  );

  if (!upstream.ok) {
    const body = await upstream.json().catch(() => ({ error: "Téléchargement impossible" }));
    return NextResponse.json(body, { status: upstream.status });
  }

  // The proof is a (binary) PDF — pass the bytes through untouched.
  const content = await upstream.arrayBuffer();
  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") || "application/pdf",
      "Content-Disposition":
        upstream.headers.get("content-disposition") ||
        `attachment; filename="proof_${id}.pdf"`,
    },
  });
}
