"use client";

import { useState } from "react";
import { WORKSPACES, type Workspace } from "@/lib/templates";

export default function WorkspaceSettings({ current }: { current: Workspace | null }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(current);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  async function save(next: Workspace) {
    setWorkspace(next);
    setPending(true);
    setMessage(null);
    const res = await fetch("/api/account/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspace: next }),
    });
    setPending(false);
    if (res.ok) {
      setMessage({ kind: "ok", text: "Espace de travail mis à jour." });
    } else {
      const body = await res.json().catch(() => ({}));
      setMessage({ kind: "err", text: body.error || "Échec de la mise à jour" });
    }
  }

  return (
    <div>
      <p className="muted" style={{ marginTop: 0, fontSize: "0.9rem" }}>
        Détermine les modèles d&apos;écriture prédéfinis qui vous sont proposés.
      </p>
      <div style={{ display: "grid", gap: "0.5rem", maxWidth: 460 }}>
        {WORKSPACES.map((w) => {
          const active = workspace === w.id;
          return (
            <button
              type="button"
              key={w.id}
              disabled={pending}
              onClick={() => save(w.id)}
              style={{
                textAlign: "left",
                border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
                background: active ? "var(--accent-soft)" : "var(--surface)",
                borderRadius: 12,
                padding: "0.7rem 0.9rem",
                cursor: "pointer",
              }}
            >
              <div style={{ fontWeight: 600, color: "var(--fg)" }}>{w.label}</div>
              <div className="muted" style={{ fontSize: "0.82rem" }}>{w.description}</div>
            </button>
          );
        })}
      </div>
      {message && (
        <p style={{ marginBottom: 0, fontSize: "0.85rem", color: message.kind === "ok" ? "var(--success)" : "var(--danger)" }}>
          {message.text}
        </p>
      )}
    </div>
  );
}
