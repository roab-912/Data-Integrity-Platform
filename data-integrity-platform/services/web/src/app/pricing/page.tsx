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

  // Mettre en avant le premier plan payant non « sur devis » comme « Populaire ».
  const popularId = plans.find((p) => p.price_cents > 0 && !isContactPlan(p))?.id ?? null;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "3.5rem 1.5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <span className="eyebrow">Tarifs</span>
          <h1 style={{ fontSize: "2.2rem", margin: "0 0 0.5rem" }}>Un prix simple, qui suit votre volume</h1>
          <p style={{ color: "var(--muted)", maxWidth: 560, margin: "0 auto" }}>
            Choisissez le volume d&apos;écritures mensuelles adapté à vos besoins. Changez de plan à tout moment.
          </p>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
            gap: "1.25rem",
            alignItems: "start",
          }}
        >
          {plans.map((plan) => {
            const isCurrent = currentPlanId === plan.id;
            const contact = isContactPlan(plan);
            const isPopular = plan.id === popularId;
            return (
              <div
                key={plan.id}
                className="card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem",
                  position: "relative",
                  borderColor: isCurrent ? "var(--accent)" : isPopular ? "var(--accent)" : undefined,
                  boxShadow: isPopular ? "0 0 0 1px var(--accent), var(--shadow)" : undefined,
                }}
              >
                {isPopular && !isCurrent && (
                  <span
                    className="badge"
                    style={{
                      position: "absolute",
                      top: "-0.7rem",
                      left: "50%",
                      transform: "translateX(-50%)",
                      background: "var(--accent-gradient)",
                      color: "var(--on-accent)",
                    }}
                  >
                    Populaire
                  </span>
                )}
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

                <ul className="checklist" style={{ flex: 1 }}>
                  <li>
                    <strong>
                      {contact ? "Volume sur mesure" : `${plan.monthly_write_limit.toLocaleString("fr-FR")} écritures / mois`}
                    </strong>
                  </li>
                  <li style={{ color: "var(--muted)" }}>
                    {contact
                      ? "Preuves illimitées"
                      : `${(plan.monthly_proof_limit ?? 0).toLocaleString("fr-FR")} preuve${(plan.monthly_proof_limit ?? 0) > 1 ? "s" : ""} / mois`}
                  </li>
                  <li style={{ color: "var(--muted)" }}>Vérification on-chain</li>
                  <li style={{ color: "var(--muted)" }}>Vérificateur hors-ligne open-source</li>
                  {contact && <li style={{ color: "var(--muted)" }}>Support dédié &amp; SLA</li>}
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
