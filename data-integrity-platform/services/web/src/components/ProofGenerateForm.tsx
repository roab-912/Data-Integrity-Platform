"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProofGenerateForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const form = e.currentTarget;
    const data = new FormData(form);
    const from = String(data.get("from") || "").trim();
    const to = String(data.get("to") || "").trim();
    const tags = String(data.get("tags") || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: Record<string, unknown> = {};
    if (from) payload.from = new Date(from).toISOString();
    if (to) payload.to = new Date(to).toISOString();
    if (tags.length) payload.tags = tags;

    try {
      const res = await fetch("/api/app/proofs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      form.reset();
      setPending(false);
      router.refresh();
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
      <label style={label}>
        Du
        <input name="from" type="date" className="input" />
      </label>
      <label style={label}>
        Au
        <input name="to" type="date" className="input" />
      </label>
      <label style={label}>
        Tags (virgules)
        <input name="tags" type="text" placeholder="facture" className="input" />
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary">
        {pending ? "..." : "Générer une preuve"}
      </button>
      {error && <p style={{ color: "var(--danger)", margin: 0, width: "100%" }}>{error}</p>}
    </form>
  );
}

const label: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.3rem",
  fontSize: "0.8rem",
  color: "var(--muted)",
};
