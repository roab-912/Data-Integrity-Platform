"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ProofPreview } from "@/lib/client-api";

interface ProofPayload {
  from?: string;
  to?: string;
  tags?: string[];
}

export default function ProofGenerateForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [pending, setPending] = useState(false);
  // When set, the confirmation popup is open with the matching-entries preview.
  const [confirm, setConfirm] = useState<{ preview: ProofPreview; payload: ProofPayload } | null>(null);
  const [formEl, setFormEl] = useState<HTMLFormElement | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const form = e.currentTarget;
    const data = new FormData(form);
    const from = String(data.get("from") || "").trim();
    const to = String(data.get("to") || "").trim();
    const tags = String(data.get("tags") || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    if (!from && !to && tags.length === 0) {
      setError("Au moins un filtre est requis (période ou tags).");
      return;
    }

    // A <input type="date"> yields "YYYY-MM-DD". Treat the range as inclusive of
    // whole days: "from" starts at 00:00:00 and "to" ends at 23:59:59.999 (UTC).
    // Picking the same date for both therefore covers every entry of that day.
    const payload: ProofPayload = {};
    if (from) payload.from = `${from}T00:00:00.000Z`;
    if (to) payload.to = `${to}T23:59:59.999Z`;
    if (tags.length) payload.tags = tags;

    // Fetch how many entries match BEFORE creating anything, then confirm.
    setPreviewing(true);
    try {
      const res = await fetch("/api/app/proofs/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        return;
      }
      setFormEl(form);
      setConfirm({ preview: body.data as ProofPreview, payload });
    } catch {
      setError("Impossible de contacter le serveur");
    } finally {
      setPreviewing(false);
    }
  }

  async function onConfirm() {
    if (!confirm) return;
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/api/app/proofs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(confirm.payload),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Une erreur est survenue");
        return;
      }
      formEl?.reset();
      setConfirm(null);
      router.refresh();
    } catch {
      setError("Impossible de contacter le serveur");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
        <label style={label}>
          Du
          <input name="from" type="date" className="input" />
        </label>
        <label style={label}>
          Au
          <input name="to" type="date" className="input" />
        </label>
        <label style={label}>
          Tags (virgules)
          <input name="tags" type="text" placeholder="facture" className="input" />
        </label>
        <button type="submit" disabled={previewing} className="btn btn-primary">
          {previewing ? "..." : "Générer une preuve"}
        </button>
        {error && <p style={{ color: "var(--danger)", margin: 0, width: "100%" }}>{error}</p>}
      </form>

      {confirm && (
        <ConfirmDialog
          preview={confirm.preview}
          pending={pending}
          onCancel={() => !pending && setConfirm(null)}
          onConfirm={onConfirm}
        />
      )}
    </>
  );
}

function ConfirmDialog({
  preview,
  pending,
  onCancel,
  onConfirm,
}: {
  preview: ProofPreview;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const count = preview.entries_count;
  const empty = count === 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirmer la génération de preuve"
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius)",
          boxShadow: "var(--shadow)",
          padding: "1.5rem",
          maxWidth: 460,
          width: "100%",
        }}
      >
        <h3 style={{ margin: "0 0 0.25rem", fontSize: "1.15rem" }}>Confirmer la génération</h3>
        <p className="muted" style={{ marginTop: 0, fontSize: "0.85rem" }}>
          Vérifiez le périmètre de la preuve avant de la générer.
        </p>

        <dl style={summaryList}>
          <Row label="Tags">
            {preview.tags.length > 0 ? (
              <span style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap" }}>
                {preview.tags.map((t) => (
                  <code key={t} style={tagChip}>{t}</code>
                ))}
              </span>
            ) : (
              <span className="muted">Tous</span>
            )}
          </Row>
          <Row label="Date de début">{fmtDate(preview.from) ?? <span className="muted">Depuis la 1re écriture</span>}</Row>
          <Row label="Date de fin">{fmtDate(preview.to) ?? <span className="muted">Jusqu&apos;à la dernière</span>}</Row>
          {(preview.first_entry_at || preview.last_entry_at) && (
            <Row label="Écritures concernées">
              <span className="muted" style={{ fontSize: "0.85rem" }}>
                du {fmtDate(preview.first_entry_at) ?? "?"} au {fmtDate(preview.last_entry_at) ?? "?"}
              </span>
            </Row>
          )}
          <Row label="Nombre d'écritures">
            <strong style={{ fontSize: "1.35rem", color: empty ? "var(--danger)" : "var(--fg)" }}>{count}</strong>
          </Row>
        </dl>

        {empty && (
          <p style={{ color: "var(--danger)", fontSize: "0.85rem", marginBottom: "0.75rem" }}>
            Aucune écriture ancrée ne correspond à ces critères — il n&apos;y a rien à générer.
          </p>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "1rem" }}>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={pending}>
            Annuler
          </button>
          <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={pending || empty}>
            {pending ? "Génération..." : "Confirmer et générer"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
      <dt className="muted" style={{ fontSize: "0.85rem" }}>{label}</dt>
      <dd style={{ margin: 0, textAlign: "right" }}>{children}</dd>
    </div>
  );
}

/** Format an ISO timestamp as a French short date, or null if absent. */
function fmtDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

const label: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.3rem",
  fontSize: "0.8rem",
  color: "var(--muted)",
};

const summaryList: React.CSSProperties = {
  display: "grid",
  gap: "0.6rem",
  margin: "1rem 0 0",
  paddingTop: "0.75rem",
  borderTop: "1px solid var(--border)",
};

const tagChip: React.CSSProperties = {
  fontSize: "0.8rem",
  padding: "0.05rem 0.4rem",
  borderRadius: "var(--radius-sm)",
  background: "var(--bg)",
  border: "1px solid var(--border)",
};
