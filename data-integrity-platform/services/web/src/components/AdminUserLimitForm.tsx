"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Value treated as "unlimited" by the UI (mirrors the proof backfill ceiling).
const UNLIMITED = 1_000_000;

/**
 * Inline editor letting an admin adjust a user's monthly write AND proof limits.
 * The "∞" button sets both to an effectively-unlimited value (e.g. for an admin
 * account). Disabled when the user has no provisioned API key (no active plan).
 */
export default function AdminUserLimitForm({
  userId,
  writeLimit,
  proofLimit,
  writeFloor = 1,
  proofFloor = 1,
}: {
  userId: string;
  writeLimit: number | null;
  proofLimit: number | null;
  // Minimum values the admin cannot go below (the user's subscription plan).
  writeFloor?: number;
  proofFloor?: number;
}) {
  const router = useRouter();
  const [writes, setWrites] = useState(writeLimit?.toString() ?? "");
  const [proofs, setProofs] = useState(proofLimit?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (writeLimit === null && proofLimit === null) {
    return <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>—</span>;
  }

  async function save(payload: { monthly_write_limit?: number; monthly_proof_limit?: number }) {
    setError(null);
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/limit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Échec");
        return;
      }
      router.refresh();
    } catch {
      setError("Erreur réseau");
    } finally {
      setSaving(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(writes);
    const p = Number(proofs);
    if (!Number.isInteger(w) || w < 1 || !Number.isInteger(p) || p < 1) {
      setError("Entiers ≥ 1");
      return;
    }
    if (w < writeFloor || p < proofFloor) {
      setError(`Min. abonnement : ${writeFloor} écritures / ${proofFloor} preuves`);
      return;
    }
    void save({ monthly_write_limit: w, monthly_proof_limit: p });
  }

  function setUnlimited() {
    setWrites(String(UNLIMITED));
    setProofs(String(UNLIMITED));
    void save({ monthly_write_limit: UNLIMITED, monthly_proof_limit: UNLIMITED });
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: "0.3rem", minWidth: 170 }}>
      <label style={row}>
        <span style={lbl}>Écritures</span>
        <input
          type="number" min={writeFloor} value={writes}
          onChange={(e) => setWrites(e.target.value)}
          className="input tnum" style={inputStyle}
          title={`Minimum (abonnement) : ${writeFloor}`}
        />
      </label>
      <label style={row}>
        <span style={lbl}>Preuves</span>
        <input
          type="number" min={proofFloor} value={proofs}
          onChange={(e) => setProofs(e.target.value)}
          className="input tnum" style={inputStyle}
          title={`Minimum (abonnement) : ${proofFloor}`}
        />
      </label>
      <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
        <button type="submit" disabled={saving} className="btn btn-ghost btn-sm">
          {saving ? "…" : "OK"}
        </button>
        <button
          type="button" disabled={saving} onClick={setUnlimited}
          className="btn btn-ghost btn-sm" title="Rendre illimité"
        >
          ∞
        </button>
        {error && <span style={{ color: "var(--danger)", fontSize: "0.72rem" }}>{error}</span>}
      </div>
    </form>
  );
}

const row: React.CSSProperties = { display: "flex", gap: "0.4rem", alignItems: "center", justifyContent: "space-between" };
const lbl: React.CSSProperties = { fontSize: "0.72rem", color: "var(--muted)" };
const inputStyle: React.CSSProperties = { width: 92, padding: "0.3rem 0.45rem", fontSize: "0.82rem" };
