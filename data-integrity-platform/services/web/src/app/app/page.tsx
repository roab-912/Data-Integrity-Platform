import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getActiveSubscription, hasAccess } from "@/lib/subscriptions";
import { getUsage, getProofUsage } from "@/lib/usage";
import { getClientStats, getClientActivity, getClientProofActivity } from "@/lib/dashboard";
import QuotaBar from "@/components/QuotaBar";
import { StatCard, Donut, Columns, STATUS_COLORS } from "@/components/charts";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const [sub, usage, proofUsage, stats, activity, proofActivity] = await Promise.all([
    getActiveSubscription(user.id),
    getUsage(user.client_id),
    getProofUsage(user.client_id),
    getClientStats(user.client_id),
    getClientActivity(user.client_id, 30),
    getClientProofActivity(user.client_id, 30),
  ]);
  const active = hasAccess(sub);
  const quotaPct = usage && usage.limit > 0 ? Math.round((usage.used / usage.limit) * 100) : 0;

  return (
    <div>
      <header style={{ marginBottom: "1.75rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Tableau de bord</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>Bienvenue, {user.email}.</p>
      </header>

      <div className="grid-stats">
        <StatCard label="Écritures totales" value={stats.entries.total.toLocaleString("fr-FR")} accent />
        <StatCard
          label="Ancrées (L1)"
          value={stats.entries.anchored_l1.toLocaleString("fr-FR")}
          sub={`${stats.entries.anchored_l2.toLocaleString("fr-FR")} en L2`}
        />
        <StatCard label="Preuves prêtes" value={stats.proofs.ready.toLocaleString("fr-FR")} sub={`${stats.proofs.total} au total`} />
        <StatCard label="Quota écritures" value={usage ? `${quotaPct}%` : "—"} sub={active && sub ? sub.plan_name : "Aucun plan"} />
      </div>

      {(usage || proofUsage) && (
        <section className="card" style={{ marginTop: "1rem" }}>
          <h2 style={cardTitle}>Quotas ce mois-ci</h2>
          <div style={{ display: "grid", gap: "1.25rem", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            {usage && <QuotaBar used={usage.used} limit={usage.limit} label="Écritures" />}
            {proofUsage && <QuotaBar used={proofUsage.used} limit={proofUsage.limit} label="Preuves" />}
          </div>
        </section>
      )}

      <div style={twoCol}>
        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
            <h2 style={cardTitle}>Écritures — 30 derniers jours</h2>
            <span className="muted" style={{ fontSize: "0.8rem" }}>par jour</span>
          </div>
          <Columns
            caption="écritures"
            data={activity.map((d) => ({
              label: new Date(d.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
              value: d.count,
            }))}
          />
        </section>

        <section className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem" }}>
            <h2 style={cardTitle}>Preuves — 30 derniers jours</h2>
            <span className="muted" style={{ fontSize: "0.8rem" }}>par jour</span>
          </div>
          <Columns
            caption="preuves"
            data={proofActivity.map((d) => ({
              label: new Date(d.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
              value: d.count,
            }))}
          />
        </section>
      </div>

      <div style={twoCol}>
        <section className="card">
          <h2 style={cardTitle}>Écritures par statut</h2>
          {stats.entries.total > 0 ? (
            <Donut
              centerValue={stats.entries.total.toLocaleString("fr-FR")}
              centerLabel="écritures"
              data={[
                { label: "En attente", value: stats.entries.pending, color: STATUS_COLORS.pending },
                { label: "Ancré L2", value: stats.entries.anchored_l2, color: STATUS_COLORS.anchored_l2 },
                { label: "Ancré L1", value: stats.entries.anchored_l1, color: STATUS_COLORS.anchored_l1 },
              ]}
            />
          ) : (
            <p className="muted">
              Aucune écriture pour l&apos;instant.{" "}
              {active ? <Link href="/app/entries/new">Créer la première →</Link> : null}
            </p>
          )}
        </section>

        <section className="card">
          <h2 style={cardTitle}>Abonnement</h2>
          {active && sub ? (
            <>
              <p style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0 0 0.5rem" }}>{sub.plan_name}</p>
              <p className="muted" style={{ marginTop: 0, fontSize: "0.85rem" }}>
                Consommation détaillée dans « Quotas ce mois-ci » ci-dessus.
              </p>
              <Link href="/app/billing" className="btn btn-ghost btn-sm">Gérer la facturation →</Link>
            </>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>Aucun abonnement actif.</p>
              <Link href="/pricing" className="btn btn-primary btn-sm">Choisir un plan</Link>
            </>
          )}
        </section>
      </div>

      <section className="card card-tight" style={{ marginTop: "1rem" }}>
        <span className="muted" style={{ fontSize: "0.82rem" }}>Identifiant client</span>
        <div style={{ marginTop: "0.3rem", display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
          <code style={{ fontSize: "0.85rem", wordBreak: "break-all" }}>{user.client_id}</code>
          <Link href="/app/api-key" style={{ fontSize: "0.85rem" }}>Gérer ma clé API →</Link>
        </div>
      </section>
    </div>
  );
}

const twoCol: React.CSSProperties = {
  display: "grid",
  gap: "1rem",
  gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
  marginTop: "1rem",
};
const cardTitle: React.CSSProperties = { fontSize: "1rem", margin: "0 0 1.1rem" };
