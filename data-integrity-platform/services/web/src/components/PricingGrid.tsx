"use client";

import { useState } from "react";
import type { Plan } from "@/lib/plans";
import PlanButton from "./PlanButton";

type Billing = "monthly" | "annual";

interface Props {
  plans: Plan[];
  currentPlanId: string | null;
  authed: boolean;
  contactEmail?: string;
  /** Plan to highlight as "Populaire" (null to disable). */
  popularId?: string | null;
  /** When set, the current plan is in a free trial ending at this date. */
  trialEndsAt?: string | null;
  /** Whether the user is currently in a free trial (drives the change pop-up). */
  trialing?: boolean;
}

/** Local price formatter — kept here so this client bundle never imports
 * `lib/plans` (which pulls in the server-only `pg` pool). */
function formatPrice(cents: number, currency = "eur"): string {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: currency.toUpperCase(),
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function isContact(plan: Plan): boolean {
  return (plan.features as { contact?: boolean })?.contact === true;
}

/** Builds the "garanties" bullet list from the plan's feature flags.
 *
 * Ordre voulu, du socle commun vers les options : preuve (horodatage + ancrage),
 * vérification (en ligne + hors-ligne), puis ce qui se débloque par palier
 * (modèles d'écriture, espaces de travail, et les garanties Enterprise). Les
 * lignes SSO / SLA n'apparaissent que sur Enterprise, donc elles ne polluent pas
 * les paliers self-serve. */
function guarantees(plan: Plan): string[] {
  const f = (plan.features ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  if (f.rfc3161) out.push("Horodatage RFC 3161");
  out.push(f.anchoring === "mainnet_dedicated" ? "Ancrage L1 mainnet dédié" : "Ancrage L2 + L1");
  out.push("Vérificateur en ligne");
  out.push("Vérificateur hors-ligne open-source");
  if (f.customTemplates) out.push("Modèles d'écriture personnalisés");
  else if (f.templates) out.push("Modèles d'écriture prédéfinis");
  else out.push("Écritures brutes (JSON) & fichier");
  if (f.workspaces) out.push("Espaces de travail métier");
  if (f.sso) out.push("SSO");
  if (f.sla) out.push("SLA & DPA");
  return out;
}

/** Garanties d'un plan qui ne figurent pas déjà dans le plan inférieur — ce que
 * l'on gagne « en plus ». Si `prev` est absent, on renvoie la liste complète. */
function addedGuarantees(plan: Plan, prev: Plan | null): string[] {
  if (!prev) return guarantees(plan);
  const prevSet = new Set(guarantees(prev));
  return guarantees(plan).filter((g) => !prevSet.has(g));
}

export default function PricingGrid({ plans, currentPlanId, authed, contactEmail, popularId = null, trialEndsAt = null, trialing = false }: Props) {
  const [billing, setBilling] = useState<Billing>("monthly");

  // La grille ne présente que les offres self-serve (Starter / Business / Pro).
  // Les offres « sur devis » (Enterprise / on-premise) sont présentées à part,
  // dans une section dédiée en dessous.
  const selfServePlans = plans
    .filter((p) => !isContact(p))
    .sort((a, b) => a.price_cents - b.price_cents);
  const contactPlans = plans.filter(isContact);
  // Le plan self-serve le plus cher sert de base aux offres « sur devis ».
  const topSelfServe = selfServePlans[selfServePlans.length - 1] ?? null;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "center", marginBottom: "1.75rem" }}>
        <div role="tablist" aria-label="Périodicité de facturation" style={{ display: "inline-flex", gap: "0.5rem" }}>
          <button
            role="tab"
            aria-selected={billing === "monthly"}
            className={`btn ${billing === "monthly" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setBilling("monthly")}
          >
            Mensuel
          </button>
          <button
            role="tab"
            aria-selected={billing === "annual"}
            className={`btn ${billing === "annual" ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setBilling("annual")}
          >
            Annuel
            <span className="badge" style={{ marginLeft: "0.5rem" }}>−20 %</span>
          </button>
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
          gap: "1.25rem",
          alignItems: "start",
        }}
      >
        {selfServePlans.map((plan, index) => {
          const isCurrent = currentPlanId === plan.id;
          const contact = isContact(plan);
          const isPopular = plan.id === popularId;
          const prevPlan = index > 0 ? selfServePlans[index - 1] : null;
          const extras = addedGuarantees(plan, prevPlan);
          const annual = billing === "annual";
          const annualCents = plan.price_cents_annual;
          const showAnnual = annual && annualCents != null;
          const priceLabel = showAnnual
            ? `${formatPrice(annualCents!, plan.currency)} / an`
            : `${formatPrice(plan.price_cents, plan.currency)} / mois`;

          return (
            <div
              key={plan.id}
              className="card"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                position: "relative",
                borderColor: isCurrent || isPopular ? "var(--accent)" : undefined,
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
                  <h3 style={{ margin: 0, fontSize: "1.25rem" }}>{plan.name}</h3>
                  {isCurrent && (
                    <span
                      className="badge"
                      style={trialEndsAt ? { background: "var(--info)", color: "var(--on-accent, #fff)" } : undefined}
                    >
                      <span className="dot" style={{ background: trialEndsAt ? "var(--on-accent, #fff)" : "var(--accent)" }} />
                      {trialEndsAt ? "Essai en cours" : "Actuel"}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: "1.6rem", fontWeight: 700, marginTop: "0.4rem" }}>
                  {contact ? (
                    "Sur devis"
                  ) : showAnnual ? (
                    <>
                      {formatPrice(annualCents!, plan.currency)}
                      <span style={{ fontSize: "0.85rem", color: "var(--muted)", fontWeight: 400 }}> / an</span>
                    </>
                  ) : (
                    <>
                      {formatPrice(plan.price_cents, plan.currency)}
                      <span style={{ fontSize: "0.85rem", color: "var(--muted)", fontWeight: 400 }}> / mois</span>
                    </>
                  )}
                </div>
                {!contact && showAnnual && (
                  <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--muted)" }}>
                    soit {formatPrice(Math.round(annualCents! / 12), plan.currency)} / mois facturé annuellement
                  </p>
                )}
              </div>

              <ul className="checklist" style={{ flex: 1 }}>
                <li>
                  <strong>
                    {contact
                      ? "Volume sur mesure"
                      : `${plan.monthly_write_limit.toLocaleString("fr-FR")} écritures / mois`}
                  </strong>
                </li>
                <li style={{ color: "var(--muted)" }}>
                  {plan.monthly_proof_limit == null
                    ? "Preuves sur mesure"
                    : `${plan.monthly_proof_limit.toLocaleString("fr-FR")} preuve${plan.monthly_proof_limit > 1 ? "s" : ""} / mois`}
                </li>
                {prevPlan && (
                  <li style={{ listStyle: "none", marginLeft: "-0.2rem" }}>
                    <span style={{ color: "var(--muted)" }}>Inclut le plan </span>
                    <strong>{prevPlan.name}</strong>
                    <span style={{ color: "var(--muted)" }}>, et&nbsp;:</span>
                  </li>
                )}
                {extras.map((g) => (
                  <li key={g} style={{ color: "var(--muted)" }}>
                    {g}
                  </li>
                ))}
              </ul>

              <PlanButton
                planId={plan.id}
                authed={authed}
                isCurrent={isCurrent}
                billing={billing}
                isContact={contact}
                contactEmail={contactEmail}
                planName={plan.name}
                priceLabel={priceLabel}
                trialing={trialing}
              />
            </div>
          );
        })}
      </div>

      {contactPlans.map((plan) => {
        const isCurrent = currentPlanId === plan.id;
        return (
          <section
            key={plan.id}
            className="card"
            style={{
              marginTop: "2.5rem",
              display: "grid",
              gridTemplateColumns: "minmax(0, 1fr) auto",
              gap: "2rem",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <h3 style={{ margin: 0, fontSize: "1.4rem" }}>{plan.name}</h3>
                <span className="badge">Sur devis · on-premise</span>
                {isCurrent && (
                  <span className="badge">
                    <span className="dot" style={{ background: "var(--accent)" }} />
                    Actuel
                  </span>
                )}
              </div>
              <p style={{ color: "var(--muted)", margin: "0.5rem 0 1rem", maxWidth: 560 }}>
                Pour les volumes élevés et les contraintes de souveraineté : déploiement{" "}
                <strong>on-premise</strong> ou cloud privé, ancrage L1 mainnet dédié,
                garanties contractuelles (SLA &amp; DPA) et accompagnement sur mesure.
              </p>
              <ul
                className="checklist"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: "0.25rem 1.5rem",
                  margin: 0,
                }}
              >
                <li>
                  <strong>Volume d&apos;écritures &amp; de preuves sur mesure</strong>
                </li>
                <li>Installation on-premise ou cloud privé</li>
                {topSelfServe && (
                  <li style={{ listStyle: "none", marginLeft: "-0.2rem" }}>
                    <span style={{ color: "var(--muted)" }}>Inclut le plan </span>
                    <strong>{topSelfServe.name}</strong>
                    <span style={{ color: "var(--muted)" }}>, et&nbsp;:</span>
                  </li>
                )}
                {addedGuarantees(plan, topSelfServe).map((g) => (
                  <li key={g} style={{ color: "var(--muted)" }}>
                    {g}
                  </li>
                ))}
              </ul>
            </div>
            <div style={{ minWidth: 200 }}>
              <PlanButton
                planId={plan.id}
                authed={authed}
                isCurrent={isCurrent}
                billing={billing}
                isContact
                contactEmail={contactEmail}
              />
            </div>
          </section>
        );
      })}
    </div>
  );
}
