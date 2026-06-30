"use client";

import { useState } from "react";
import { WORKSPACES, type Workspace } from "@/lib/templates";

interface Props {
  endpoint: string;
  submitLabel: string;
  footer: React.ReactNode;
  /** When true, asks the user to pick a workspace (signup). */
  collectWorkspace?: boolean;
  /** When true, confirms the 14-day free trial with a pop-up after signup. */
  trialNotice?: boolean;
}

export default function AuthForm({ endpoint, submitLabel, footer, collectWorkspace, trialNotice }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [trialStarted, setTrialStarted] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace>("rh_finance");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(e.currentTarget);
    const payload = {
      email: form.get("email"),
      password: form.get("password"),
      ...(collectWorkspace ? { workspace } : {}),
    };

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        // Abort the request if the server doesn't answer within 15s (standard
        // client-side connection timeout) instead of spinning indefinitely.
        signal: AbortSignal.timeout(15_000),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        setPending(false);
        return;
      }
      // Coming from pricing → confirm the trial start with a pop-up first.
      // The navigation then happens when the user dismisses it.
      if (trialNotice) {
        setTrialStarted(true);
        return;
      }
      // Full navigation so the new session cookie is picked up by the server.
      window.location.href = "/app";
    } catch (err) {
      setError(
        err instanceof DOMException && err.name === "TimeoutError"
          ? "Délai de connexion dépassé. Vérifiez votre réseau et réessayez."
          : "Impossible de contacter le serveur",
      );
      setPending(false);
    }
  }

  if (trialStarted) {
    return (
      <div style={overlay} role="dialog" aria-modal="true" aria-labelledby="trial-title">
        <div className="card" style={{ maxWidth: 440, width: "100%", textAlign: "center" }}>
          <div
            aria-hidden
            style={{
              width: 56,
              height: 56,
              margin: "0 auto 1rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "50%",
              background: "var(--accent-soft)",
              color: "var(--accent)",
              fontSize: "1.6rem",
            }}
          >
            🎉
          </div>
          <h2 id="trial-title" style={{ fontSize: "1.4rem", margin: "0 0 0.5rem" }}>
            Votre compte est créé&nbsp;!
          </h2>
          <p className="muted" style={{ margin: "0 0 1.5rem" }}>
            Choisissez une offre pour démarrer vos <strong>14 jours d&apos;essai gratuit</strong> :
            aucun prélèvement pendant l&apos;essai et résiliable à tout moment. La période d&apos;essai
            débute au choix de l&apos;offre.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: "100%" }}
            onClick={() => {
              window.location.href = "/app/billing";
            }}
          >
            Choisir mon offre
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <label style={label}>
        Email
        <input name="email" type="email" required autoComplete="email" className="input" />
      </label>
      <label style={label}>
        Mot de passe
        <input
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="current-password"
          className="input"
        />
      </label>

      {collectWorkspace && (
        <div style={label}>
          Espace de travail
          <div style={{ display: "grid", gap: "0.5rem" }}>
            {WORKSPACES.map((w) => {
              const active = workspace === w.id;
              return (
                <button
                  type="button"
                  key={w.id}
                  onClick={() => setWorkspace(w.id)}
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
        </div>
      )}

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

      <button type="submit" disabled={pending} className="btn btn-primary" style={{ width: "100%" }}>
        {pending ? "..." : submitLabel}
      </button>

      <p style={{ color: "var(--muted)", fontSize: "0.9rem", margin: 0 }}>{footer}</p>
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
