import { listPlans, formatPrice, isContactPlan } from "@/lib/plans";
import { getSessionUser } from "@/lib/session";
import { getActiveSubscription, hasAccess } from "@/lib/subscriptions";
import { env } from "@/lib/env";
import PlanButton from "@/components/PlanButton";
import PublicHeader from "@/components/PublicHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tarifs — Data Integrity Platform" };

export default async function PricingPage() {
  const plans = await listPlans();
  const user = await getSessionUser();
  const sub = user ? await getActiveSubscription(user.id) : null;
  const currentPlanId = sub && hasAccess(sub) ? sub.plan_id : null;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <h1 style={{ fontSize: "2rem", textAlign: "center", marginBottom: "0.25rem" }}>Tarifs</h1>
        <p style={{ color: "var(--muted)", textAlign: "center", marginBottom: "2.5rem" }}>
          Choisissez le volume d&apos;écritures mensuelles adapté à vos besoins. Changez de plan à tout moment.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "1.25rem",
          }}
        >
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
                    <h2 style={{ margin: 0, fontSize: "1.25rem" }}>{plan.name}</h2>
                    {isCurrent && (
                      <span className="badge">
                        <span className="dot" style={{ background: "var(--accent)" }} />
                        Actuel
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: "1.6rem", fontWeight: 700, marginTop: "0.4rem" }}>
                    {contact ? (
                      "Sur devis"
                    ) : (
                      <>
                        {plan.price_cents === 0 ? "Gratuit" : formatPrice(plan.price_cents, plan.currency)}
                        {plan.price_cents > 0 && (
                          <span style={{ fontSize: "0.85rem", color: "var(--muted)", fontWeight: 400 }}>
                            {" "}/ mois
                          </span>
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
                  <li>Vérificateur hors-ligne open-source</li>
                  {contact && <li>Support dédié & SLA</li>}
                </ul>

                <PlanButton
                  planId={plan.id}
                  isFree={plan.price_cents === 0}
                  authed={Boolean(user)}
                  isCurrent={isCurrent}
                  isContact={contact}
                  contactEmail={env.contactEmail}
                />
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
