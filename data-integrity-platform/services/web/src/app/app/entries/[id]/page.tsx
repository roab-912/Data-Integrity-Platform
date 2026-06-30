import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { userApiFetch, type Entry } from "@/lib/client-api";
import type { ApiError } from "@/lib/api";
import StatusBadge from "@/components/StatusBadge";

export const dynamic = "force-dynamic";

export default async function EntryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  let entry: Entry;
  try {
    entry = await userApiFetch<Entry>(user.id, `/api/v1/entries/${encodeURIComponent(id)}`);
  } catch (err) {
    const status = (err as ApiError).status;
    if (status === 404 || status === 403) notFound();
    throw err;
  }

  // Lifecycle: pending → anchored_l2 (protégé) → anchored_l1 (confirmé).
  const reached = entry.status === "anchored_l1" ? 3 : entry.status === "anchored_l2" ? 2 : 1;
  const payload = entry.payload as Record<string, unknown> | null;
  const filename = payload && payload.type === "file" ? String(payload.filename ?? "") : null;

  return (
    <div>
      <Link href="/app/entries" style={{ fontSize: "0.85rem" }}>
        ← Mes documents
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <h1 style={{ fontSize: "1.5rem", margin: "0.5rem 0" }}>
          {filename ?? "Document"}
        </h1>
        <StatusBadge status={entry.status} />
      </div>

      {/* Plain-language lifecycle so a non-technical user sees where their proof stands. */}
      <ol style={timeline}>
        <Step done={reached >= 1} title="Document reçu" body="L'empreinte de votre document a été calculée et enregistrée." />
        <Step done={reached >= 2} title="Protégé" body="L'empreinte est scellée dans un lot horodaté, prête à être ancrée." />
        <Step done={reached >= 3} title="Confirmé sur la blockchain" body="La preuve est inscrite de façon définitive sur un registre public." />
      </ol>

      <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1.5rem", margin: "1.5rem 0" }}>
        <dt style={dt}>Protégé le</dt>
        <dd style={dd}>{new Date(entry.created_at).toLocaleString("fr-FR")}</dd>
        <dt style={dt}>Mots-clés</dt>
        <dd style={dd}>{entry.tags.join(", ") || "—"}</dd>
      </dl>

      <p style={{ fontSize: "0.9rem" }}>
        <Link href="/app/proofs">Générer ou télécharger une preuve →</Link>
      </p>

      {/* Technical details — collapsed by default, kept for experts / auditors. */}
      <details style={{ border: "1px solid var(--border)", borderRadius: 12, padding: "0.7rem 1rem", marginTop: "1.5rem" }}>
        <summary style={{ cursor: "pointer", fontSize: "0.9rem", fontWeight: 600 }}>
          Détails techniques
        </summary>
        <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1.5rem", margin: "1rem 0 0.5rem" }}>
          <dt style={dt}>ID</dt>
          <dd style={dd}><code>{entry.id}</code></dd>
          <dt style={dt}>N° d&apos;écriture</dt>
          <dd style={dd}>{entry.client_sequence_number}</dd>
          <dt style={dt}>Empreinte (data_hash)</dt>
          <dd style={{ ...dd, fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}>{entry.data_hash}</dd>
          <dt style={dt}>Ancre L2</dt>
          <dd style={dd}>{entry.latest_anchor_l2_id ?? "—"}</dd>
        </dl>
        <h3 style={{ fontSize: "0.9rem", margin: "1rem 0 0.4rem" }}>Données enregistrées</h3>
        <pre
          style={{
            background: "var(--surface-2)",
            border: "1px solid var(--border)",
            borderRadius: 8,
            padding: "1rem",
            overflow: "auto",
            fontSize: "0.85rem",
            margin: 0,
          }}
        >
          {JSON.stringify(entry.payload, null, 2)}
        </pre>
      </details>
    </div>
  );
}

function Step({ done, title, body }: { done: boolean; title: string; body: string }) {
  return (
    <li style={{ display: "flex", gap: "0.75rem", alignItems: "flex-start" }}>
      <span
        aria-hidden
        style={{
          flex: "none",
          width: 22,
          height: 22,
          borderRadius: 999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "0.75rem",
          fontWeight: 700,
          background: done ? "var(--success)" : "var(--surface-2)",
          color: done ? "var(--on-accent, #fff)" : "var(--muted)",
          border: done ? "none" : "1px solid var(--border)",
        }}
      >
        {done ? "✓" : ""}
      </span>
      <div>
        <div style={{ fontWeight: 600, fontSize: "0.95rem", color: done ? "var(--fg)" : "var(--muted)" }}>{title}</div>
        <div className="muted" style={{ fontSize: "0.85rem" }}>{body}</div>
      </div>
    </li>
  );
}

const timeline: React.CSSProperties = {
  listStyle: "none",
  padding: 0,
  margin: "1.25rem 0",
  display: "flex",
  flexDirection: "column",
  gap: "1rem",
};
const dt: React.CSSProperties = { color: "var(--muted)", fontSize: "0.9rem" };
const dd: React.CSSProperties = { margin: 0, fontSize: "0.9rem" };
