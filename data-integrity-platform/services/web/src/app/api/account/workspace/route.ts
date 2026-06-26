import { NextRequest, NextResponse } from "next/server";
import { requireUserApi } from "@/lib/route-helpers";
import { setUserWorkspace } from "@/lib/users";
import { isWorkspace } from "@/lib/templates";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const body = await req.json().catch(() => null);
  const workspace = (body as { workspace?: unknown } | null)?.workspace;
  if (!isWorkspace(workspace)) {
    return NextResponse.json({ error: "Espace de travail invalide" }, { status: 400 });
  }

  await setUserWorkspace(auth.user.id, workspace);
  return NextResponse.json({ data: { workspace } });
}
