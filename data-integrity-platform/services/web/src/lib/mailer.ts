/**
 * Minimal e-mail sender.
 *
 * No transactional e-mail provider is wired yet, so messages are **logged** to
 * the web server output (visible in the container logs) — enough to follow
 * verification links in development. In production, integrate a provider here
 * (Resend / Amazon SES / SMTP via nodemailer) behind this same function.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  // eslint-disable-next-line no-console
  console.info(`\n[mailer] → ${to}\n[mailer] Sujet : ${subject}\n[mailer] ${text}\n`);
}
