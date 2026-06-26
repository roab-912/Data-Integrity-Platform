import {
  listAnchorsL2,
  listAnchorsL1,
  getBlockchainStatus,
  getCoreStats,
  type BlockchainStatus,
} from "@/lib/admin";
import AnchorActions from "@/components/AnchorActions";
import AdminAnchorsTable from "@/components/AdminAnchorsTable";
import { HBars, StatCard } from "@/components/charts";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Ancrages" };

export default async function AdminAnchorsPage() {
  const [l2, l1, status, core] = await Promise.all([
    listAnchorsL2(100).catch(() => null),
    listAnchorsL1(100).catch(() => null),
    getBlockchainStatus().catch(() => null),
    getCoreStats().catch(() => null),
  ]);

  const apiDown = l2 === null && l1 === null && status === null;

  // Live-refresh while broadcasts are in flight (pending/submitted) or entries
  // still await their next L2 cycle.
  const inflight =
    (status?.some((s) => s.pending > 0 || s.submitted > 0) ?? false) ||
    (core ? core.entries.by_status.pending > 0 : false);

  return (
    <div>
      <AutoRefresh enabled={inflight} />
      <header style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Ancrages</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          État des couches L2/L1 et déclenchement manuel.
        </p>
      </header>

      {apiDown && <p style={{ color: "var(--danger)" }}>API d&apos;intégrité indisponible.</p>}

      {core && (
        <div className="grid-stats" style={{ marginBottom: "1rem" }}>
          <StatCard
            label="Écritures en attente"
            value={core.entries.by_status.pending.toLocaleString("fr-FR")}
            sub="à ancrer au prochain cycle L2"
            accent
          />
          <StatCard
            label="Ancrées L2"
            value={core.entries.by_status.anchored_l2.toLocaleString("fr-FR")}
            sub="en attente d'agrégation L1"
          />
          <StatCard
            label="Ancrées L1"
            value={core.entries.by_status.anchored_l1.toLocaleString("fr-FR")}
            sub="finalisées"
          />
          <StatCard label="Écritures totales" value={core.entries.total.toLocaleString("fr-FR")} />
        </div>
      )}

      <div style={twoCol}>
        <section className="card">
          <h2 style={cardTitle}>Actions manuelles</h2>
          <p className="muted" style={{ marginTop: 0, fontSize: "0.85rem" }}>
            Force un cycle d&apos;ancrage ou relance les transactions échouées.
          </p>
          <AnchorActions />
        </section>

        <section className="card">
          <h2 style={cardTitle}>Statut blockchain</h2>
          {status && status.length > 0 ? (
            <div style={{ display: "grid", gap: "1.25rem" }}>
              {status.map((s: BlockchainStatus) => (
                <div key={s.layer}>
                  <p className="muted" style={{ margin: "0 0 0.5rem", fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                    Couche {s.layer.toUpperCase()}
                  </p>
                  <HBars
                    data={[
                      { label: "Confirmés", value: s.confirmed, color: "var(--success)" },
                      { label: "Soumis", value: s.submitted, color: "var(--info)" },
                      { label: "En attente", value: s.pending, color: "var(--warning)" },
                      { label: "Échoués", value: s.failed, color: "var(--danger)" },
                    ]}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">
              Aucune transaction blockchain. Les ancrages restent <strong>locaux</strong> tant
              qu&apos;aucun RPC / contrat n&apos;est configuré.
            </p>
          )}
        </section>
      </div>

      <h2 className="section-title">Derniers ancrages L2</h2>
      <AdminAnchorsTable rows={l2?.anchors ?? []} kind="l2" />

      <h2 className="section-title">Derniers ancrages L1</h2>
      <AdminAnchorsTable rows={l1?.anchors ?? []} kind="l1" />
    </div>
  );
}

const twoCol: React.CSSProperties = {
  display: "grid",
  gap: "1rem",
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
};
const cardTitle: React.CSSProperties = { fontSize: "1rem", margin: "0 0 0.9rem" };
