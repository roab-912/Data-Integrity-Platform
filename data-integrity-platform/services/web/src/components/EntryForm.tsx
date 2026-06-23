"use client";

import { useState } from "react";
import {
  getHashAlgo,
  hashFileInBrowser,
  MAX_FILE_BYTES,
} from "@/lib/file-hash";

type Mode = "json" | "file";

function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} Go`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} Mo`;
  return `${(n / 1024).toFixed(1)} Ko`;
}

export default function EntryForm() {
  const [mode, setMode] = useState<Mode>("json");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  // null = not hashing; 0..1 = hashing progress fraction
  const [hashProgress, setHashProgress] = useState<number | null>(null);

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
    if (file.size > MAX_FILE_BYTES) {
      setError(`Fichier trop volumineux (max ${formatBytes(MAX_FILE_BYTES)}).`);
      return;
    }

    const algo = getHashAlgo();
    setPending(true);

    // The file is hashed entirely in the browser; only its descriptor (hash +
    // metadata) is sent to the API. The file itself is never transmitted.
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

    const payload = {
      type: "file",
      filename: file.name,
      content_hash: contentHash,
      content_algo: algo,
      size: file.size,
      mime: file.type || null,
    };

    const res = await fetch("/api/app/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        payload,
        tags: parseTags(String(data.get("tags") || "")),
      }),
    });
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
            disabled={hashProgress !== null}
          />
          <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
            L&apos;empreinte est calculée <strong>dans votre navigateur</strong> ;
            le fichier n&apos;est <strong>jamais</strong> transmis à l&apos;API ni
            stocké. Jusqu&apos;à {formatBytes(MAX_FILE_BYTES)}.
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
      )}

      <label style={label}>
        Tags (séparés par des virgules)
        <input name="tags" type="text" placeholder="facture, 2026" className="input" />
      </label>

      {error && <p style={{ color: "var(--danger)", margin: 0 }}>{error}</p>}

      <button type="submit" disabled={pending} className="btn btn-primary" style={{ alignSelf: "flex-start" }}>
        {hashProgress !== null
          ? "Calcul de l'empreinte…"
          : pending
            ? "Envoi..."
            : mode === "file"
              ? "Ancrer le fichier"
              : "Soumettre l'écriture"}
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
