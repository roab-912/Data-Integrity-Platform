import Stripe from "stripe";
import { requireEnv } from "./env";

let client: Stripe | null = null;

/** Lazily constructs the Stripe client so `next build` doesn't need the secret. */
export function stripe(): Stripe {
  if (!client) {
    client = new Stripe(requireEnv("STRIPE_SECRET_KEY"));
  }
  return client;
}

/** True when Stripe is configured (paid plans are available). */
export function stripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}
