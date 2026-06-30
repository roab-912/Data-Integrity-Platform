import { listPlans, isContactPlan } from "@/lib/plans";
import { getSessionUser } from "@/lib/session";
import { getActiveSubscription, hasAccess } from "@/lib/subscriptions";
import { env } from "@/lib/env";
import PricingGrid from "@/components/PricingGrid";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = { title: "Tarifs — Data Integrity Platform" };

export default async function PricingPage() {
  const plans = await listPlans();
  const user = await getSessionUser();
  const sub = user ? await getActiveSubscription(user.id) : null;
  const currentPlanId = sub && hasAccess(sub) ? sub.plan_id : null;

  // Free-trial banner data (only while an active trial is running).
  const trialing = sub?.status === "trialing" && hasAccess(sub);
  const trialEndsAt = trialing ? sub!.current_period_end : null;
  const trialDaysLeft = trialEndsAt
    ? Math.max(0, Math.ceil((new Date(trialEndsAt).getTime() - Date.now()) / 86_400_000))
    : null;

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
            Essai 14 jours · changez ou annulez à tout moment.
          </p>
        </div>

        {trialing && trialDaysLeft !== null && (
          <TrialBanner daysLeft={trialDaysLeft} endsAt={trialEndsAt!} planName={sub!.plan_name} />
        )}

        <PricingGrid
          plans={plans}
          currentPlanId={currentPlanId}
          authed={Boolean(user)}
          contactEmail={env.contactEmail}
          popularId={popularId}
          trialEndsAt={trialEndsAt}
          trialing={Boolean(trialing)}
        />

        <ConfianceVsPreuve
          title="Ce que vous payez : une preuve, pas une promesse"
          intro={
            <>
              Quel que soit le plan, la garantie reste la même — mathématique et publique. Vous ne
              payez pas notre parole, mais des preuves opposables que vous et vos interlocuteurs
              pouvez vérifier sans nous.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Tous les plans s&apos;appuient sur les mêmes standards éprouvés — empreinte
              cryptographique, ancrage sur blockchain publique et horodatage RFC 3161. Les plans
              supérieurs ajoutent du volume et des garanties, jamais une sécurité « au rabais ».
            </>
          }
        />
      </main>
    </div>
  );
}

/** In-app banner shown on the pricing page while a 14-day free trial is active. */
function TrialBanner({
  daysLeft,
  endsAt,
  planName,
}: {
  daysLeft: number;
  endsAt: string;
  planName: string;
}) {
  const TRIAL_DAYS = 14;
  const elapsed = Math.min(TRIAL_DAYS, Math.max(0, TRIAL_DAYS - daysLeft));
  const pct = Math.round((elapsed / TRIAL_DAYS) * 100);
  const endLabel = new Date(endsAt).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <section
      className="card"
      style={{
        marginBottom: "1.75rem",
        borderColor: "var(--info)",
        background: "var(--accent-soft)",
        display: "flex",
        gap: "1rem",
        alignItems: "center",
        flexWrap: "wrap",
      }}
    >
      <span
        aria-hidden
        style={{
          width: 48,
          height: 48,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "50%",
          background: "var(--info)",
          color: "var(--on-accent, #fff)",
          fontSize: "1.4rem",
        }}
      >
        🎁
      </span>
      <div style={{ flex: 1, minWidth: 240 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: "0.6rem", flexWrap: "wrap" }}>
          <strong style={{ fontSize: "1.05rem" }}>Essai gratuit en cours</strong>
          <span className="badge" style={{ background: "var(--info)", color: "var(--on-accent, #fff)" }}>
            {daysLeft === 0 ? "Dernier jour" : `Plus que ${daysLeft} jour${daysLeft > 1 ? "s" : ""}`}
          </span>
        </div>
        <p className="muted" style={{ margin: "0.3rem 0 0.6rem", fontSize: "0.9rem" }}>
          Vous profitez de toutes les fonctionnalités du plan <strong>{planName}</strong> jusqu&apos;au{" "}
          {endLabel}. Aucun prélèvement avant la fin de l&apos;essai — résiliable à tout moment.
        </p>
        <div
          aria-hidden
          style={{
            height: 8,
            borderRadius: 999,
            background: "var(--border)",
            overflow: "hidden",
          }}
        >
          <div style={{ width: `${pct}%`, height: "100%", background: "var(--info)" }} />
        </div>
        <p className="muted" style={{ margin: "0.35rem 0 0", fontSize: "0.78rem" }}>
          Jour {elapsed} / {TRIAL_DAYS} de l&apos;essai
        </p>
      </div>
    </section>
  );
}
