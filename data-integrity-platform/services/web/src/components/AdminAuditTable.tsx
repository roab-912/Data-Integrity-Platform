"use client";

import { usePaged, Pager } from "@/components/pagination";
import type { AuditLogRow } from "@/lib/admin";

const PAGE_SIZE = 15;

const ACTIONS: Record<string, { label: string; color: string }> = {
  "api_key.created": { label: "Clé API créée", color: "var(--success)" },
  "api_key.updated": { label: "Clé API modifiée", color: "var(--info)" },
  "api_key.rotated": { label: "Clé API renouvelée", color: "var(--info)" },
  "api_key.deleted": { label: "Clé API supprimée", color: "var(--danger)" },
  "anchor.trigger_l2": { label: "Ancrage L2 déclenché", color: "var(--accent)" },
  "anchor.trigger_l1": { label: "Ancrage L1 déclenché", color: "var(--accent)" },
  "anchor.retry_blockchain": { label: "Réessai blockchain", color: "var(--warning)" },
};

/** Admin audit log with client-side pagination. */
export default function AdminAuditTable({ rows }: { rows: AuditLogRow[] }) {
  const { visible, ...pg } = usePaged(rows, PAGE_SIZE);

  if (rows.length === 0) {
    return <p className="muted">Aucune action enregistrée.</p>;
  }

  return (
    <div>
      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Action</th>
              <th>Acteur</th>
              <th>Cible</th>
              <th>Détails</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((r) => {
              const a = ACTIONS[r.action];
              return (
                <tr key={r.id}>
                  <td className="tnum">{new Date(r.created_at).toLocaleString("fr-FR")}</td>
                  <td>
                    <span className="badge">
                      <span className="dot" style={{ background: a?.color ?? "var(--muted)" }} />
                      {a?.label ?? r.action}
                    </span>
                  </td>
                  <td>{r.actor}</td>
                  <td style={mono}>{r.target_id ?? "—"}</td>
                  <td className="muted" style={{ fontSize: "0.8rem", maxWidth: 320, wordBreak: "break-word" }}>
                    {r.metadata ? JSON.stringify(r.metadata) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />
    </div>
  );
}

const mono: React.CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: "0.78rem" };
