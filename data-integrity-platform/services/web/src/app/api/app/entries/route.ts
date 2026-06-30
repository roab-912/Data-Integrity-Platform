import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { userApiFetch, type Entry, type ListEntriesResult } from "@/lib/client-api";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { formatZodError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const VALID_STATUS = new Set(["pending", "anchored_l2", "anchored_l1"]);

/** Paginated listing for the in-app "Mes documents" page — newest first, with
 *  cursor pagination so it scales to thousands of entries. */
export async function GET(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const sp = req.nextUrl.searchParams;
  const qs = new URLSearchParams({ order: "desc", limit: "50" });
  const status = sp.get("status");
  if (status && VALID_STATUS.has(status)) qs.set("status", status);
  const cursor = sp.get("cursor");
  if (cursor && /^\d+$/.test(cursor)) qs.set("cursor", cursor);

  try {
    const result = await userApiFetch<ListEntriesResult>(
      auth.user.id,
      `/api/v1/entries?${qs.toString()}`,
    );
    return NextResponse.json({ data: result });
  } catch (err) {
    return errorToResponse(err);
  }
}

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
