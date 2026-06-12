import { NextResponse } from "next/server";
import { getSessionUser } from "./session";
import { NoApiKeyError } from "./client-api";
import type { User } from "./users";
import type { ApiError } from "./api";

/** Resolves the session user or returns a 401 response. */
export async function requireUserApi(): Promise<
  { user: User } | { response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Non authentifié" }, { status: 401 }) };
  }
  return { user };
}

/** Resolves the session user and enforces the admin role, or returns 401/403. */
export async function requireAdminApi(): Promise<
  { user: User } | { response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Non authentifié" }, { status: 401 }) };
  }
  if (user.role !== "admin") {
    return { response: NextResponse.json({ error: "Accès admin requis" }, { status: 403 }) };
  }
  return { user };
}

/** Maps known errors (core ApiError, NoApiKeyError) to a JSON response. */
export function errorToResponse(err: unknown): NextResponse {
  if (err instanceof NoApiKeyError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  const apiErr = err as ApiError;
  if (apiErr && typeof apiErr.status === "number" && apiErr.message) {
    return NextResponse.json({ error: apiErr.message }, { status: apiErr.status });
  }
  throw err; // genuinely unexpected — let Next return 500
}
