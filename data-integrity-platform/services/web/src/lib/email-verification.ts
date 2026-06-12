import { pool } from "./db";
import { env } from "./env";
import { sendEmail } from "./mailer";

const TOKEN_TTL = "1 day";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Issues a single-use verification token for `email` and e-mails the
 * confirmation link. Any previous token for the user is invalidated, and
 * expired tokens are purged (data minimization).
 */
export async function issueEmailVerification(userId: string, email: string): Promise<void> {
  await pool.query("DELETE FROM email_verifications WHERE user_id = $1 OR expires_at < NOW()", [userId]);

  const res = await pool.query<{ token: string }>(
    `INSERT INTO email_verifications (user_id, email, expires_at)
     VALUES ($1, $2, NOW() + interval '${TOKEN_TTL}')
     RETURNING token`,
    [userId, email],
  );

  const link = `${env.appUrl}/api/account/email/verify?token=${res.rows[0].token}`;
  await sendEmail(
    email,
    "Vérifiez votre adresse e-mail",
    `Confirmez votre adresse e-mail en ouvrant ce lien : ${link}\n\nCe lien expire dans 24 heures.`,
  );
}

/**
 * Consumes a token and marks the e-mail verified — only if the token is still
 * valid and the address still matches the user's current e-mail. Returns true
 * on success.
 */
export async function confirmEmailVerification(token: string): Promise<boolean> {
  if (!UUID_RE.test(token)) return false;

  const res = await pool.query<{ user_id: string; email: string }>(
    `DELETE FROM email_verifications
     WHERE token = $1 AND expires_at > NOW()
     RETURNING user_id, email`,
    [token],
  );
  const row = res.rows[0];
  if (!row) return false;

  const upd = await pool.query(
    `UPDATE users SET email_verified_at = NOW()
     WHERE id = $1 AND email = $2 AND deleted_at IS NULL`,
    [row.user_id, row.email],
  );
  return (upd.rowCount ?? 0) > 0;
}
