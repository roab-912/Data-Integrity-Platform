import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Liveness + DB connectivity probe for Docker healthcheck. */
export async function GET() {
  try {
    await pool.query("SELECT 1");
    return NextResponse.json({ data: { status: "ok", database: "connected" } });
  } catch {
    return NextResponse.json(
      { error: "Database connection failed" },
      { status: 503 },
    );
  }
}
