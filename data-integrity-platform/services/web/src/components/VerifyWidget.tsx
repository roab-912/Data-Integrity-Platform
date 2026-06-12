"use client";

import { useState } from "react";

interface VerifyResult {
  valid: boolean;
  client_id: string;
  entries_total: number;
  entries_verified: number;
  l2_anchors_verified: number;
  l1_anchors_verified: number;
  blockchain_verified: boolean | null;
  integrity_errors: Array<{ entry_id?: string; error: string }>;
}

export default function VerifyWidget() {
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    setError(null);
    setPending(true);

    try {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        setError("Le fichier n'est pas un JSON valide");
        setPending(false);
        return;
      }

      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Échec de la vérification");
      } else {
        setResult(body.data);
      }
    } catch {
      setError("Impossible de contacter le serveur");
    } finally {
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
        <input type="file" accept="application/json,.json" onChange={onFile} style={{ display: "none" }} />
        <div style={{ fontWeight: 600 }}>
          {fileName ? `Fichier : ${fileName}` : "Choisir un fichier de preuve (.json)"}
        </div>
        <div style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "0.35rem" }}>
          La vérification est gratuite et ne nécessite aucun compte.
        </div>
      </label>

      {pending && <p style={{ color: "var(--muted)" }}>Vérification en cours…</p>}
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
