import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { userApiFetch, type ProofJob } from "@/lib/client-api";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { formatZodError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const schema = z
  .object({
    from: z.string().optional(),
    to: z.string().optional(),
    tags: z.array(z.string().min(1)).optional(),
    tags_mode: z.enum(["and", "or"]).optional(),
  })
  .refine(
    (d) => d.from || d.to || (d.tags && d.tags.length > 0),
    "Au moins un filtre est requis (période ou tags)",
  );

export async function POST(req: NextRequest) {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: formatZodError(parsed.error) }, { status: 400 });
  }

  try {
    // client_id is implied by the client key; core uses it for non-admin callers.
    const job = await userApiFetch<ProofJob>(auth.user.id, "/api/v1/proofs/generate", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });
    return NextResponse.json({ data: job }, { status: 201 });
  } catch (err) {
    return errorToResponse(err);
  }
}
