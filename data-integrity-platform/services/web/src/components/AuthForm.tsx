"use client";

import { useState } from "react";

interface Props {
  endpoint: string;
  submitLabel: string;
  footer: React.ReactNode;
}

export default function AuthForm({ endpoint, submitLabel, footer }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const form = new FormData(e.currentTarget);
    const payload = {
      email: form.get("email"),
      password: form.get("password"),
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
