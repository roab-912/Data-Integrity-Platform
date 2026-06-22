"use client";

import { useState } from "react";

type Mode = "json" | "file";

export default function EntryForm() {
  const [mode, setMode] = useState<Mode>("json");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  function parseTags(raw: string): string[] {
    return raw.split(",").map((t) => t.trim()).filter(Boolean);
  }

  async function submitJson(data: FormData) {
    const raw = String(data.get("payload") || "");
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      setError("Le payload doit être un JSON valide");
      return;
    }
    if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
      setError("Le payload doit être un objet JSON");
      return;
    }
    setPending(true);
    const res = await fetch("/api/app/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, tags: parseTags(String(data.get("tags") || "")) }),
    });
    await handleResponse(res);
  }

  async function submitFile(data: FormData) {
    if (!file) {
      setError("Veuillez choisir un fichier");
      return;
    }
    setPending(true);
    const fd = new FormData();
    fd.set("file", file, file.name);
    const tags = String(data.get("tags") || "").trim();
    if (tags) fd.set("tags", tags);
    const res = await fetch("/api/app/entries/file", { method: "POST", body: fd });
    await handleResponse(res);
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
    const data = new FormData(e.currentTarget);
    if (mode === "json") await submitJson(data);
    else await submitFile(data);
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: 600 }}>
      <div role="tablist" style={{ display: "flex", gap: "0.5rem" }}>
        <button
          type="button"
          onClick={() => { setMode("json"); setError(null); }}
          className={`btn btn-sm ${mode === "json" ? "btn-primary" : "btn-ghost"}`}
        >
          Données JSON
        </button>
        <button
          type="button"
          onClick={() => { setMode("file"); setError(null); }}
          className={`btn btn-sm ${mode === "file" ? "btn-primary" : "btn-ghost"}`}
        >
          Fichier
        </button>
      </div>

      {mode === "json" ? (
        <label style={label}>
          Données (JSON)
          <textarea
            name="payload"
            rows={8}
            defaultValue={'{\n  "document": "facture-2026-001",\n  "montant": 1250.0\n}'}
            className="input"
            style={{ fontFamily: "ui-monospace, monospace", resize: "vertical" }}
          />
        </label>
      ) : (
        <label style={label}>
          Fichier à ancrer
          <input
            type="file"
            onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)}
            className="input"
          />
          <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            Seule l&apos;empreinte du fichier est calculée et ancrée. Le fichier
            n&apos;est <strong>pas</strong> transmis pour conservation ni stocké.
          </span>
          {file && (
            <span style={{ fontSize: "0.8rem" }}>
              {file.name} — {(file.size / 1024).toFixed(1)} Ko
            </span>
          )}
        </label>
      )}

      <label style={label}>
        Tags (séparés par des virgules)
        <input name="tags" type="text" placeholder="facture, 2026" className="input" />
      </label>

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

      <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
        {pending ? "Envoi..." : mode === "file" ? "Ancrer le fichier" : "Soumettre l'écriture"}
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
