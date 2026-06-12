"use client";

import { useState } from "react";

export default function EntryForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const data = new FormData(e.currentTarget);
    const raw = String(data.get("payload") || "");
    const tags = String(data.get("tags") || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      setError("Le payload doit être un JSON valide");
      return;
    }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      setError("Le payload doit être un objet JSON");
      return;
    }

    setPending(true);
    try {
      const res = await fetch("/api/app/entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload, tags }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      window.location.href = `/app/entries/${body.data.id}`;
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 600 }}>
      <label style={label}>
        Données (JSON)
        <textarea
          name="payload"
          required
          rows={8}
          defaultValue={'{\n  "document": "facture-2026-001",\n  "montant": 1250.0\n}'}
          className="input"
          style={{ fontFamily: "ui-monospace, monospace", resize: "vertical" }}
        />
      </label>
      <label style={label}>
        Tags (séparés par des virgules)
        <input name="tags" type="text" placeholder="facture, 2026" className="input" />
      </label>

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

      <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
        {pending ? "Envoi..." : "Soumettre l'écriture"}
      </button>
    </form>
  );
}

const label: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
  fontSize: "0.9rem",
  color: "var(--muted)",
};
