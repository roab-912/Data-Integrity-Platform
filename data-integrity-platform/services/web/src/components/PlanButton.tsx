"use client";

import { useState } from "react";

interface Props {
  planId: string;
  authed: boolean;
  isCurrent: boolean;
  billing?: "monthly" | "annual";
  isContact?: boolean;
  contactEmail?: string;
}

export default function PlanButton({
  planId,
  authed,
  isCurrent,
  billing = "monthly",
  isContact,
  contactEmail,
}: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function subscribe() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId, billing }),
      });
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

  // Visitors start with a 14-day trial via signup; authenticated users subscribe.
  if (!authed) {
    return (
      <a href="/signup" className="btn btn-primary" style={{ width: "100%" }}>
        Essai 14 jours
      </a>
    );
  }

  return (
    <div>
      <button onClick={subscribe} disabled={pending} className="btn btn-primary" style={{ width: "100%" }}>
        {pending ? "..." : "S'abonner"}
      </button>
      {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem" }}>{error}</p>}
    </div>
  );
}
