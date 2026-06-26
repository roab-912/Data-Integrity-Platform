"use client";

import { useState } from "react";
import {
  getHashAlgo,
  hashFileInBrowser,
  MAX_FILE_BYTES,
} from "@/lib/file-hash";

function formatBytes(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} Go`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(1)} Mo`;
  return `${(n / 1024).toFixed(1)} Ko`;
}

interface FileMatch {
  provided: boolean;
  matched: boolean;
  entry_id?: string;
  filename?: string;
  computed_hash?: string;
  reason?: string;
}

interface VerifyResult {
  valid: boolean;
  client_id: string;
  entries_total: number;
  entries_verified: number;
  l2_anchors_verified: number;
  l1_anchors_verified: number;
  blockchain_verified: boolean | null;
  integrity_errors: Array<{ entry_id?: string; error: string }>;
  file_match: FileMatch | null;
}

export default function VerifyWidget() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  // null = not hashing; 0..1 = original-file hashing progress fraction
  const [hashProgress, setHashProgress] = useState<number | null>(null);

  async function verify() {
    if (!proofFile) {
      setError("Choisissez d'abord un fichier de preuve");
      return;
    }
    if (originalFile && originalFile.size > MAX_FILE_BYTES) {
      setError(`Fichier original trop volumineux (max ${formatBytes(MAX_FILE_BYTES)}).`);
      return;
    }
    setResult(null);
    setError(null);
    setPending(true);
    try {
      const fd = new FormData();
      fd.set("file", proofFile, proofFile.name);

      // The original file is hashed in the browser and never uploaded — only
      // its empreinte is sent so the server can match it against the proof.
      if (originalFile) {
        const algo = getHashAlgo();
        setHashProgress(0);
        const hash = await hashFileInBrowser(originalFile, algo, setHashProgress);
        setHashProgress(null);
        fd.set("original_hash", hash);
        fd.set("original_algo", algo);
        fd.set("original_name", originalFile.name);
      }

      const res = await fetch("/api/verify", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Échec de la vérification");
      } else {
        setResult(body.data);
      }
    } catch {
      setError("Impossible de contacter le serveur");
    } finally {
      setHashProgress(null);
      setPending(false);
    }
  }

  return (
    <div>
      <label
        style={{
          display: "block",
          border: "1px dashed var(--border)",
          borderRadius: 12,
          padding: "2rem",
          textAlign: "center",
          cursor: "pointer",
          background: "var(--surface-2)",
        }}
      >
        <input
          type="file"
          accept="application/pdf,.pdf,application/json,.json"
          onChange={(e) => { setProofFile(e.target.files?.[0] ?? null); setResult(null); }}
          style={{ display: "none" }}
        />
        <div style={{ fontWeight: 600 }}>
          {proofFile ? `Preuve : ${proofFile.name}` : "Choisir un fichier de preuve (.pdf ou .json)"}
        </div>
        <div style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "0.35rem" }}>
          La vérification est gratuite et ne nécessite aucun compte.
        </div>
      </label>

      <label
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.75rem",
          marginTop: "0.75rem",
          border: "1px solid var(--border)",
          borderRadius: 12,
          padding: "0.7rem 1rem",
          cursor: "pointer",
        }}
      >
        <span style={{ fontSize: "0.9rem" }}>
          <span style={{ fontWeight: 600 }}>Fichier original</span> (optionnel)
          <br />
          <span className="muted" style={{ fontSize: "0.82rem" }}>
            {originalFile
              ? `${originalFile.name} — ${formatBytes(originalFile.size)}`
              : "Pour une preuve de fichier : confirmez que votre fichier correspond à l'empreinte ancrée. Hashé dans le navigateur, jamais transmis."}
          </span>
        </span>
        <input
          type="file"
          onChange={(e) => { setOriginalFile(e.target.files?.[0] ?? null); setResult(null); }}
          style={{ display: "none" }}
        />
        <span className="btn btn-ghost btn-sm" style={{ flex: "none" }}>Choisir…</span>
      </label>

      {hashProgress !== null && (
        <div style={{ marginTop: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", marginBottom: "0.35rem" }}>
            <span style={{ color: "var(--muted)" }}>Calcul de l&apos;empreinte du fichier original…</span>
            <span>{Math.round(hashProgress * 100)}%</span>
          </div>
          <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ width: `${Math.round(hashProgress * 100)}%`, height: "100%", background: "var(--accent)", transition: "width 0.1s linear" }} />
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={verify}
        disabled={pending || !proofFile}
        className="btn btn-primary"
        style={{ marginTop: "1rem" }}
      >
        {hashProgress !== null
          ? "Calcul de l'empreinte…"
          : pending
            ? "Vérification en cours…"
            : "Vérifier la preuve"}
      </button>

      {error && <p style={{ color: "var(--danger)" }}>{error}</p>}

      {result && (
        <div
          style={{
            marginTop: "1.5rem",
            border: `1px solid ${result.valid ? "var(--success)" : "var(--danger)"}`,
            background: result.valid ? "rgba(22,163,74,0.06)" : "rgba(225,29,72,0.06)",
            borderRadius: 12,
            padding: "1.5rem",
          }}
        >
          <h2 style={{ marginTop: 0, color: result.valid ? "var(--success)" : "var(--danger)" }}>
            {result.valid ? "✅ Preuve valide" : "❌ Preuve invalide"}
          </h2>

          <p style={{ margin: "0 0 1rem", fontSize: "0.9rem" }}>
            Client&nbsp;: <code>{result.client_id}</code>
          </p>

          <h3 style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)", margin: "0 0 0.6rem" }}>
            Détails de la vérification
          </h3>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.55rem" }}>
            <CheckRow
              ok={result.entries_verified === result.entries_total}
              label="Empreintes recalculées & preuves de Merkle L2"
              detail={`${result.entries_verified} / ${result.entries_total} écriture(s) vérifiée(s)`}
            />
            <CheckRow
              ok={result.l2_anchors_verified > 0}
              label="Ancrages L2 reconstruits"
              detail={`${result.l2_anchors_verified} ancrage(s) L2 validé(s)`}
            />
            <CheckRow
              ok={result.l1_anchors_verified > 0}
              neutral={result.l1_anchors_verified === 0}
              label="Agrégation L1"
              detail={
                result.l1_anchors_verified > 0
                  ? `${result.l1_anchors_verified} ancrage(s) L1 validé(s)`
                  : "Aucun ancrage L1 dans cette preuve"
              }
            />
            <CheckRow
              ok={result.blockchain_verified === true}
              neutral={result.blockchain_verified === null}
              label="Présence on-chain"
              detail={
                result.blockchain_verified === null
                  ? "Non concluante (service blockchain indisponible)"
                  : result.blockchain_verified
                    ? "Racines retrouvées on-chain"
                    : "Racines absentes on-chain"
              }
            />
            {result.file_match && (
              <CheckRow
                ok={result.file_match.matched}
                label="Fichier original"
                detail={
                  result.file_match.matched
                    ? `Correspond à l'écriture ${result.file_match.entry_id?.slice(0, 8)} « ${result.file_match.filename ?? "?"} »`
                    : result.file_match.reason || "Ne correspond à aucune écriture ancrée"
                }
              />
            )}
          </ul>

          {result.integrity_errors.length > 0 && (
            <div style={{ marginTop: "1.25rem" }}>
              <h3 style={{ fontSize: "0.82rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--danger)", margin: "0 0 0.5rem" }}>
                Anomalies détectées ({result.integrity_errors.length})
              </h3>
              <ul style={{ color: "var(--danger)", fontSize: "0.85rem", margin: 0, paddingLeft: "1.1rem", display: "grid", gap: "0.3rem" }}>
                {result.integrity_errors.map((e, i) => (
                  <li key={i}>
                    {e.entry_id ? <code style={{ fontSize: "0.8rem" }}>[{e.entry_id.slice(0, 8)}]</code> : null}{" "}
                    {e.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CheckRow({
  ok,
  neutral = false,
  label,
  detail,
}: {
  ok: boolean;
  neutral?: boolean;
  label: string;
  detail: string;
}) {
  const color = neutral ? "var(--muted)" : ok ? "var(--success)" : "var(--danger)";
  const icon = neutral ? "•" : ok ? "✓" : "✗";
  return (
    <li style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start" }}>
      <span style={{ color, fontWeight: 700, lineHeight: 1.4, flex: "none", width: 16 }}>{icon}</span>
      <span style={{ fontSize: "0.9rem" }}>
        <span style={{ fontWeight: 600 }}>{label}</span>
        <br />
        <span className="muted" style={{ fontSize: "0.85rem" }}>{detail}</span>
      </span>
    </li>
  );
}
