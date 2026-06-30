"use client";

import { useState } from "react";
import Link from "next/link";
import type { TemplateDef, TemplateInput } from "@/lib/templates";
import TemplatePreview from "@/components/TemplatePreview";

/** A custom template carries a creation date alongside the shared TemplateDef. */
type CustomTemplate = TemplateDef & { created_at?: string };

type ScalarType = "text" | "number";
type FieldType = "text" | "number" | "array";

interface BuildSub {
  name: string;
  label: string;
  type: ScalarType;
}
interface BuildField {
  name: string;
  label: string;
  type: FieldType;
  fields: BuildSub[];
}

function newField(): BuildField {
  return { name: "", label: "", type: "text", fields: [] };
}
function newSub(): BuildSub {
  return { name: "", label: "", type: "text" };
}

/** Converts the builder state into the API payload, dropping empty labels. */
function toInput(name: string, fields: BuildField[]): TemplateInput {
  return {
    name: name.trim(),
    fields: fields.map((f) => ({
      name: f.name.trim(),
      label: f.label.trim() || undefined,
      type: f.type,
      ...(f.type === "array"
        ? {
            fields: f.fields.map((s) => ({
              name: s.name.trim(),
              label: s.label.trim() || undefined,
              type: s.type,
            })),
          }
        : {}),
    })),
  };
}

/** A workspace's built-in templates, for the admin tabbed browser. */
export interface BuiltinGroup {
  id: string;
  label: string;
  templates: TemplateDef[];
}

