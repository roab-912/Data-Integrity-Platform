import {
  listAnchorsL2,
  listAnchorsL1,
  getBlockchainStatus,
  getCoreStats,
  type AnchorL2,
  type AnchorL1,
  type BlockchainStatus,
} from "@/lib/admin";
import { explorerTxUrl, explorerName, shortHash } from "@/lib/explorer";
import AnchorActions from "@/components/AnchorActions";
import { HBars, StatCard } from "@/components/charts";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Ancrages" };

export default async function AdminAnchorsPage() {
  const [l2, l1, status, core] = await Promise.all([
    listAnchorsL2(15).catch(() => null),
    listAnchorsL1(15).catch(() => null),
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
      <AnchorTable rows={l2?.anchors ?? []} kind="l2" />

      <h2 className="section-title">Derniers ancrages L1</h2>
      <AnchorTable rows={l1?.anchors ?? []} kind="l1" />
    </div>
  );
}

// On-chain broadcast status (from blockchain_transactions), distinct from the
// local Merkle anchor being finalized.
const ONCHAIN: Record<string, { label: string; color: string }> = {
  pending: { label: "En file", color: "var(--warning)" },
  submitted: { label: "Soumis", color: "var(--info)" },
  confirmed: { label: "Confirmé on-chain", color: "var(--success)" },
  failed: { label: "Échec", color: "var(--danger)" },
};

function OnChainBadge({ status }: { status: string | null }) {
  if (!status) {
    return (
      <span className="badge" title="Ancrage Merkle local — non diffusé on-chain">
        <span className="dot" style={{ background: "var(--muted)" }} />
        Local
      </span>
    );
  }
  const s = ONCHAIN[status] ?? { label: status, color: "var(--muted)" };
  return (
    <span className="badge">
      <span className="dot" style={{ background: s.color }} />
      {s.label}
    </span>
  );
}

function TxLink({ txHash, chainId }: { txHash: string | null; chainId: number | null }) {
  if (!txHash) return <span className="muted">—</span>;
  const url = explorerTxUrl(chainId, txHash);
  if (!url) return <span style={mono}>{shortHash(txHash)}</span>;
  const name = explorerName(chainId);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" style={mono} title={name ? `Voir sur ${name}` : undefined}>
      {shortHash(txHash)} ↗
    </a>
  );
}

function AnchorTable({ rows, kind }: { rows: (AnchorL2 | AnchorL1)[]; kind: "l2" | "l1" }) {
  if (rows.length === 0) {
    return <p className="muted">Aucun ancrage {kind.toUpperCase()}.</p>;
  }
  return (
    <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
      <table className="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Chaîne</th>
            <th>Racine Merkle</th>
            <th>Taille</th>
            <th>Statut on-chain</th>
            <th>Transaction</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((a) => (
            <tr key={a.id}>
              <td>{new Date(a.anchored_at).toLocaleString("fr-FR")}</td>
              <td>{a.chain}</td>
              <td style={mono}>{shortHash(a.merkle_root)}</td>
              <td className="tnum">{a.tree_size}</td>
              <td><OnChainBadge status={a.onchain_status} /></td>
              <td><TxLink txHash={a.tx_hash} chainId={a.chain_id} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const twoCol: React.CSSProperties = {
  display: "grid",
  gap: "1rem",
  gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))",
};
const cardTitle: React.CSSProperties = { fontSize: "1rem", margin: "0 0 0.9rem" };
const mono: React.CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: "0.78rem" };
