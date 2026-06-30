"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Lets the user schedule cancellation of their subscription at period end (no
 * further charge, access kept until then) or resume a scheduled cancellation.
 */
export default function CancelSubscriptionForm({
  scheduledCancel,
  periodEnd,
}: {
  scheduledCancel: boolean;
  periodEnd: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(cancel: boolean) {
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/billing/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cancel }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      setConfirming(false);
      router.refresh();
    } catch {
      setError("Impossible de contacter le serveur");
    } finally {
      setPending(false);
    }
  }

  const endLabel = periodEnd
    ? new Date(periodEnd).toLocaleDateString("fr-FR")
    : null;

  if (scheduledCancel) {
    return (
      <div style={{ marginTop: "1rem" }}>
        <p style={{ color: "var(--warning)", margin: "0 0 0.6rem", fontSize: "0.9rem" }}>
          Résiliation programmée{endLabel ? ` — accès jusqu'au ${endLabel}` : ""}. Aucun
          nouveau prélèvement ne sera effectué.
        </p>
        <button onClick={() => submit(false)} disabled={pending} className="btn btn-ghost btn-sm">
          {pending ? "..." : "Reprendre mon abonnement"}
        </button>
        {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem", marginBottom: 0 }}>{error}</p>}
      </div>
    );
  }

  return (
    <div style={{ marginTop: "1rem" }}>
      {confirming ? (
        <div style={{ display: "grid", gap: "0.6rem", maxWidth: 420 }}>
          <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
            Votre abonnement restera actif jusqu&apos;à la fin de la période en cours
            {endLabel ? ` (${endLabel})` : ""}, puis sera résilié sans nouveau prélèvement.
          </p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button onClick={() => submit(true)} disabled={pending} className="btn btn-danger btn-sm">
              {pending ? "..." : "Confirmer la résiliation"}
            </button>
            <button onClick={() => setConfirming(false)} disabled={pending} className="btn btn-ghost btn-sm">
              Annuler
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)} className="btn btn-ghost btn-sm">
          Résilier mon abonnement
        </button>
      )}
      {error && <p style={{ color: "var(--danger)", fontSize: "0.85rem", marginBottom: 0 }}>{error}</p>}
    </div>
  );
}
