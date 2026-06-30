"use client";

import { useMemo, useState } from "react";

// ── Catalogue des endpoints accessibles avec une clé client ────────────────

type FieldKind = "text" | "list" | "json" | "select" | "raw";
type Field = {
  name: string;
  type: string;
  kind: FieldKind;
  required?: boolean;
  desc: string;
  placeholder?: string;
  default?: string;
  options?: string[]; // pour kind "select"
};
type Param = { name: string; example: string; desc: string };

interface Endpoint {
  id: string;
  method: "GET" | "POST";
  path: string;            // peut contenir des :params
  title: string;
  desc: string;
  auth: boolean;           // clé x-api-key requise ?
  multipart?: boolean;     // testeur désactivé (form-data)
  binary?: boolean;        // réponse fichier
  pathParams?: Param[];
  query?: Param[];
  bodyFields?: Field[];
}

const PAYLOAD_DEFAULT = `{
  "document": "facture-2026-001",
  "montant": 1250.0,
  "devise": "EUR"
}`;

const ENDPOINTS: Endpoint[] = [
  {
    id: "create-entry",
    method: "POST",
    path: "/api/v1/entries",
    title: "Créer une écriture (données JSON)",
    desc: "Enregistre un objet JSON. La plateforme calcule son empreinte (data_hash) et l'ancrera lors du prochain cycle. L'écriture passe de pending → anchored_l2 → anchored_l1.",
    auth: true,
    bodyFields: [
      { name: "client_id", type: "string", kind: "text", required: true, desc: "Votre identifiant client (pré-rempli). Doit correspondre à votre clé." },
      { name: "payload", type: "object JSON", kind: "json", required: true, desc: "Vos données métier à ancrer.", default: PAYLOAD_DEFAULT },
      { name: "tags", type: "liste", kind: "list", desc: "Étiquettes séparées par des virgules (max 20).", placeholder: "facture, 2026" },
    ],
  },
  {
    id: "anchor-file",
    method: "POST",
    path: "/api/v1/entries/file",
    title: "Ancrer un fichier (empreinte seule)",
    desc: "Envoi multipart/form-data. Le fichier n'est PAS stocké : seule son empreinte est ancrée. À tester dans Postman (Body → form-data).",
    auth: true,
    multipart: true,
    bodyFields: [
      { name: "file", type: "file", kind: "text", required: true, desc: "Le fichier à ancrer (champ form-data de type File)." },
      { name: "client_id", type: "string", kind: "text", required: true, desc: "Votre identifiant client." },
      { name: "tags", type: "string", kind: "text", desc: "Étiquettes séparées par des virgules (optionnel)." },
    ],
  },
  {
    id: "list-entries",
    method: "GET",
    path: "/api/v1/entries",
    title: "Lister vos écritures",
    desc: "Liste paginée de vos écritures, filtrable par statut, tags et date.",
    auth: true,
    query: [
      { name: "status", example: "anchored_l2", desc: "pending | anchored_l2 | anchored_l1" },
      { name: "tags", example: "facture,2026", desc: "Tags séparés par des virgules" },
      { name: "tags_mode", example: "and", desc: "and (tous) | or (au moins un)" },
      { name: "limit", example: "50", desc: "1 à 200 (défaut 50)" },
      { name: "cursor", example: "", desc: "Curseur de pagination (sequence_number)" },
      { name: "order", example: "desc", desc: "asc (plus anciennes) | desc (plus récentes d'abord)" },
    ],
  },
  {
    id: "get-entry",
    method: "GET",
    path: "/api/v1/entries/:id",
    title: "Détail d'une écriture",
    desc: "Récupère une écriture par son identifiant (UUID).",
    auth: true,
    pathParams: [{ name: "id", example: "", desc: "UUID de l'écriture" }],
  },
  {
    id: "gen-proof",
    method: "POST",
    path: "/api/v1/proofs/generate",
    title: "Générer une preuve (asynchrone)",
    desc: "Crée un job de génération de preuve sur un ensemble d'écritures (au moins un filtre requis). Renvoie un job_id à suivre.",
    auth: true,
    bodyFields: [
      { name: "from", type: "date ISO 8601", kind: "text", desc: "Date de début (incluse).", placeholder: "2026-01-01T00:00:00Z" },
      { name: "to", type: "date ISO 8601", kind: "text", desc: "Date de fin (incluse).", placeholder: "2026-12-31T23:59:59Z" },
      { name: "tags", type: "liste", kind: "list", desc: "Filtrer par tags (séparés par des virgules).", placeholder: "facture" },
      { name: "tags_mode", type: "enum", kind: "select", desc: "Combinaison des tags.", options: ["and", "or"], default: "and" },
      { name: "entry_ids", type: "liste UUID", kind: "list", desc: "Liste explicite d'écritures (ignore from/to/tags).", placeholder: "uuid1, uuid2" },
    ],
  },
  {
    id: "list-jobs",
    method: "GET",
    path: "/api/v1/proofs/jobs",
    title: "Lister les jobs de preuve",
    desc: "Suivez l'état de vos générations de preuves.",
    auth: true,
    query: [
      { name: "status", example: "ready", desc: "pending | generating | ready | failed" },
      { name: "limit", example: "20", desc: "1 à 100 (défaut 20)" },
    ],
  },
  {
    id: "get-job",
    method: "GET",
    path: "/api/v1/proofs/jobs/:id",
    title: "Statut d'un job de preuve",
    desc: "Récupère l'état d'un job ; quand status = ready, la preuve est téléchargeable.",
    auth: true,
    pathParams: [{ name: "id", example: "", desc: "job_id renvoyé par /proofs/generate" }],
  },
  {
    id: "download-proof",
    method: "GET",
    path: "/api/v1/proofs/jobs/:id/download",
    title: "Télécharger la preuve",
    desc: "Renvoie le fichier client_proof.json une fois le job ready.",
    auth: true,
    binary: true,
    pathParams: [{ name: "id", example: "", desc: "job_id (status = ready)" }],
  },
  {
    id: "verify",
    method: "POST",
    path: "/api/v1/verify",
    title: "Vérifier une preuve (public)",
    desc: "Vérifie un fichier client_proof. Endpoint PUBLIC : aucune clé requise. Collez le JSON de preuve.",
    auth: false,
    bodyFields: [
      { name: "client_proof", type: "JSON", kind: "raw", required: true, desc: "Collez ici un client_proof complet.", default: `{ "type": "client_proof", "version": "1.0", "...": "collez un client_proof" }` },
    ],
  },
];

