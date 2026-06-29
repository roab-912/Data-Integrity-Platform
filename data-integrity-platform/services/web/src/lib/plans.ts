import { pool } from "./db";

export interface Plan {
  id: string;
  name: string;
  monthly_write_limit: number;
  monthly_proof_limit: number | null;
  price_cents: number;
  price_cents_annual: number | null;
  currency: string;
  stripe_price_id: string | null;
  stripe_price_id_annual: string | null;
  features: Record<string, unknown>;
  sort_order: number;
  is_active: boolean;
}

const PLAN_COLUMNS = `id, name, monthly_write_limit, monthly_proof_limit, price_cents,
                      price_cents_annual, currency, stripe_price_id, stripe_price_id_annual,
                      features, sort_order, is_active`;

export async function listPlans(): Promise<Plan[]> {
  const res = await pool.query<Plan>(
    `SELECT ${PLAN_COLUMNS} FROM plans WHERE is_active = TRUE ORDER BY sort_order ASC`,
  );
  return res.rows;
}

export async function getPlan(id: string): Promise<Plan | null> {
  const res = await pool.query<Plan>(
    `SELECT ${PLAN_COLUMNS} FROM plans WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

/** "Contact us" plans (e.g. Enterprise) — no self-serve checkout, mailto instead. */
export function isContactPlan(plan: Plan): boolean {
  return plan.features?.contact === true;
}

/** Formats a price in cents to a localized string, e.g. 2900 -> "29,00 €". */
export function formatPrice(cents: number, currency = "eur"): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(cents / 100);
}
