import { NextResponse } from "next/server";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { exportAccountData } from "@/lib/account";

export const dynamic = "force-dynamic";

/** Data access & portability (RGPD art. 15 & 20): download everything we hold. */
export async function GET() {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  try {
    const data = await exportAccountData(auth.user);
    return new NextResponse(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mes-donnees-${auth.user.client_id}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return errorToResponse(err);
  }
}
