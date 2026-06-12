"use client";

import { useState } from "react";
import type { ProofJob } from "@/lib/client-api";
import StatusBadge from "@/components/StatusBadge";

const PAGE_SIZE = 8;

/** Proof jobs table with client-side pagination once the list grows large. */
export default function ProofsTable({ jobs }: { jobs: ProofJob[] }) {
  const [page, setPage] = useState(0);

  if (jobs.length === 0) {
    return <p className="muted">Aucune preuve générée pour le moment.</p>;
  }

  const pageCount = Math.ceil(jobs.length / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const visible = jobs.slice(start, start + PAGE_SIZE);
  const paginated = jobs.length > PAGE_SIZE;

  return (
    <div>
      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Statut</th>
              <th>Écritures</th>
              <th>Téléchargement</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((j) => (
              <tr key={j.job_id}>
                <td>{new Date(j.created_at).toLocaleString("fr-FR")}</td>
                <td><StatusBadge status={j.status} /></td>
                <td className="tnum">{j.entries_count ?? "—"}</td>
                <td>
                  {j.status === "ready" ? (
                    <a href={`/api/app/proofs/${j.job_id}/download`}>Télécharger</a>
                  ) : j.status === "failed" ? (
                    <span style={{ color: "var(--danger)" }}>{j.error || "Échec"}</span>
                  ) : (
                    <span className="muted">En cours…</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {paginated && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.85rem" }}>
          <span className="muted" style={{ fontSize: "0.85rem" }}>
            {start + 1}–{Math.min(start + PAGE_SIZE, jobs.length)} sur {jobs.length}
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
