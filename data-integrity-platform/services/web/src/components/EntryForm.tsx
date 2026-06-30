"use client";

import { useState } from "react";
import Link from "next/link";
import {
  getHashAlgo,
  hashFileInBrowser,
  MAX_FILE_BYTES,
} from "@/lib/file-hash";
import type { TemplateDef, FieldDef } from "@/lib/templates";

function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} Go`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} Mo`;
  return `${(n / 1024).toFixed(1)} Ko`;
}

type Mode = "picker" | "free" | "template";
type Row = Record<string, string>;
// Per-field value: scalar (string) or list of rows (array field).
type FieldValue = string | Row[];

interface Props {
  builtin: TemplateDef[];
  custom: TemplateDef[];
  /** When false, the plan has no template access: raw (JSON) + file writes only. */
  templatesEnabled?: boolean;
}

function toNumber(v: string | undefined): number | null {
  if (v === undefined || v.trim() === "") return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

function emptyValues(template: TemplateDef): Record<string, FieldValue> {
  const out: Record<string, FieldValue> = {};
  for (const f of template.fields) {
    out[f.name] = f.type === "array" ? [emptyRow(f)] : "";
  }
  return out;
}

function emptyRow(field: FieldDef): Row {
  const row: Row = {};
  for (const sf of field.fields ?? []) row[sf.name] = "";
  return row;
}

function buildTemplatePayload(
  template: TemplateDef,
  values: Record<string, FieldValue>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of template.fields) {
    if (f.type === "array") {
      const rows = Array.isArray(values[f.name]) ? (values[f.name] as Row[]) : [];
      out[f.name] = rows.map((row) => {
        const o: Record<string, unknown> = {};
        for (const sf of f.fields ?? []) {
          o[sf.name] = sf.type === "number" ? toNumber(row[sf.name]) : row[sf.name] ?? "";
        }
        return o;
      });
    } else if (f.type === "number") {
      out[f.name] = toNumber(values[f.name] as string);
    } else {
      out[f.name] = (values[f.name] as string) ?? "";
    }
  }
  return out;
}

