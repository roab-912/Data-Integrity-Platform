"use client";

import StatusBadge from "@/components/StatusBadge";
import { usePaged, Pager } from "@/components/pagination";
import type { AdminProofRow } from "@/lib/admin";

const PAGE_SIZE = 12;

/** Admin proof-jobs list with client-side pagination. */
export default function AdminProofsTable({ rows }: { rows: AdminProofRow[] }) {
  const { visible, ...pg } = usePaged(rows, PAGE_SIZE);

  if (rows.length === 0) {
    return <p className="muted">Aucune preuve.</p>;
  }

  return (
    <div>
      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Statut</th>
              <th>Écritures</th>
              <th>Utilisateur</th>
              <th>ID</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => (
              <tr key={r.id}>
                <td>{new Date(r.created_at).toLocaleString("fr-FR")}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="tnum">{r.entries_count ?? "—"}</td>
                <td>{r.email ?? <span className="muted">{r.client_id}</span>}</td>
                <td style={mono}>{r.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />
    </div>
  );
}

const mono: React.CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: "0.78rem", color: "var(--muted)" };
