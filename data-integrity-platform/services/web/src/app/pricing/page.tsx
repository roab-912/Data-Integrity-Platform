import { listPlans, isContactPlan } from "@/lib/plans";
import { getSessionUser } from "@/lib/session";
import { getActiveSubscription, hasAccess } from "@/lib/subscriptions";
import { env } from "@/lib/env";
import PricingGrid from "@/components/PricingGrid";
import PublicHeader from "@/components/PublicHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tarifs — Data Integrity Platform" };

export default async function PricingPage() {
  const plans = await listPlans();
  const user = await getSessionUser();
  const sub = user ? await getActiveSubscription(user.id) : null;
  const currentPlanId = sub && hasAccess(sub) ? sub.plan_id : null;

  // Mettre en avant le plan payant non « sur devis » le plus élevé (Pro) comme « Populaire ».
  const popularId =
    plans
      .filter((p) => p.price_cents > 0 && !isContactPlan(p))
      .sort((a, b) => b.price_cents - a.price_cents)[0]?.id ?? null;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "3.5rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <span className="eyebrow">Tarifs</span>
          <h1 style={{ fontSize: "2.2rem", margin: "0 0 0.5rem" }}>
            Une preuve vérifiable de vos données sensibles
          </h1>
          <p style={{ color: "var(--muted)", maxWidth: 560, margin: "0 auto" }}>
            Des garanties de conformité et d&apos;opposabilité, pas une facture au volume.
            Choisissez le niveau de garanties adapté à votre organisation.
          </p>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem", marginTop: "0.75rem" }}>
            Essai 14 jours sans carte bancaire · changez ou annulez à tout moment.
          </p>
        </div>

        <PricingGrid
          plans={plans}
          currentPlanId={currentPlanId}
          authed={Boolean(user)}
          contactEmail={env.contactEmail}
          popularId={popularId}
        />
      </main>
    </div>
  );
}
