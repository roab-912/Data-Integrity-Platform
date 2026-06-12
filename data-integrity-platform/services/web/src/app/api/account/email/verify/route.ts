import { NextRequest, NextResponse } from "next/server";
import { confirmEmailVerification } from "@/lib/email-verification";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

/** Confirms an e-mail verification token (opened from the e-mail link). */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") ?? "";
  const ok = await confirmEmailVerification(token);

  // Redirect to the canonical app URL (avoids Host-header / bind-address quirks).
  const dest = new URL("/verify-email", env.appUrl);
  dest.searchParams.set("status", ok ? "ok" : "invalid");
  return NextResponse.redirect(dest);
}
