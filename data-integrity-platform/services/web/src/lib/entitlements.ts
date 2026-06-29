import { NextResponse } from "next/server";
import type { User } from "./users";
import { getActiveSubscription, hasAccess } from "./subscriptions";
import { getPlan, type Plan } from "./plans";

/**
 * Per-plan feature entitlements, derived from the plan's `features` flags.
 * Source of truth lives in the `plans` table (see init/20-plan-feature-gating.sql).
 */
export interface Entitlements {
  /** Write templates — built-in & custom (« modèles »). */
  templates: boolean;
  /** Business workspace selection (« espaces de travail »). */
  workspaces: boolean;
  /** Single sign-on. */
  sso: boolean;
}

const ALL: Entitlements = { templates: true, workspaces: true, sso: true };
const NONE: Entitlements = { templates: false, workspaces: false, sso: false };

/** Derives the entitlements from a plan's `features` flags. */
export function entitlementsForPlan(plan: Plan | null): Entitlements {
  const f = (plan?.features ?? {}) as Record<string, unknown>;
  return {
    templates: f.templates === true,
    workspaces: f.workspaces === true,
    sso: f.sso === true,
  };
}

/**
 * Resolves the feature entitlements granted to a user by their active plan.
 *  - Admins are unrestricted.
 *  - No active subscription → nothing (most restrictive). This also matches the
 *    Starter trial granted at signup: raw (JSON) + file writes only.
 */
export async function getEntitlements(
  user: Pick<User, "id" | "role">,
): Promise<Entitlements> {
  if (user.role === "admin") return ALL;
  const sub = await getActiveSubscription(user.id);
  if (!sub || !hasAccess(sub)) return NONE;
  const plan = await getPlan(sub.plan_id);
  return entitlementsForPlan(plan);
}

/**
 * Guards an API route on a feature entitlement. Returns a 403 response when the
 * user's plan does not include `feature`, or `null` when access is granted.
 */
export async function requireEntitlement(
  user: Pick<User, "id" | "role">,
  feature: keyof Entitlements,
): Promise<NextResponse | null> {
  const ent = await getEntitlements(user);
  if (ent[feature]) return null;
  return NextResponse.json(
    {
      error:
        "Cette fonctionnalité n'est pas incluse dans votre offre. Passez à une offre supérieure pour y accéder.",
    },
    { status: 403 },
  );
}
