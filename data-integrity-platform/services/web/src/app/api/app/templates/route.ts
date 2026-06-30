import { NextRequest, NextResponse } from "next/server";
import { requireUserApi } from "@/lib/route-helpers";
import { requireEntitlement } from "@/lib/entitlements";
import { formatZodError } from "@/lib/validation";
import { templateSchema } from "@/lib/templates";
import { listUserTemplates, createUserTemplate } from "@/lib/templates-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;
  const denied = await requireEntitlement(auth.user, "templates");
  if (denied) return denied;

  const templates = await listUserTemplates(auth.user.id);
  return NextResponse.json({ data: { templates } });
}

export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;
  // Creating custom templates is reserved for Pro & above.
  const denied = await requireEntitlement(auth.user, "customTemplates");
  if (denied) return denied;

  const parsed = templateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  const template = await createUserTemplate(auth.user.id, parsed.data);
  return NextResponse.json({ data: { template } }, { status: 201 });
}
