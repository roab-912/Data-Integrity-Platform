"use client";

import { useState } from "react";

export default function PortalButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      window.location.href = body.data.url;
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  return (
    <div>
      <button onClick={open} disabled={pending} className="btn btn-ghost">
        {pending ? "..." : "Gérer le paiement"}
      </button>
      {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem", marginBottom: 0 }}>{error}</p>}
    </div>
  );
}
