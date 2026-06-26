import { cookies } from "next/headers";
import { pool } from "./db";
import { env } from "./env";
import type { User } from "./users";

const COOKIE_NAME = "dip_session";

/**
 * Session timeouts (OWASP Session Management — idle + absolute).
 *
 * - IDLE_TTL: inactivity timeout. `expires_at` is slid forward on each
 *   authenticated request; if the user is inactive longer than this, the
 *   session expires server-side.
 * - ABSOLUTE_TTL: hard cap on a session's lifetime from creation, regardless
 *   of activity. Computed from `sessions.created_at` so no schema change is
 *   needed; the sliding `expires_at` is always clamped to this ceiling.
 * - SLIDE_THRESHOLD: throttle so we only write a new `expires_at` at most once
 *   per this window, avoiding a DB write on every page render.
 */
const IDLE_TTL = "30 minutes";
const ABSOLUTE_TTL = "7 days";
const SLIDE_THRESHOLD = "1 minute";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates a DB-backed session and sets the httpOnly session cookie. */
export async function createSession(userId: string): Promise<void> {
  // Data minimization: drop expired sessions (cheap, indexed) so we don't
  // retain authentication records past their useful life.
  await pool.query("DELETE FROM sessions WHERE expires_at < NOW()");

  const res = await pool.query<{ id: string; cookie_expires: Date }>(
    `INSERT INTO sessions (user_id, expires_at)
     VALUES ($1, NOW() + interval '${IDLE_TTL}')
     RETURNING id, (created_at + interval '${ABSOLUTE_TTL}') AS cookie_expires`,
    [userId],
  );
  const { id, cookie_expires } = res.rows[0];

  const store = await cookies();
  // The cookie lives until the absolute cap; the idle timeout is enforced
  // server-side via `expires_at` (the authoritative source of truth).
  store.set(COOKIE_NAME, id, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    expires: new Date(cookie_expires),
    path: "/",
  });
}

/** Returns the authenticated user for the current request, or null. */
export async function getSessionUser(): Promise<User | null> {
  const store = await cookies();
  const sid = store.get(COOKIE_NAME)?.value;
  if (!sid || !UUID_RE.test(sid)) return null;

  // Valid only while within BOTH the idle window (expires_at) and the absolute
  // cap (created_at + ABSOLUTE_TTL).
  const res = await pool.query<User>(
    `SELECT u.id, u.email, u.role, u.client_id, u.workspace
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1
       AND s.expires_at > NOW()
       AND s.created_at + interval '${ABSOLUTE_TTL}' > NOW()
       AND u.deleted_at IS NULL`,
    [sid],
  );
  const user = res.rows[0] ?? null;
  if (!user) return null;

  // Sliding idle window: extend expires_at (clamped to the absolute cap), but
  // throttled so we write at most once per SLIDE_THRESHOLD.
  await pool.query(
    `UPDATE sessions
     SET expires_at = LEAST(NOW() + interval '${IDLE_TTL}', created_at + interval '${ABSOLUTE_TTL}')
     WHERE id = $1
       AND expires_at > NOW()
       AND expires_at < NOW() + interval '${IDLE_TTL}' - interval '${SLIDE_THRESHOLD}'`,
    [sid],
  );

  return user;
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