export default function TemplatesManager({
  initial,
  builtin,
  builtinGroups,
  workspaceLabel,
  canCreate,
}: {
  initial: CustomTemplate[];
  builtin: TemplateDef[];
  /** When set (admins), built-in templates are browsed per workspace via tabs. */
  builtinGroups?: BuiltinGroup[];
  workspaceLabel: string;
  /** Whether the plan allows creating/deleting custom templates (Pro & above). */
  canCreate: boolean;
}) {
  const [templates, setTemplates] = useState<CustomTemplate[]>(initial);

  const [name, setName] = useState("");
  const [fields, setFields] = useState<BuildField[]>([newField()]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function patchField(i: number, patch: Partial<BuildField>) {
    setFields((prev) => prev.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));
  }
  function patchSub(fi: number, si: number, patch: Partial<BuildSub>) {
    setFields((prev) =>
      prev.map((f, idx) =>
        idx === fi
          ? { ...f, fields: f.fields.map((s, j) => (j === si ? { ...s, ...patch } : s)) }
          : f,
      ),
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);

    const res = await fetch("/api/app/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toInput(name, fields)),
    });
    const body = await res.json().catch(() => ({}));
    setPending(false);
    if (!res.ok) {
      setError(body.error || "Création impossible");
      return;
    }
    setTemplates((prev) => [body.data.template, ...prev]);
    setName("");
    setFields([newField()]);
  }

  async function remove(id: string) {
    const res = await fetch(`/api/app/templates/${id}`, { method: "DELETE" });
    if (res.ok) setTemplates((prev) => prev.filter((t) => t.id !== id));
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* Existing custom templates — only relevant when the plan can create them */}
      {(canCreate || templates.length > 0) && (
      <section>
        <h2 style={{ fontSize: "1.1rem" }}>Mes modèles</h2>
        {templates.length === 0 ? (
          <p className="muted">Aucun modèle pour le moment. Créez-en un ci-dessous.</p>
        ) : (
          <div style={{ display: "grid", gap: "0.85rem", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
            {templates.map((t) => (
              <div key={t.id} className="card" style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                  <div>
                    <strong style={{ fontSize: "1rem" }}>{t.name}</strong>
                    <div className="muted" style={{ fontSize: "0.78rem", marginTop: 2 }}>
                      {t.fields.length} champ(s)
                      {t.created_at && ` · créé le ${new Date(t.created_at).toLocaleDateString("fr-FR")}`}
                    </div>
                  </div>
                  {canCreate && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: "var(--danger)", flex: "none" }}
                      onClick={() => remove(t.id)}
                    >
                      Supprimer
                    </button>
                  )}
                </div>

                <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.75rem" }}>
                  <TemplatePreview template={t} />
                </div>

                <Link href="/app/entries/new" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }}>
                  Utiliser ce modèle →
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
      )}

      {/* Builder (Pro & above) or upsell (Business) */}
      {!canCreate ? (
        <section
          className="card"
          style={{ borderColor: "var(--accent)", background: "var(--accent-soft)", display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}
        >
          <span aria-hidden style={{ fontSize: "1.5rem" }}>⭐</span>
          <div style={{ flex: 1, minWidth: 240 }}>
            <strong style={{ fontSize: "1.05rem" }}>Créez vos propres modèles avec l&apos;offre Pro</strong>
            <p className="muted" style={{ margin: "0.3rem 0 0", fontSize: "0.9rem" }}>
              Votre offre actuelle donne accès aux <strong>modèles prédéfinis</strong>. Passez à
              l&apos;offre <strong>Pro</strong> pour concevoir des modèles d&apos;écriture sur mesure,
              adaptés à vos propres documents.
            </p>
          </div>
          <Link href="/app/billing" className="btn btn-primary btn-sm" style={{ flex: "none" }}>
            Passer à Pro
          </Link>
        </section>
      ) : (
      <section className="card">
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Créer un modèle</h2>
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <label style={labelStyle}>
            Nom du modèle
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input"
              placeholder="Bon de commande"
              required
            />
          </label>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {fields.map((f, i) => (
              <div key={i} className="card" style={{ padding: "0.8rem", background: "var(--surface-2)" }}>
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label style={{ ...labelStyle, flex: "2 1 160px" }}>
                    <span style={small}>Nom du champ (clé JSON)</span>
                    <input
                      value={f.name}
                      onChange={(e) => patchField(i, { name: e.target.value })}
                      className="input"
                      placeholder="numero"
                      required
                    />
                  </label>
                  <label style={{ ...labelStyle, flex: "2 1 160px" }}>
                    <span style={small}>Libellé (optionnel)</span>
                    <input
                      value={f.label}
                      onChange={(e) => patchField(i, { label: e.target.value })}
                      className="input"
                      placeholder="Numéro"
                    />
                  </label>
                  <label style={{ ...labelStyle, flex: "1 1 120px" }}>
                    <span style={small}>Type</span>
                    <select
                      value={f.type}
                      onChange={(e) => patchField(i, { type: e.target.value as FieldType })}
                      className="input"
                    >
                      <option value="text">Texte</option>
                      <option value="number">Nombre</option>
                      <option value="array">Tableau</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: "var(--danger)" }}
                    onClick={() => setFields((prev) => prev.filter((_, idx) => idx !== i))}
                    disabled={fields.length === 1}
                  >
                    ✕
                  </button>
                </div>

                {/* Sub-fields for array type */}
                {f.type === "array" && (
                  <div style={{ marginTop: "0.7rem", paddingLeft: "0.75rem", borderLeft: "2px solid var(--border)" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                      <span style={small}>Sous-champs de chaque ligne</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => patchField(i, { fields: [...f.fields, newSub()] })}
                      >
                        + Sous-champ
                      </button>
                    </div>
                    {f.fields.length === 0 && (
                      <p className="muted" style={{ margin: 0, fontSize: "0.8rem" }}>
                        Ajoutez au moins un sous-champ.
                      </p>
                    )}
                    {f.fields.map((s, si) => (
                      <div key={si} style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap", marginBottom: "0.5rem" }}>
                        <label style={{ ...labelStyle, flex: "2 1 140px" }}>
                          <span style={small}>Nom</span>
                          <input
                            value={s.name}
                            onChange={(e) => patchSub(i, si, { name: e.target.value })}
                            className="input"
                            placeholder="description"
                            required
                          />
                        </label>
                        <label style={{ ...labelStyle, flex: "2 1 140px" }}>
                          <span style={small}>Libellé</span>
                          <input
                            value={s.label}
                            onChange={(e) => patchSub(i, si, { label: e.target.value })}
                            className="input"
                          />
                        </label>
                        <label style={{ ...labelStyle, flex: "1 1 110px" }}>
                          <span style={small}>Type</span>
                          <select
                            value={s.type}
                            onChange={(e) => patchSub(i, si, { type: e.target.value as ScalarType })}
                            className="input"
                          >
                            <option value="text">Texte</option>
                            <option value="number">Nombre</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: "var(--danger)" }}
                          onClick={() =>
                            patchField(i, { fields: f.fields.filter((_, j) => j !== si) })
                          }
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ alignSelf: "flex-start" }}
            onClick={() => setFields((prev) => [...prev, newField()])}
          >
            + Ajouter un champ
          </button>

          {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

          <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
            {pending ? "Création..." : "Créer le modèle"}
          </button>
        </form>
      </section>
      )}

      {/* Built-in templates — read-only reference */}
      {builtinGroups && builtinGroups.length > 0 ? (
        <BuiltinWorkspaceBrowser groups={builtinGroups} />
      ) : builtin.length > 0 ? (
        <section>
          <h2 style={{ fontSize: "1.1rem" }}>Modèles prédéfinis · {workspaceLabel}</h2>
          <p className="muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>
            Disponibles pour tous selon votre espace de travail. Lecture seule.
          </p>
          <BuiltinGrid templates={builtin} />
        </section>
      ) : null}
    </div>
  );
}

/** Read-only grid of built-in template cards. */
function BuiltinGrid({ templates }: { templates: TemplateDef[] }) {
  return (
    <div style={{ display: "grid", gap: "0.85rem", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
      {templates.map((t) => (
        <div key={t.id} className="card" style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div>
            <strong style={{ fontSize: "1rem" }}>{t.name}</strong>
            {t.description && (
              <div className="muted" style={{ fontSize: "0.8rem", marginTop: 2 }}>{t.description}</div>
            )}
          </div>
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: "0.75rem" }}>
            <TemplatePreview template={t} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Admin-only: browse each workspace's built-in templates via workspace tabs. */
function BuiltinWorkspaceBrowser({ groups }: { groups: BuiltinGroup[] }) {
  const [active, setActive] = useState(0);
  const current = groups[active] ?? groups[0];

  return (
    <section>
      <h2 style={{ fontSize: "1.1rem", marginBottom: "0.25rem" }}>Modèles prédéfinis par espace de travail</h2>
      <p className="muted" style={{ marginTop: 0, fontSize: "0.88rem" }}>
        Vue administrateur — parcourez les modèles de chaque espace de travail. Lecture seule.
      </p>

      <div role="tablist" aria-label="Espaces de travail" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.1rem" }}>
        {groups.map((g, i) => (
          <button
            key={g.id}
            role="tab"
            aria-selected={i === active}
            className={`btn btn-sm ${i === active ? "btn-primary" : "btn-ghost"}`}
            onClick={() => setActive(i)}
          >
            {g.label}
            <span className="badge" style={{ marginLeft: "0.5rem" }}>{g.templates.length}</span>
          </button>
        ))}
      </div>

      <BuiltinGrid templates={current.templates} />
    </section>
  );
}

const labelStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "0.3rem",
  fontSize: "0.9rem",
  color: "var(--muted)",
};

const small: React.CSSProperties = { fontSize: "0.76rem" };
