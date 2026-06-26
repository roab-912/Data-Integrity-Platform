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

  return (
    <div>
      <Link href="/app/entries" style={{ fontSize: "0.85rem" }}>
        ← Écritures
      </Link>
      <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
        <h1 style={{ fontSize: "1.5rem", margin: "0.5rem 0" }}>Écriture</h1>
        <StatusBadge status={entry.status} />
      </div>

      <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1.5rem", margin: "1rem 0" }}>
        <dt style={dt}>ID</dt>
        <dd style={dd}><code>{entry.id}</code></dd>
        <dt style={dt}>Créée le</dt>
        <dd style={dd}>{new Date(entry.created_at).toLocaleString("fr-FR")}</dd>
        <dt style={dt}>N° d&apos;écriture</dt>
        <dd style={dd}>{entry.client_sequence_number}</dd>
        <dt style={dt}>Tags</dt>
        <dd style={dd}>{entry.tags.join(", ") || "—"}</dd>
        <dt style={dt}>Empreinte (data_hash)</dt>
        <dd style={{ ...dd, fontFamily: "ui-monospace, monospace", wordBreak: "break-all" }}>{entry.data_hash}</dd>
        <dt style={dt}>Ancre L2</dt>
        <dd style={dd}>{entry.latest_anchor_l2_id ?? "—"}</dd>
      </dl>

      <h2 style={{ fontSize: "1rem" }}>Données</h2>
      <pre
        style={{
          background: "var(--surface-2)",
          border: "1px solid var(--border)",
          borderRadius: 8,
          padding: "1rem",
          overflow: "auto",
          fontSize: "0.85rem",
        }}
      >
        {JSON.stringify(entry.payload, null, 2)}
      </pre>
    </div>
  );
}

const dt: React.CSSProperties = { color: "var(--muted)", fontSize: "0.9rem" };
const dd: React.CSSProperties = { margin: 0, fontSize: "0.9rem" };
