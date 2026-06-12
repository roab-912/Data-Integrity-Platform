import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getActiveSubscription, hasAccess } from "@/lib/subscriptions";
import { getUsage, getProofUsage } from "@/lib/usage";
import { listPlans, formatPrice, isContactPlan } from "@/lib/plans";
import { env } from "@/lib/env";
import QuotaBar from "@/components/QuotaBar";
import PortalButton from "@/components/PortalButton";
import PlanButton from "@/components/PlanButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Facturation — Data Integrity Platform" };

const STATUS: Record<string, { label: string; color: string }> = {
  active: { label: "Actif", color: "var(--success)" },
  trialing: { label: "Période d'essai", color: "var(--info)" },
  past_due: { label: "Paiement en retard", color: "var(--warning)" },
  canceled: { label: "Annulé", color: "var(--muted)" },
  incomplete: { label: "Incomplet", color: "var(--warning)" },
};

export default async function BillingPage() {
  const user = await requireUser();
  const [sub, usage, proofUsage, plans] = await Promise.all([
    getActiveSubscription(user.id),
    getUsage(user.client_id),
    getProofUsage(user.client_id),
    listPlans(),
  ]);
  const active = hasAccess(sub);
  const currentPlanId = sub && active ? sub.plan_id : null;
  const st = sub ? STATUS[sub.status] : null;

  return (
    <div>
      <h1 style={{ fontSize: "1.9rem", marginBottom: "0.5rem" }}>Facturation</h1>

      {!active || !sub ? (
        <section className="card" style={{ marginTop: "1.25rem" }}>
          <p style={{ marginTop: 0 }}>Vous n&apos;avez pas d&apos;abonnement actif.</p>
          <p className="muted" style={{ fontSize: "0.9rem" }}>
            Choisissez un plan ci-dessous pour obtenir une clé API et commencer à ancrer vos données.
          </p>
        </section>
      ) : (
        <section className="card" style={{ marginTop: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
            <div>
              <h2 style={{ margin: 0 }}>{sub.plan_name}</h2>
              <p className="muted" style={{ margin: "0.25rem 0" }}>
                {sub.monthly_write_limit.toLocaleString("fr-FR")} écritures / mois ·{" "}
                {sub.monthly_proof_limit === null
                  ? "preuves illimitées"
                  : `${sub.monthly_proof_limit.toLocaleString("fr-FR")} preuve${sub.monthly_proof_limit > 1 ? "s" : ""} / mois`}
              </p>
            </div>
            {st && (
              <span className="badge">
                <span className="dot" style={{ background: st.color }} />
                {st.label}
              </span>
            )}
          </div>

          {sub.current_period_end && (
            <p className="muted" style={{ fontSize: "0.9rem" }}>
              {sub.status === "canceled" ? "Accès jusqu'au" : "Renouvellement le"}{" "}
              {new Date(sub.current_period_end).toLocaleDateString("fr-FR")}
            </p>
          )}

          {usage && (
            <div style={{ margin: "1.25rem 0 0.75rem" }}>
              <QuotaBar used={usage.used} limit={usage.limit} />
            </div>
          )}
          {proofUsage && (
            <div style={{ margin: "0 0 1.25rem" }}>
              <QuotaBar used={proofUsage.used} limit={proofUsage.limit} label="Preuves ce mois-ci" />
            </div>
          )}

          {sub.stripe_customer_id && <PortalButton />}
        </section>
      )}

      <h2 className="section-title">{active ? "Changer de plan" : "Choisir un plan"}</h2>
      <div style={planGrid}>
        {plans.map((plan) => {
          const isCurrent = currentPlanId === plan.id;
          const contact = isContactPlan(plan);
          return (
            <div
              key={plan.id}
              className="card"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                borderColor: isCurrent ? "var(--accent)" : undefined,
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <h3 style={{ margin: 0 }}>{plan.name}</h3>
                  {isCurrent && (
                    <span className="badge">
                      <span className="dot" style={{ background: "var(--accent)" }} />
                      Actuel
                    </span>
                  )}
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: 700, marginTop: "0.4rem" }}>
                  {contact ? (
                    "Sur devis"
                  ) : (
                    <>
                      {plan.price_cents === 0 ? "Gratuit" : formatPrice(plan.price_cents, plan.currency)}
                      {plan.price_cents > 0 && (
                        <span className="muted" style={{ fontSize: "0.85rem", fontWeight: 400 }}> / mois</span>
                      )}
                    </>
                  )}
                </div>
              </div>

              <ul style={{ listStyle: "none", padding: 0, margin: 0, color: "var(--muted)", fontSize: "0.9rem", flex: 1, display: "grid", gap: "0.35rem" }}>
                <li>
                  <strong style={{ color: "var(--fg)" }}>
                    {contact ? "Volume sur mesure" : `${plan.monthly_write_limit.toLocaleString("fr-FR")} écritures / mois`}
                  </strong>
                </li>
                <li>
                  {contact
                    ? "Preuves illimitées"
                    : `${(plan.monthly_proof_limit ?? 0).toLocaleString("fr-FR")} preuve${(plan.monthly_proof_limit ?? 0) > 1 ? "s" : ""} / mois`}
                </li>
                <li>Vérification on-chain</li>
              </ul>

              <PlanButton
                planId={plan.id}
                isFree={plan.price_cents === 0}
                authed
                isCurrent={isCurrent}
                isContact={contact}
                contactEmail={env.contactEmail}
              />
            </div>
          );
        })}
      </div>

      <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1.25rem" }}>
        Besoin d&apos;un volume supérieur ? <Link href="/pricing">Voir tous les détails des tarifs →</Link>
      </p>
    </div>
  );
}

const planGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: "1rem",
};