export default function EntryForm({ builtin, custom, templatesEnabled = true }: Props) {
  const [mode, setMode] = useState<Mode>(templatesEnabled ? "picker" : "free");
  const [template, setTemplate] = useState<TemplateDef | null>(null);
  const [values, setValues] = useState<Record<string, FieldValue>>({});

  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [hashProgress, setHashProgress] = useState<number | null>(null);
  const [jsonText, setJsonText] = useState("");
  const [tags, setTags] = useState("");

  function parseTags(raw: string): string[] {
    return raw.split(",").map((t) => t.trim()).filter(Boolean);
  }

  function chooseTemplate(t: TemplateDef) {
    setTemplate(t);
    setValues(emptyValues(t));
    setError(null);
    setMode("template");
  }

  function chooseFree() {
    setTemplate(null);
    setError(null);
    setMode("free");
  }

  // ── Dynamic-field updates (template mode) ─────────────────────
  function setScalar(name: string, v: string) {
    setValues((prev) => ({ ...prev, [name]: v }));
  }
  function setCell(field: string, rowIdx: number, sub: string, v: string) {
    setValues((prev) => {
      const rows = Array.isArray(prev[field]) ? [...(prev[field] as Row[])] : [];
      rows[rowIdx] = { ...rows[rowIdx], [sub]: v };
      return { ...prev, [field]: rows };
    });
  }
  function addRow(f: FieldDef) {
    setValues((prev) => {
      const rows = Array.isArray(prev[f.name]) ? [...(prev[f.name] as Row[])] : [];
      rows.push(emptyRow(f));
      return { ...prev, [f.name]: rows };
    });
  }
  function removeRow(field: string, rowIdx: number) {
    setValues((prev) => {
      const rows = Array.isArray(prev[field]) ? [...(prev[field] as Row[])] : [];
      rows.splice(rowIdx, 1);
      return { ...prev, [field]: rows };
    });
  }

  async function handleResponse(res: Response) {
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || "Une erreur est survenue");
      setPending(false);
      return;
    }
    window.location.href = `/app/entries/${body.data.id}`;
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    // Build the JSON data from whichever mode is active.
    let userData: Record<string, unknown> | null = null;
    if (mode === "template" && template) {
      userData = buildTemplatePayload(template, values);
    } else if (mode === "free") {
      const raw = jsonText.trim();
      if (raw) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          setError("Les données doivent être un JSON valide");
          return;
        }
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          setError("Les données JSON doivent être un objet");
          return;
        }
        userData = parsed as Record<string, unknown>;
      }
    }

    if (!userData && !file) {
      setError("Ajoutez un document (fichier) ou remplissez un modèle.");
      return;
    }
    if (file && file.size > MAX_FILE_BYTES) {
      setError(`Fichier trop volumineux (max ${formatBytes(MAX_FILE_BYTES)}).`);
      return;
    }

    setPending(true);

    let payload: Record<string, unknown>;
    if (file) {
      const algo = getHashAlgo();
      let contentHash: string;
      try {
        setHashProgress(0);
        contentHash = await hashFileInBrowser(file, algo, setHashProgress);
      } catch {
        setError("Échec du calcul de l'empreinte du fichier");
        setPending(false);
        setHashProgress(null);
        return;
      }
      setHashProgress(null);
      payload = {
        type: "file",
        filename: file.name,
        content_hash: contentHash,
        content_algo: algo,
        size: file.size,
        mime: file.type || null,
      };
      if (userData) payload.data = userData;
    } else {
      payload = userData!;
    }

    const res = await fetch("/api/app/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, tags: parseTags(tags) }),
    });
    await handleResponse(res);
  }

  return (
    <>
      {templatesEnabled && mode === "picker" && (
        <TemplatePicker
          builtin={builtin}
          custom={custom}
          onPick={chooseTemplate}
          onFree={chooseFree}
        />
      )}

      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 640 }}>
        {/* Header: current mode + change (templates only) */}
        {templatesEnabled && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
            <div>
              <span className="muted" style={{ fontSize: "0.8rem" }}>Type de document</span>
              <div style={{ fontWeight: 600 }}>
                {mode === "template" && template ? template.name : "Document libre"}
              </div>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode("picker")}>
              Changer de modèle
            </button>
          </div>
        )}

        {/* Template fields */}
        {mode === "template" && template && (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {template.fields.map((f) =>
              f.type === "array" ? (
                <ArrayField
                  key={f.name}
                  field={f}
                  rows={(values[f.name] as Row[]) ?? []}
                  onCell={setCell}
                  onAdd={() => addRow(f)}
                  onRemove={(i) => removeRow(f.name, i)}
                />
              ) : (
                <label key={f.name} style={labelStyle}>
                  {f.label ?? f.name}
                  <input
                    type={f.type === "number" ? "number" : "text"}
                    step={f.type === "number" ? "any" : undefined}
                    value={(values[f.name] as string) ?? ""}
                    onChange={(e) => setScalar(f.name, e.target.value)}
                    className="input"
                  />
                </label>
              ),
            )}
          </div>
        )}

        {/* File attachment — primary action, works in every mode */}
        <label style={labelStyle}>
          {mode === "template"
            ? "Pièce jointe — facultatif"
            : "Votre document"}
          <input
            type="file"
            onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)}
            className="input"
            disabled={hashProgress !== null}
          />
          <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            L&apos;empreinte est calculée <strong>dans votre navigateur</strong> ;
            votre fichier n&apos;est <strong>jamais</strong> envoyé ni stocké sur nos
            serveurs. Jusqu&apos;à {formatBytes(MAX_FILE_BYTES)}.
          </span>
          {file && (
            <span style={{ fontSize: "0.8rem" }}>
              {file.name} — {formatBytes(file.size)}
            </span>
          )}
          {hashProgress !== null && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: "0.35rem" }}>
                <span style={{ color: "var(--muted)" }}>Calcul de l&apos;empreinte…</span>
                <span>{Math.round(hashProgress * 100)}%</span>
              </div>
              <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
                <div style={{ width: `${Math.round(hashProgress * 100)}%`, height: "100%", background: "var(--accent)", transition: "width 0.1s linear" }} />
              </div>
            </div>
          )}
        </label>

        {/* Free mode: structured JSON tucked behind an advanced disclosure so
            non-technical users only see the file picker above. */}
        {mode === "free" && (
          <details style={{ border: "1px solid var(--border)", borderRadius: 12, padding: "0.6rem 0.9rem" }}>
            <summary style={{ cursor: "pointer", fontSize: "0.9rem", fontWeight: 600 }}>
              Ajouter des données structurées (avancé)
            </summary>
            <label style={{ ...labelStyle, marginTop: "0.75rem" }}>
              Données (JSON) <span style={{ fontWeight: 400 }}>— facultatif si un document est joint</span>
              <textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                rows={8}
                placeholder={'{\n  "document": "facture-2026-001",\n  "montant": 1250.0\n}'}
                className="input"
                style={{ fontFamily: "ui-monospace, monospace", resize: "vertical" }}
              />
            </label>
          </details>
        )}

        <label style={labelStyle}>
          Mots-clés <span style={{ fontWeight: 400 }}>— pour retrouver ce document plus tard</span>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            type="text"
            placeholder="facture, 2026"
            className="input"
          />
        </label>

        {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

        <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
          {hashProgress !== null
            ? "Calcul de l'empreinte…"
            : pending
              ? "Protection en cours…"
              : "Protéger ce document"}
        </button>
      </form>
    </>
  );
}

