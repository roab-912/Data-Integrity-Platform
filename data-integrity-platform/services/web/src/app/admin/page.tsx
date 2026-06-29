import Link from "next/link";
import { getCoreStats, getSaasStats, getAnchorAverages } from "@/lib/admin";
import { formatPrice } from "@/lib/plans";
import { StatCard, Donut, HBars, STATUS_COLORS } from "@/components/charts";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Tableau de bord" };

export default async function AdminDashboardPage() {
  const [core, saas, anchorAvg] = await Promise.all([
    getCoreStats().catch(() => null),
    getSaasStats(),
    getAnchorAverages().catch(() => null),
  ]);

  const planBars = saas.by_plan.map((p) => ({
    label: p.plan_name,
    value: p.active_subs,
    hint: p.price_cents === 0 ? "gratuit" : formatPrice(p.price_cents),
  }));

  // Poll live while anything is still working its way through anchoring/generation.
  const inflight = core
    ? core.entries.by_status.pending > 0 ||
      core.proofs.by_status.pending > 0 ||
      core.proofs.by_status.generating > 0
    : false;

  return (
    <div>
      <AutoRefresh enabled={inflight} />
      <header style={{ marginBottom: "1.75rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Tableau de bord</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Vue d&apos;ensemble de la plateforme en temps réel.
        </p>
      </header>

      <div className="grid-stats">
        <StatCard label="Utilisateurs" value={saas.total_users} accent />
        <StatCard label="Abonnements actifs" value={saas.active_subscriptions} />
        <StatCard label="MRR estimé" value={formatPrice(saas.mrr_cents)} />
        <StatCard label="Écritures ce mois" value={core ? core.writes_this_month.toLocaleString("fr-FR") : "—"} />
        <StatCard
          label="Écritures / ancrage (moy.)"
          value={anchorAvg ? anchorAvg.avg_entries_per_l2.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "—"}
          sub={anchorAvg ? `${anchorAvg.l2_anchors.toLocaleString("fr-FR")} ancrages L2` : undefined}
        />
      </div>

      <div style={twoCol}>
        <section className="card">
          <h2 style={cardTitle}>Abonnements par plan</h2>
          {planBars.some((b) => b.value > 0) ? (
            <HBars data={planBars} />
          ) : (
            <p className="muted">Aucun abonnement actif pour le moment.</p>
          )}
        </section>

        <section className="card">
          <h2 style={cardTitle}>Écritures par statut</h2>
          {core ? (
            <div style={{ display: "grid", gap: "1rem" }}>
              <Donut
                centerValue={core.entries.total.toLocaleString("fr-FR")}
                centerLabel="écritures"
                data={[
                  { label: "En attente", value: core.entries.by_status.pending, color: STATUS_COLORS.pending },
                  { label: "Ancré L2", value: core.entries.by_status.anchored_l2, color: STATUS_COLORS.anchored_l2 },
                  { label: "Ancré L1", value: core.entries.by_status.anchored_l1, color: STATUS_COLORS.anchored_l1 },
                ]}
              />
              <Link href="/admin/entries" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }}>
                Voir le détail →
              </Link>
            </div>
          ) : (
            <ApiDown />
          )}
        </section>

        <section className="card">
          <h2 style={cardTitle}>Preuves par statut</h2>
          {core ? (
            <div style={{ display: "grid", gap: "1rem" }}>
              <Donut
                centerValue={core.proofs.total.toLocaleString("fr-FR")}
                centerLabel="preuves"
                data={[
                  { label: "En attente", value: core.proofs.by_status.pending, color: STATUS_COLORS.pending },
                  { label: "Génération", value: core.proofs.by_status.generating, color: STATUS_COLORS.generating },
                  { label: "Prêtes", value: core.proofs.by_status.ready, color: STATUS_COLORS.ready },
                  { label: "Échecs", value: core.proofs.by_status.failed, color: STATUS_COLORS.failed },
                ]}
              />
              <Link href="/admin/proofs" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }}>
                Voir le détail →
              </Link>
            </div>
          ) : (
            <ApiDown />
          )}
        </section>

        <section className="card">
          <h2 style={cardTitle}>Ancrages & clés</h2>
          {core ? (
            <div style={{ display: "grid", gap: "1rem" }}>
              <HBars
                data={[
                  { label: "Ancrages L2", value: core.anchors.l2_total, color: "var(--info)" },
                  { label: "Ancrages L1", value: core.anchors.l1_total, color: "var(--success)" },
                  { label: "Clés API", value: core.api_keys.total, color: "var(--accent)" },
                ]}
              />
              <Link href="/admin/anchors" className="btn btn-ghost btn-sm" style={{ justifySelf: "start" }}>
                Gérer les ancrages →
              </Link>
            </div>
          ) : (
            <ApiDown />
          )}
        </section>
      </div>
    </div>
  );
}

function ApiDown() {
  return <p style={{ color: "var(--danger)" }}>API d&apos;intégrité indisponible.</p>;
}

const twoCol: React.CSSProperties = {
  display: "grid",
  gap: "1rem",
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
  marginTop: "1rem",
};
const cardTitle: React.CSSProperties = { fontSize: "1rem", margin: "0 0 1.1rem" };
