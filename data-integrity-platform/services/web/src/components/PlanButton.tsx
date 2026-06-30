"use client";

import { useState } from "react";

interface Props {
  planId: string;
  authed: boolean;
  isCurrent: boolean;
  billing?: "monthly" | "annual";
  isContact?: boolean;
  contactEmail?: string;
  /** Display name of this plan (used in the trial-change confirmation). */
  planName?: string;
  /** Formatted price for the selected billing, e.g. "690 € / mois". */
  priceLabel?: string;
  /** Whether the user is currently in a free trial (triggers a confirm pop-up). */
  trialing?: boolean;
}

export default function PlanButton({
  planId,
  authed,
  isCurrent,
  billing = "monthly",
  isContact,
  contactEmail,
  planName,
  priceLabel,
  trialing,
}: Props) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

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
        setConfirming(false);
        return;
      }
      window.location.href = body.data.url;
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  function onSubscribeClick() {
    // Changing plans while on a trial ends the trial immediately and bills the
    // new plan now — confirm explicitly first.
    if (trialing) setConfirming(true);
    else subscribe();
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
      <button onClick={onSubscribeClick} disabled={pending} className="btn btn-primary" style={{ width: "100%" }}>
        {pending ? "..." : "S'abonner"}
      </button>
      {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem" }}>{error}</p>}

      {confirming && (
        <div style={overlay} role="dialog" aria-modal="true" aria-labelledby="plan-change-title">
          <div className="card" style={{ maxWidth: 440, width: "100%" }}>
            <h2 id="plan-change-title" style={{ fontSize: "1.25rem", margin: "0 0 0.6rem" }}>
              Changer d&apos;offre pendant votre essai
            </h2>
            <p className="muted" style={{ margin: "0 0 1rem", fontSize: "0.92rem" }}>
              Vous êtes en <strong>période d&apos;essai gratuite</strong>. En passant à l&apos;offre{" "}
              <strong>{planName}</strong>, votre essai <strong>se termine automatiquement</strong> et
              le nouvel abonnement démarre immédiatement.
            </p>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                gap: "0.5rem",
                padding: "0.75rem 1rem",
                borderRadius: 12,
                background: "var(--accent-soft)",
                border: "1px solid var(--accent)",
                marginBottom: "0.6rem",
              }}
            >
              <span style={{ color: "var(--muted)", fontSize: "0.9rem" }}>Nouveau paiement</span>
              <strong className="tnum" style={{ fontSize: "1.15rem" }}>{priceLabel}</strong>
            </div>
            <p className="muted" style={{ margin: "0 0 1.25rem", fontSize: "0.8rem" }}>
              Facturé dès maintenant (au prorata de la période en cours), puis à chaque
              échéance. Résiliable à tout moment.
            </p>

            {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem", marginTop: 0 }}>{error}</p>}

            <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirming(false)}
                disabled={pending}
              >
                Annuler
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={subscribe}
                disabled={pending}
              >
                {pending ? "..." : "Confirmer le changement"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const overlay: React.CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(8, 12, 18, 0.55)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "5vh 1rem",
  zIndex: 100,
};
