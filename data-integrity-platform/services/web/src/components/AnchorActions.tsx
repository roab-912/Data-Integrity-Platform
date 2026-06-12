"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Action =
  | { kind: "trigger"; layer: "l2" | "l1" }
  | { kind: "retry"; layer: "l2" | "l1" | "all" };

/** Admin buttons to trigger anchoring runs and retry failed transactions. */
export default function AnchorActions() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(id: string, action: Action) {
    setBusy(id);
    setMessage(null);
    const path =
      action.kind === "trigger" ? "/api/admin/anchors/trigger" : "/api/admin/anchors/retry";
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ layer: action.layer }),
      });
      const body = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: body.error || "Échec" });
        return;
      }
      setMessage({ ok: true, text: summarize(action, body.data) });
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Erreur réseau" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        <button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => run("t-l2", { kind: "trigger", layer: "l2" })}>
          {busy === "t-l2" ? "…" : "Déclencher L2"}
        </button>
        <button className="btn btn-primary btn-sm" disabled={busy !== null} onClick={() => run("t-l1", { kind: "trigger", layer: "l1" })}>
          {busy === "t-l1" ? "…" : "Déclencher L1"}
        </button>
        <button className="btn btn-ghost btn-sm" disabled={busy !== null} onClick={() => run("r-all", { kind: "retry", layer: "all" })}>
          {busy === "r-all" ? "…" : "Réessayer (tout)"}
        </button>
      </div>
      {message && (
        <p style={{ marginTop: "0.85rem", color: message.ok ? "var(--success)" : "var(--danger)", fontSize: "0.85rem" }}>
          {message.text}
        </p>
      )}
    </div>
  );
}

function summarize(action: Action, data: unknown): string {
  const d = (data ?? {}) as { anchored?: boolean; retried?: number };
  if (action.kind === "retry") {
    return `Réessais lancés : ${d.retried ?? 0} transaction(s).`;
  }
  return d.anchored
    ? `Ancrage ${action.layer.toUpperCase()} créé.`
    : `Aucune donnée à ancrer en ${action.layer.toUpperCase()}.`;
}
