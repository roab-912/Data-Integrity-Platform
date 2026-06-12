import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi, errorToResponse } from "@/lib/route-helpers";
import { getUserClientId } from "@/lib/admin";
import { apiAdminFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Adjusts a user's monthly write limit on the core API (admin action). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireAdminApi();
  if ("response" in auth) return auth.response;

  const { userId } = await params;
  if (!UUID_RE.test(userId)) {
    return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as { monthly_write_limit?: unknown };
  const limit = Number(body.monthly_write_limit);
  if (!Number.isInteger(limit) || limit < 1) {
    return NextResponse.json(
      { error: "monthly_write_limit doit être un entier ≥ 1" },
      { status: 400 },
    );
  }

  const clientId = await getUserClientId(userId);
  if (!clientId) {
    return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });
  }

  try {
    await apiAdminFetch(`/api/v1/api-keys/${encodeURIComponent(clientId)}`, {
      method: "PATCH",
      body: JSON.stringify({ monthly_write_limit: limit }),
    });
    return NextResponse.json({ data: { monthly_write_limit: limit } });
  } catch (err) {
    return errorToResponse(err);
  }
}