const METHOD_COLOR: Record<string, string> = { GET: "#1a73e8", POST: "#137333" };

export default function ApiExplorer({
  clientId,
  apiBaseUrl,
}: {
  clientId: string;
  apiBaseUrl: string;
}) {
  const [activeId, setActiveId] = useState(ENDPOINTS[0].id);
  const active = useMemo(() => ENDPOINTS.find((e) => e.id === activeId)!, [activeId]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(200px, 240px) 1fr", gap: "1rem", alignItems: "start" }}>
      <nav className="card" style={{ padding: "0.4rem", display: "grid", gap: "0.2rem", position: "sticky", top: "1rem" }}>
        {ENDPOINTS.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => setActiveId(e.id)}
            className="nav-link"
            style={{
              display: "flex", alignItems: "center", gap: "0.5rem",
              padding: "0.45rem 0.55rem", borderRadius: 8, textAlign: "left",
              background: e.id === activeId ? "var(--surface-2)" : "transparent",
              border: "none", cursor: "pointer", width: "100%",
            }}
          >
            <MethodBadge method={e.method} />
            <span style={{ fontSize: "0.82rem" }}>{e.title}</span>
          </button>
        ))}
      </nav>

      <EndpointPanel key={active.id} ep={active} clientId={clientId} apiBaseUrl={apiBaseUrl} />
    </div>
  );
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span style={{
      flex: "none", fontSize: "0.65rem", fontWeight: 700, color: "#fff",
      background: METHOD_COLOR[method] ?? "var(--muted)", borderRadius: 5,
      padding: "0.12rem 0.35rem", minWidth: 40, textAlign: "center",
    }}>
      {method}
    </span>
  );
}

function initialBodyValues(ep: Endpoint, clientId: string): Record<string, string> {
  const v: Record<string, string> = {};
  for (const f of ep.bodyFields ?? []) {
    if (f.name === "client_id") v[f.name] = clientId;
    else if (f.default !== undefined) v[f.name] = f.default;
    else v[f.name] = "";
  }
  return v;
}

