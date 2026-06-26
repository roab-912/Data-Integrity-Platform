"use client";

import { useState } from "react";
import type { ProofJob } from "@/lib/client-api";
import StatusBadge from "@/components/StatusBadge";

const PAGE_SIZE = 8;

/** Short date (no time) for the filters column. */
function fmtDate(value: string): string {
  const d = new Date(value);
  return isNaN(d.getTime()) ? value : d.toLocaleDateString("fr-FR");
}

interface ParsedFilters {
  period: string | null;
  tags: string[];
  tagsMode: "et" | "ou";
  entryIds: number;
}

/** Extracts the human-readable filters a proof was generated with. */
function parseFilters(filters: Record<string, unknown>): ParsedFilters {
  const from = typeof filters.from === "string" ? filters.from : null;
  const to = typeof filters.to === "string" ? filters.to : null;
  let period: string | null = null;
  if (from && to) period = `Du ${fmtDate(from)} au ${fmtDate(to)}`;
  else if (from) period = `Depuis le ${fmtDate(from)}`;
  else if (to) period = `Jusqu'au ${fmtDate(to)}`;

  const tags = Array.isArray(filters.tags)
    ? (filters.tags.filter((t) => typeof t === "string") as string[])
    : [];
  const tagsMode = filters.tags_mode === "or" ? "ou" : "et";
  const entryIds = Array.isArray(filters.entry_ids) ? filters.entry_ids.length : 0;

  return { period, tags, tagsMode, entryIds };
}

function FiltersCell({ filters }: { filters: Record<string, unknown> }) {
  const { period, tags, tagsMode, entryIds } = parseFilters(filters);

  if (!period && tags.length === 0 && entryIds === 0) {
    return <span className="muted">Toutes les écritures</span>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem", fontSize: "0.82rem" }}>
      {period && <span>{period}</span>}
      {tags.length > 0 && (
        <span style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem", alignItems: "center" }}>
          {tags.map((t) => (
            <span key={t} style={tagChip}>{t}</span>
          ))}
          {tags.length > 1 && <span className="muted">({tagsMode})</span>}
        </span>
      )}
      {entryIds > 0 && (
        <span className="muted">{entryIds} écriture(s) ciblée(s)</span>
      )}
    </div>
  );
}

const tagChip: React.CSSProperties = {
  background: "var(--accent-soft)",
  color: "var(--accent-strong)",
  borderRadius: 999,
  padding: "0.1rem 0.5rem",
  fontSize: "0.75rem",
  whiteSpace: "nowrap",
};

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
              <th>Filtres</th>
              <th>Téléchargement</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((j) => (
              <tr key={j.job_id}>
                <td>{new Date(j.created_at).toLocaleString("fr-FR")}</td>
                <td><StatusBadge status={j.status} /></td>
                <td className="tnum">{j.entries_count ?? "—"}</td>
                <td><FiltersCell filters={j.filters} /></td>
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
