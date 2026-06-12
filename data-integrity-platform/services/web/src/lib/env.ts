/**
 * Centralised server-side environment access.
 * NEVER import this from a Client Component — it exposes server-only secrets.
 */

const isProd = process.env.NODE_ENV === "production";

/**
 * Reads a required env var at call time (not at module load), so `next build`
 * — which evaluates route modules without runtime secrets — does not crash.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  isProd,
  databaseUrl:
    process.env.DATABASE_URL ||
    "postgresql://integrity:integrity@localhost:5432/integrity",
  /** Base URL of the core integrity API (server-to-server). */
  apiBaseUrl: process.env.API_BASE_URL || "http://localhost:3000",
  /** Admin key for the core API — server-only, never sent to the browser. */
  adminApiKey: process.env.ADMIN_API_KEY || "",
  /** 32-byte key (base64) used for AES-256-GCM encryption of client API keys. */
  appEncryptionKey: process.env.APP_ENCRYPTION_KEY || "",
  /** Secret used to sign session cookies. */
  sessionSecret: process.env.SESSION_SECRET || "",
  /** Public base URL of this web app (used for Stripe redirects). */
  appUrl: process.env.APP_URL || "http://localhost:3002",
  /** Sales contact address for "contact us" plans (Enterprise). */
  contactEmail: process.env.CONTACT_EMAIL || "contact@data-integrity.local",
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || "",
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
    publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
  },
};
