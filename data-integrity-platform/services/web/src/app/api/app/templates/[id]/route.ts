import { NextResponse } from "next/server";
import { requireUserApi } from "@/lib/route-helpers";
import { requireEntitlement } from "@/lib/entitlements";
import { deleteUserTemplate } from "@/lib/templates-db";

export const dynamic = "force-dynamic";

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;
  const denied = await requireEntitlement(auth.user, "templates");
  if (denied) return denied;

  const { id } = await params;
  const removed = await deleteUserTemplate(auth.user.id, id);
  if (!removed) {
    return NextResponse.json({ error: "Modèle introuvable" }, { status: 404 });
  }
  return NextResponse.json({ data: { id } });
}
