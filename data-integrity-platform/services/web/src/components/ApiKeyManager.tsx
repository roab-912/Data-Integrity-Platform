"use client";

import { useState } from "react";

export default function ApiKeyManager() {
  const [key, setKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [justRotated, setJustRotated] = useState(false);

  async function reveal() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/api-key");
      const body = await res.json();
      if (!res.ok) setError(body.error || "Erreur");
      else {
        setKey(body.data.api_key);
        setJustRotated(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function rotate() {
    if (!confirm("Renouveler la clé invalidera l'ancienne immédiatement. Continuer ?")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/api-key/rotate", { method: "POST" });
      const body = await res.json();
      if (!res.ok) setError(body.error || "Erreur");
      else {
        setKey(body.data.api_key);
        setJustRotated(true);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 620 }}>
      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        <button onClick={reveal} disabled={busy} className="btn btn-primary">
          Révéler la clé
        </button>
        <button onClick={rotate} disabled={busy} className="btn btn-ghost">
          Renouveler la clé
        </button>
      </div>

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

      {key && (
        <div style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "1rem", background: "var(--surface-2)" }}>
          {justRotated && (
            <p style={{ color: "var(--warning)", marginTop: 0, fontSize: "0.85rem" }}>
              Nouvelle clé — l&apos;ancienne est désormais invalide. Copiez-la maintenant.
            </p>
          )}
          <code style={{ wordBreak: "break-all", fontSize: "0.9rem" }}>{key}</code>
        </div>
      )}

      <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: 0 }}>
        Utilisez cette clé dans l&apos;en-tête <code>x-api-key</code> pour appeler l&apos;API
        directement. Ne la partagez pas.
      </p>
    </div>
  );
}
