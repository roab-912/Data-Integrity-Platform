"use client";

import { useState } from "react";
import Link from "next/link";
import type { Entry } from "@/lib/client-api";
import StatusBadge from "@/components/StatusBadge";

const PAGE_SIZE = 12;

/** Entries table with client-side pagination once the list grows large. */
export default function EntriesTable({ entries }: { entries: Entry[] }) {
  const [page, setPage] = useState(0);

  if (entries.length === 0) {
    return <p className="muted">Aucune écriture pour le moment.</p>;
  }

  const pageCount = Math.ceil(entries.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const visible = entries.slice(start, start + PAGE_SIZE);
  const paginated = entries.length > PAGE_SIZE;

  return (
    <div>
      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Identifiant</th>
              <th>Statut</th>
              <th>Tags</th>
              <th>Empreinte</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.created_at).toLocaleString("fr-FR")}</td>
                <td style={mono}>{e.id}</td>
                <td><StatusBadge status={e.status} /></td>
                <td>{e.tags.join(", ") || "—"}</td>
                <td style={mono}>{e.data_hash}</td>
                <td>
                  <Link href={`/app/entries/${e.id}`} className="btn btn-ghost btn-sm">
                    Détails
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paginated && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.85rem" }}>
          <span className="muted" style={{ fontSize: "0.85rem" }}>
            {start + 1}–{Math.min(start + PAGE_SIZE, entries.length)} sur {entries.length}
          </span>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button
              className="btn btn-ghost btn-sm"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              ← Précédent
            </button>
            <button
              className="btn btn-ghost btn-sm"
              disabled={page >= pageCount - 1}
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            >
              Suivant →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  fontSize: "0.78rem",
  color: "var(--muted)",
  whiteSpace: "nowrap",
};
