"use client";

import { useState, type Dispatch, type SetStateAction } from "react";

export interface PagerState {
  page: number;
  setPage: Dispatch<SetStateAction<number>>;
  pageCount: number;
  start: number;
  pageSize: number;
  total: number;
}

/** Client-side pagination over an in-memory list (same UX as the user tables). */
export function usePaged<T>(items: T[], pageSize: number): PagerState & { visible: T[] } {
  const [page, setPage] = useState(0);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const start = safePage * pageSize;
  const visible = items.slice(start, start + pageSize);
  return { page: safePage, setPage, pageCount, start, pageSize, total, visible };
}

/** Prev/next controls + "X–Y sur N" counter. Hidden when a single page fits. */
export function Pager({ page, setPage, pageCount, start, pageSize, total }: PagerState) {
  if (total <= pageSize) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "0.85rem" }}>
      <span className="muted" style={{ fontSize: "0.85rem" }}>
        {start + 1}–{Math.min(start + pageSize, total)} sur {total}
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
  );
}
