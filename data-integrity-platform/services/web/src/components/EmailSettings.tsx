"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * E-mail management: shows verification status, lets the user resend the
 * verification link, and change their address (with password confirmation).
 */
export default function EmailSettings({ email, verified }: { email: string; verified: boolean }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState<"resend" | "change" | null>(null);
  const [showChange, setShowChange] = useState(false);

  async function resend() {
    setMsg(null);
    setPending("resend");
    try {
      const res = await fetch("/api/account/email/resend", { method: "POST" });
      const body = await res.json();
      if (!res.ok) setMsg({ type: "err", text: body.error || "Erreur" });
      else setMsg({ type: "ok", text: "Lien de vérification envoyé." });
    } catch {
      setMsg({ type: "err", text: "Impossible de contacter le serveur" });
    } finally {
      setPending(null);
    }
  }

  async function changeEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    setPending("change");
    const form = e.currentTarget;
    const data = new FormData(form);
    try {
      const res = await fetch("/api/account/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_email: data.get("new_email"),
          password: data.get("password"),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: body.error || "Erreur" });
      } else {
        setMsg({ type: "ok", text: "Adresse mise à jour. Un lien de vérification a été envoyé." });
        form.reset();
        setShowChange(false);
        router.refresh();
      }
    } catch {
      setMsg({ type: "err", text: "Impossible de contacter le serveur" });
    } finally {
      setPending(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: "0.85rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
        <span style={{ fontSize: "0.95rem" }}>{email}</span>
        {verified ? (
          <span className="badge">
            <span className="dot" style={{ background: "var(--success)" }} />
            Vérifiée
          </span>
        ) : (
          <span className="badge">
            <span className="dot" style={{ background: "var(--warning)" }} />
            Non vérifiée
          </span>
        )}
      </div>

      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
        {!verified && (
          <button type="button" className="btn btn-ghost btn-sm" disabled={pending !== null} onClick={resend}>
            {pending === "resend" ? "…" : "Renvoyer le lien de vérification"}
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowChange((v) => !v)}>
          {showChange ? "Annuler" : "Changer d'adresse"}
        </button>
      </div>

      {showChange && (
        <form onSubmit={changeEmail} style={{ display: "grid", gap: "0.75rem", maxWidth: 360, marginTop: "0.25rem" }}>
          <label style={label}>
            Nouvelle adresse e-mail
            <input name="new_email" type="email" required className="input" autoComplete="email" />
          </label>
          <label style={label}>
            Mot de passe actuel
            <input name="password" type="password" required className="input" autoComplete="current-password" />
          </label>
          <button type="submit" className="btn btn-primary btn-sm" disabled={pending !== null} style={{ justifySelf: "start" }}>
            {pending === "change" ? "…" : "Mettre à jour l'adresse"}
          </button>
        </form>
      )}

      {msg && (
        <p style={{ color: msg.type === "ok" ? "var(--success)" : "var(--danger)", margin: 0, fontSize: "0.9rem" }}>
          {msg.text}
        </p>
      )}
    </div>
  );
}

const label: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.3rem",
  fontSize: "0.85rem",
  color: "var(--muted)",
};