// ── Array field (repeatable group of rows) ─────────────────────
function ArrayField({
  field,
  rows,
  onCell,
  onAdd,
  onRemove,
}: {
  field: FieldDef;
  rows: Row[];
  onCell: (field: string, rowIdx: number, sub: string, v: string) => void;
  onAdd: () => void;
  onRemove: (rowIdx: number) => void;
}) {
  return (
    <div className="card" style={{ padding: "0.85rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.6rem" }}>
        <strong style={{ fontSize: "0.9rem" }}>{field.label ?? field.name}</strong>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAdd}>+ Ajouter une ligne</button>
      </div>
      {rows.length === 0 && <p className="muted" style={{ margin: 0, fontSize: "0.85rem" }}>Aucune ligne.</p>}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        {rows.map((row, i) => (
          <div key={i} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
            {(field.fields ?? []).map((sf) => (
              <label key={sf.name} style={{ ...labelStyle, flex: "1 1 120px", minWidth: 110 }}>
                <span style={{ fontSize: "0.78rem" }}>{sf.label ?? sf.name}</span>
                <input
                  type={sf.type === "number" ? "number" : "text"}
                  step={sf.type === "number" ? "any" : undefined}
                  value={row[sf.name] ?? ""}
                  onChange={(e) => onCell(field.name, i, sf.name, e.target.value)}
                  className="input"
                />
              </label>
            ))}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onRemove(i)}
              title="Supprimer la ligne"
              style={{ color: "var(--danger)" }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Template picker modal ──────────────────────────────────────
function TemplatePicker({
  builtin,
  custom,
  onPick,
  onFree,
}: {
  builtin: TemplateDef[];
  custom: TemplateDef[];
  onPick: (t: TemplateDef) => void;
  onFree: () => void;
}) {
  return (
    <div style={overlay} role="dialog" aria-modal="true">
      <div className="card" style={{ maxWidth: 640, width: "100%", maxHeight: "85vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
          <h2 style={{ fontSize: "1.2rem", margin: 0 }}>Quel type de document ?</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onFree} title="Fermer">✕</button>
        </div>
        <p className="muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>
          Choisissez un modèle pour n&apos;avoir qu&apos;à remplir les champs, ou déposez
          simplement un fichier à protéger.
        </p>

        <h3 style={pickerSection}>Modèles prédéfinis</h3>
        <div style={pickerGrid}>
          {builtin.map((t) => (
            <TemplateCard key={t.id} t={t} onClick={() => onPick(t)} />
          ))}
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "1.25rem" }}>
          <h3 style={{ ...pickerSection, margin: 0 }}>Mes modèles</h3>
          <Link href="/app/templates" className="btn btn-ghost btn-sm">Gérer mes modèles →</Link>
        </div>
        {custom.length === 0 ? (
          <p className="muted" style={{ fontSize: "0.85rem" }}>
            Aucun modèle personnel. Créez-en un depuis « Gérer mes modèles ».
          </p>
        ) : (
          <div style={pickerGrid}>
            {custom.map((t) => (
              <TemplateCard key={t.id} t={t} onClick={() => onPick(t)} />
            ))}
          </div>
        )}

        <div style={{ borderTop: "1px solid var(--border)", marginTop: "1.25rem", paddingTop: "1rem" }}>
          <button type="button" className="btn btn-ghost" onClick={onFree}>
            Déposer un fichier sans modèle →
          </button>
        </div>
      </div>
    </div>
  );
}

function TemplateCard({ t, onClick }: { t: TemplateDef; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} style={templateCard}>
      <div style={{ fontWeight: 600, color: "var(--fg)" }}>{t.name}</div>
      {t.description && (
        <div className="muted" style={{ fontSize: "0.8rem", marginTop: 2 }}>{t.description}</div>
      )}
      <div className="muted" style={{ fontSize: "0.75rem", marginTop: 6 }}>
        {t.fields.length} champ(s)
      </div>
    </button>
  );
}

const labelStyle: React.CSSProperties = {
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
  alignItems: "flex-start",
  justifyContent: "center",
  padding: "5vh 1rem",
  zIndex: 100,
};

const pickerSection: React.CSSProperties = {
  fontSize: "0.78rem",
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  color: "var(--muted)",
  margin: "1rem 0 0.6rem",
};

const pickerGrid: React.CSSProperties = {
  display: "grid",
  gap: "0.6rem",
  gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
};

const templateCard: React.CSSProperties = {
  textAlign: "left",
  border: "1px solid var(--border)",
  background: "var(--surface)",
  borderRadius: 12,
  padding: "0.8rem 0.9rem",
  cursor: "pointer",
};
