"use client";

import { explorerTxUrl, explorerName, shortHash } from "@/lib/explorer";
import { usePaged, Pager } from "@/components/pagination";
import type { AnchorL2, AnchorL1 } from "@/lib/admin";

const PAGE_SIZE = 10;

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

/** Admin anchors list (L2 or L1) with client-side pagination. */
export default function AdminAnchorsTable({
  rows,
  kind,
}: {
  rows: (AnchorL2 | AnchorL1)[];
  kind: "l2" | "l1";
}) {
  const { visible, ...pg } = usePaged(rows, PAGE_SIZE);

  if (rows.length === 0) {
    return <p className="muted">Aucun ancrage {kind.toUpperCase()}.</p>;
  }

  return (
    <div>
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
            {visible.map((a) => (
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
      <Pager {...pg} />
    </div>
  );
}

const mono: React.CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: "0.78rem" };
