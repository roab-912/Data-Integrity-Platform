import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi, errorToResponse } from "@/lib/route-helpers";
import { apiAdminFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Manually triggers an L2 or L1 anchoring run (admin action). */
export async function POST(req: NextRequest) {
  const auth = await requireAdminApi();
  if ("response" in auth) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { layer?: unknown };
  if (body.layer !== "l2" && body.layer !== "l1") {
    return NextResponse.json({ error: "layer doit être 'l2' ou 'l1'" }, { status: 400 });
  }

  try {
    const data = await apiAdminFetch(`/api/v1/anchors/${body.layer}/trigger`, {
      method: "POST",
    });
    return NextResponse.json({ data });
  } catch (err) {
    return errorToResponse(err);
  }
}
