"use client";

import { useState } from "react";

interface Props {
  planId: string;
  isFree: boolean;
  authed: boolean;
  isCurrent: boolean;
  isContact?: boolean;
  contactEmail?: string;
}

export default function PlanButton({ planId, isFree, authed, isCurrent, isContact, contactEmail }: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose() {
    if (!authed) {
      window.location.href = "/signup";
      return;
    }
    setPending(true);
    setError(null);

    const endpoint = isFree ? "/api/billing/select-free" : "/api/billing/checkout";
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      window.location.href = isFree ? body.data.redirect || "/app/billing" : body.data.url;
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  if (isContact) {
    const href = `mailto:${contactEmail ?? ""}?subject=${encodeURIComponent("Demande plan Enterprise")}`;
    return (
      <a href={href} className="btn btn-ghost" style={{ width: "100%" }}>
        Nous contacter
      </a>
    );
  }

  if (isCurrent) {
    return (
      <button disabled className="btn btn-ghost" style={{ width: "100%" }}>
        Plan actuel
      </button>
    );
  }

  return (
    <div>
      <button onClick={choose} disabled={pending} className="btn btn-primary" style={{ width: "100%" }}>
        {pending ? "..." : isFree ? "Choisir" : "S'abonner"}
      </button>
      {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem" }}>{error}</p>}
    </div>
  );
}
