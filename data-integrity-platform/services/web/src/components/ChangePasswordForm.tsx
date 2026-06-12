"use client";

import { useState } from "react";

export default function ChangePasswordForm() {
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    setPending(true);

    const form = e.currentTarget;
    const data = new FormData(form);
    const payload = {
      current_password: data.get("current_password"),
      new_password: data.get("new_password"),
    };

    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: body.error || "Une erreur est survenue" });
      } else {
        setMsg({ type: "ok", text: "Mot de passe mis à jour." });
        form.reset();
      }
    } catch {
      setMsg({ type: "err", text: "Impossible de contacter le serveur" });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 360 }}>
      <label style={label}>
        Mot de passe actuel
        <input name="current_password" type="password" required autoComplete="current-password" className="input" />
      </label>
      <label style={label}>
        Nouveau mot de passe
        <input name="new_password" type="password" required minLength={8} autoComplete="new-password" className="input" />
      </label>

      {msg && (
        <p style={{ color: msg.type === "ok" ? "var(--success)" : "var(--danger)", margin: 0 }}>{msg.text}</p>
      )}

      <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
        {pending ? "..." : "Mettre à jour"}
      </button>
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
