"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Inline editor letting an admin adjust a user's monthly write limit.
 * Disabled when the user has no provisioned API key (no active plan).
 */
export default function AdminUserLimitForm({
  userId,
  currentLimit,
}: {
  userId: string;
  currentLimit: number | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(currentLimit?.toString() ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (currentLimit === null) {
    return <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>—</span>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const limit = Number(value);
    if (!Number.isInteger(limit) || limit < 1) {
      setError("Entier ≥ 1");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/limit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ monthly_write_limit: limit }),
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

  return (
    <form onSubmit={submit} style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
      <input
        type="number"
        min={1}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="input tnum"
        style={{ width: 100, padding: "0.35rem 0.5rem", fontSize: "0.85rem" }}
      />
      <button type="submit" disabled={saving} className="btn btn-ghost btn-sm">
        {saving ? "…" : "OK"}
      </button>
      {error && <span style={{ color: "var(--danger)", fontSize: "0.75rem" }}>{error}</span>}
    </form>
  );
}
