import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { userApiFetch, type Entry } from "@/lib/client-api";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { formatZodError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z.object({
  payload: z.record(z.unknown()),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
});

export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    const entry = await userApiFetch<Entry>(auth.user.id, "/api/v1/entries", {
      method: "POST",
      body: JSON.stringify({
        client_id: auth.user.client_id,
        payload: parsed.data.payload,
        tags: parsed.data.tags,
      }),
    });
    return NextResponse.json({ data: entry }, { status: 201 });
  } catch (err) {
    return errorToResponse(err);
  }
}
