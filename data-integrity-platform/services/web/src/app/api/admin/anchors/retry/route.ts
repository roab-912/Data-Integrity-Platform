import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi, errorToResponse } from "@/lib/route-helpers";
import { apiAdminFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Retries failed blockchain transactions (optionally for one layer). */
export async function POST(req: NextRequest) {
  const auth = await requireAdminApi();
  if ("response" in auth) return auth.response;

  const body = (await req.json().catch(() => ({}))) as { layer?: unknown };
  let query = "";
  if (body.layer === "l2" || body.layer === "l1") {
    query = `?layer=${body.layer}`;
  } else if (body.layer != null && body.layer !== "all") {
    return NextResponse.json({ error: "layer doit être 'l2', 'l1' ou 'all'" }, { status: 400 });
  }

  try {
    const data = await apiAdminFetch(`/api/v1/anchors/blockchain/retry${query}`, {
      method: "POST",
    });
    return NextResponse.json({ data });
  } catch (err) {
    return errorToResponse(err);
  }
}
