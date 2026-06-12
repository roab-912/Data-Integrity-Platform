import { cookies } from "next/headers";
import { pool } from "./db";
import { env } from "./env";
import type { User } from "./users";

const COOKIE_NAME = "dip_session";
const SESSION_TTL = "30 days";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates a DB-backed session and sets the httpOnly session cookie. */
export async function createSession(userId: string): Promise<void> {
  // Data minimization: drop expired sessions (cheap, indexed) so we don't
  // retain authentication records past their useful life.
  await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");

  const res = await pool.query<{ id: string; expires_at: Date }>(
    `INSERT INTO sessions (user_id, expires_at)
     VALUES ($1, NOW() + interval '${SESSION_TTL}')
     RETURNING id, expires_at`,
    [userId],
  );
  const { id, expires_at } = res.rows[0];

  const store = await cookies();
  store.set(COOKIE_NAME, id, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    expires: new Date(expires_at),
    path: "/",
  });
}

/** Returns the authenticated user for the current request, or null. */
export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  const sid = store.get(COOKIE_NAME)?.value;
  if (!sid || !UUID_RE.test(sid)) return null;

  const res = await pool.query<User>(
    `SELECT u.id, u.email, u.role, u.client_id
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > NOW() AND u.deleted_at IS NULL`,
    [sid],
  );
  return res.rows[0] ?? null;
}

/** Deletes the current session (DB + cookie). */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const sid = store.get(COOKIE_NAME)?.value;
  if (sid && UUID_RE.test(sid)) {
    await pool.query("DELETE FROM sessions WHERE id = $1", [sid]);
  }
  store.delete(COOKIE_NAME);
}
