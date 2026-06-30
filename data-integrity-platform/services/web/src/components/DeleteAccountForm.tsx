"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const CONFIRM_WORD = "SUPPRIMER";

/**
 * Danger-zone control to self-delete an account. Admins are refused up front
 * (the server enforces it too) to avoid leaving the platform without an admin.
 */
export default function DeleteAccountForm({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isAdmin) {
    return (
      <p style={{ color: "var(--danger)", margin: 0, fontSize: "0.9rem" }}>
        Un administrateur ne peut pas supprimer son compte, afin d&apos;éviter de laisser la
        plateforme sans administrateur.
      </p>
    );
  }

  async function onDelete() {
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || "Échec de la suppression");
        setPending(false);
        return;
      }
      router.push("/");
    } catch {
      setError("Impossible de contacter le serveur");
      setPending(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: "0.85rem" }}>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>
        Cette action est <strong>irréversible</strong>. Vos données en clair (contenu des documents
        et mots-clés) ainsi que vos preuves seront définitivement effacées ; seules les empreintes
        cryptographiques sont conservées pour préserver l&apos;intégrité des arbres. Votre clé API
        sera révoquée et votre abonnement annulé.
      </p>

      <label style={{ fontSize: "0.85rem", color: "var(--muted)", display: "grid", gap: "0.3rem", maxWidth: 320 }}>
        Tapez <strong>{CONFIRM_WORD}</strong> pour confirmer
        <input
          className="input"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder={CONFIRM_WORD}
          autoComplete="off"
        />
      </label>

      <div>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          disabled={confirm !== CONFIRM_WORD || pending}
          onClick={onDelete}
        >
          {pending ? "Suppression…" : "Supprimer définitivement mon compte"}
        </button>
      </div>

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}
    </div>
  );
}
