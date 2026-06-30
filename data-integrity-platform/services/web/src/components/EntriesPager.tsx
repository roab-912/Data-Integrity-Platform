"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Entry, ListEntriesResult } from "@/lib/client-api";
import StatusBadge from "@/components/StatusBadge";

/**
 * Server-backed, cursor-paginated documents list (newest first). Scales to
 * thousands of entries: only 50 are fetched at a time and "Charger plus" pulls
 * the next page via the keyset cursor. While any loaded document is still
 * "pending", the first page is polled so statuses update without losing the
 * pages already loaded.
 */
export default function EntriesPager({ status }: { status: string }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [cursor, setCursor] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = useCallback(
    async (afterCursor: number | null): Promise<ListEntriesResult> => {
      const qs = new URLSearchParams();
      if (status) qs.set("status", status);
      if (afterCursor != null) qs.set("cursor", String(afterCursor));
      const res = await fetch(`/api/app/entries?${qs.toString()}`, { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Chargement impossible");
      return body.data as ListEntriesResult;
    },
    [status],
  );

  // Initial load + reload whenever the status filter changes.
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchPage(null)
      .then((data) => {
        if (!active) return;
        setEntries(data.entries);
        setCursor(data.next_cursor);
        setHasMore(data.has_more);
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchPage]);

  // Poll the first page while something is pending, merging fresh statuses into
  // the already-loaded list and prepending any brand-new documents on top.
  const entriesRef = useRef(entries);
  entriesRef.current = entries;
  const hasPending = entries.some((e) => e.status === "pending");
  useEffect(() => {
    if (!hasPending) return;
    const id = setInterval(async () => {
      try {
        const data = await fetchPage(null);
        const known = new Map(entriesRef.current.map((e) => [e.id, e]));
        const fresh = data.entries.filter((e) => !known.has(e.id));
        setEntries((prev) => {
          const updated = prev.map((e) => data.entries.find((n) => n.id === e.id) ?? e);
          return [...fresh, ...updated];
        });
      } catch {
        /* transient — keep the current view */
      }
    }, 5000);
    return () => clearInterval(id);
  }, [hasPending, fetchPage]);

  async function loadMore() {
    if (cursor == null || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await fetchPage(cursor);
      setEntries((prev) => [...prev, ...data.entries]);
      setCursor(data.next_cursor);
      setHasMore(data.has_more);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading) return <p className="muted" style={{ marginTop: "1.25rem" }}>Chargement…</p>;
  if (error) return <p style={{ color: "var(--danger)", marginTop: "1.25rem" }}>{error}</p>;
  if (entries.length === 0) {
    return <p className="muted" style={{ marginTop: "1.25rem" }}>Aucun document protégé pour le moment.</p>;
  }

  return (
    <div>
      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Référence</th>
              <th>Statut</th>
              <th>Mots-clés</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.created_at).toLocaleString("fr-FR")}</td>
                <td style={mono}>{e.id}</td>
                <td><StatusBadge status={e.status} /></td>
                <td>{e.tags.join(", ") || "—"}</td>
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

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.85rem", gap: "1rem" }}>
        <span className="muted" style={{ fontSize: "0.85rem" }}>
          {entries.length} document{entries.length > 1 ? "s" : ""} affiché{entries.length > 1 ? "s" : ""}
          {hasMore ? " (les plus récents)" : ""}
        </span>
        {hasMore && (
          <button className="btn btn-ghost btn-sm" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? "Chargement…" : "Charger plus"}
          </button>
        )}
      </div>
    </div>
  );
}

const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  fontSize: "0.78rem",
  color: "var(--muted)",
  whiteSpace: "nowrap",
};