/** Assemble le corps de la requête à partir des champs remplis. */
function assembleBody(ep: Endpoint, values: Record<string, string>): { body?: string; error?: string } {
  const raw = ep.bodyFields?.find((f) => f.kind === "raw");
  if (raw) return { body: values[raw.name] ?? "" };

  const obj: Record<string, unknown> = {};
  for (const f of ep.bodyFields ?? []) {
    const val = (values[f.name] ?? "").trim();
    if (!val) continue;
    if (f.kind === "list") {
      obj[f.name] = val.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (f.kind === "json") {
      try {
        obj[f.name] = JSON.parse(val);
      } catch {
        return { error: `Le champ « ${f.name} » doit être un JSON valide.` };
      }
    } else {
      obj[f.name] = val;
    }
  }
  return { body: JSON.stringify(obj, null, 2) };
}

function EndpointPanel({ ep, clientId, apiBaseUrl }: { ep: Endpoint; clientId: string; apiBaseUrl: string }) {
  const [pathValues, setPathValues] = useState<Record<string, string>>({});
  const [queryValues, setQueryValues] = useState<Record<string, string>>({});
  const [bodyValues, setBodyValues] = useState<Record<string, string>>(() => initialBodyValues(ep, clientId));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<{ status: number; ok: boolean; body: unknown } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  function buildPath(): string {
    let p = ep.path;
    for (const pp of ep.pathParams ?? []) {
      p = p.replace(`:${pp.name}`, encodeURIComponent(pathValues[pp.name] || `:${pp.name}`));
    }
    const qs = (ep.query ?? [])
      .map((q) => [q.name, queryValues[q.name]])
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
      .join("&");
    return qs ? `${p}?${qs}` : p;
  }

  const fullPath = buildPath();
  const assembled = ep.bodyFields && !ep.multipart ? assembleBody(ep, bodyValues) : undefined;

  function curlSnippet(): string {
    const url = `${apiBaseUrl}${fullPath}`;
    const lines = [`curl -X ${ep.method} "${url}"`];
    if (ep.auth) lines.push(`  -H "x-api-key: VOTRE_CLE_API"`);
    if (ep.method === "POST" && !ep.multipart) {
      lines.push(`  -H "Content-Type: application/json"`);
      const b = assembled?.body?.trim();
      if (b) lines.push(`  -d '${b.replace(/\n\s*/g, " ")}'`);
    }
    if (ep.multipart) {
      lines.push(`  -F "file=@/chemin/vers/fichier"`);
      lines.push(`  -F "client_id=${clientId}"`);
      lines.push(`  -F "tags=facture,2026"`);
    }
    return lines.join(" \\\n");
  }

  async function send() {
    setErr(null);
    setResult(null);
    if (assembled?.error) {
      setErr(assembled.error);
      return;
    }
    setRunning(true);
    try {
      const res = await fetch("/api/app/api-proxy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method: ep.method,
          path: fullPath,
          body: ep.method === "POST" ? assembled?.body : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) setErr(body.error || "Échec de la requête");
      else setResult(body.data);
    } catch {
      setErr("Impossible de contacter le serveur");
    } finally {
      setRunning(false);
    }
  }

  const testable = !ep.multipart && !ep.binary;

  return (
    <section className="card" style={{ display: "grid", gap: "1.1rem" }}>
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <MethodBadge method={ep.method} />
          <code style={{ fontSize: "0.95rem", fontWeight: 600 }}>{ep.path}</code>
          <span className="badge" style={{ fontSize: "0.7rem" }}>{ep.auth ? "🔑 clé requise" : "public"}</span>
        </div>
        <p className="muted" style={{ margin: "0.5rem 0 0", fontSize: "0.9rem" }}>{ep.desc}</p>
      </div>

      <Block title="En-têtes">
        <table className="table" style={{ fontSize: "0.85rem" }}>
          <tbody>
            {ep.auth && <tr><td><code>x-api-key</code></td><td className="muted">Votre clé API (voir en haut de page)</td></tr>}
            {ep.method === "POST" && !ep.multipart && <tr><td><code>Content-Type</code></td><td><code>application/json</code></td></tr>}
            {ep.multipart && <tr><td><code>Content-Type</code></td><td><code>multipart/form-data</code></td></tr>}
          </tbody>
        </table>
      </Block>

      {ep.pathParams && ep.pathParams.length > 0 && (
        <Block title="Paramètres de chemin">
          {ep.pathParams.map((pp) => (
            <FieldRow key={pp.name} name={pp.name} desc={pp.desc}>
              <input className="input" style={inputStyle} value={pathValues[pp.name] ?? ""}
                onChange={(e) => setPathValues((s) => ({ ...s, [pp.name]: e.target.value }))} />
            </FieldRow>
          ))}
        </Block>
      )}

      {ep.query && ep.query.length > 0 && (
        <Block title="Paramètres de requête (query)">
          {ep.query.map((q) => (
            <FieldRow key={q.name} name={q.name} desc={q.desc}>
              <input className="input" style={inputStyle} placeholder={q.example} value={queryValues[q.name] ?? ""}
                onChange={(e) => setQueryValues((s) => ({ ...s, [q.name]: e.target.value }))} />
            </FieldRow>
          ))}
        </Block>
      )}

      {ep.bodyFields && ep.bodyFields.length > 0 && (
        <Block title={ep.multipart ? "Champs (form-data)" : "Corps de la requête"}>
          {ep.bodyFields.map((f) => (
            <FieldRow key={f.name} name={f.name} type={f.type} required={f.required} desc={f.desc}>
              {ep.multipart ? (
                <span className="muted" style={{ fontSize: "0.8rem" }}>(à renseigner dans Postman)</span>
              ) : f.kind === "select" ? (
                <select className="input" style={inputStyle} value={bodyValues[f.name] ?? ""}
                  onChange={(e) => setBodyValues((s) => ({ ...s, [f.name]: e.target.value }))}>
                  {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : f.kind === "json" || f.kind === "raw" ? (
                <textarea className="input" rows={f.kind === "raw" ? 8 : 5}
                  style={{ ...inputStyle, fontFamily: "ui-monospace, monospace", resize: "vertical" }}
                  value={bodyValues[f.name] ?? ""}
                  onChange={(e) => setBodyValues((s) => ({ ...s, [f.name]: e.target.value }))} />
              ) : (
                <input className="input" style={inputStyle} placeholder={f.placeholder}
                  value={bodyValues[f.name] ?? ""}
                  onChange={(e) => setBodyValues((s) => ({ ...s, [f.name]: e.target.value }))} />
              )}
            </FieldRow>
          ))}
        </Block>
      )}

      {testable ? (
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" onClick={send} disabled={running} className="btn btn-primary">
            {running ? "Envoi…" : "Envoyer la requête"}
          </button>
          <span className="muted" style={{ fontSize: "0.8rem" }}>Exécuté avec votre clé (injectée côté serveur).</span>
        </div>
      ) : (
        <p className="muted" style={{ fontSize: "0.85rem", margin: 0 }}>
          {ep.multipart
            ? "Endpoint multipart — testez-le dans Postman (Body → form-data), exemple cURL ci-dessous."
            : "Endpoint de téléchargement — utilisez l'URL directement dans le navigateur ou Postman."}
        </p>
      )}

      {err && <p style={{ color: "var(--danger)", margin: 0 }}>{err}</p>}

      {result && (
        <Block title={`Réponse — HTTP ${result.status} ${result.ok ? "✅" : "❌"}`}>
          <Code text={typeof result.body === "string" ? result.body : JSON.stringify(result.body, null, 2)} />
        </Block>
      )}

      <Block title="Exemple (cURL / Postman)">
        <Code text={curlSnippet()} />
        <p className="muted" style={{ fontSize: "0.78rem", margin: "0.5rem 0 0" }}>
          Dans Postman : méthode <strong>{ep.method}</strong>, URL <code>{apiBaseUrl}{ep.path}</code>
          {ep.auth && <> , en-tête <code>x-api-key</code> = votre clé</>}
          {ep.method === "POST" && !ep.multipart && <> , Body → raw → JSON</>}
          {ep.multipart && <> , Body → form-data</>}.
        </p>
      </Block>
    </section>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 style={{ margin: "0 0 0.55rem", fontSize: "0.78rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)" }}>
        {title}
      </h4>
      {children}
    </div>
  );
}

/** Ligne de champ : libellé (nom + type + requis) à gauche, contrôle à droite, description dessous. */
function FieldRow({
  name, type, required, desc, children,
}: {
  name: string; type?: string; required?: boolean; desc: string; children: React.ReactNode;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "160px 1fr", gap: "0.6rem", alignItems: "start", marginBottom: "0.7rem" }}>
      <div style={{ paddingTop: "0.4rem" }}>
        <code style={{ fontSize: "0.84rem", fontWeight: 600 }}>{name}</code>
        {required && <span style={{ color: "var(--danger)", marginLeft: 3 }}>*</span>}
        {type && <div className="muted" style={{ fontSize: "0.72rem" }}>{type}</div>}
      </div>
      <div>
        {children}
        <div className="muted" style={{ fontSize: "0.76rem", marginTop: "0.25rem" }}>{desc}</div>
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = { width: "100%", fontSize: "0.85rem" };

function Code({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  }
  return (
    <div style={{ position: "relative" }}>
      <button type="button" onClick={copy} className="btn btn-ghost btn-sm" style={{ position: "absolute", top: 6, right: 6 }}>
        {copied ? "Copié ✓" : "Copier"}
      </button>
      <pre style={{
        background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: 8,
        padding: "0.9rem", paddingRight: "5rem", overflow: "auto", fontSize: "0.82rem",
        margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word",
      }}>
        {text}
      </pre>
    </div>
  );
}
