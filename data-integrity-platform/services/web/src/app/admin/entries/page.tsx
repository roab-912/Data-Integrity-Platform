import Link from "next/link";
import { listAdminEntries } from "@/lib/admin";
import StatusBadge from "@/components/StatusBadge";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Écritures" };

const STATUSES = [
  { value: "", label: "Tous" },
  { value: "pending", label: "En attente" },
  { value: "anchored_l2", label: "Ancré L2" },
  { value: "anchored_l1", label: "Ancré L1" },
];

export default async function AdminEntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status && STATUSES.some((s) => s.value === sp.status) ? sp.status : "";
  const rows = await listAdminEntries(300, status || undefined).catch(() => []);
  const inflight = rows.some((r) => r.status === "pending");

  return (
    <div>
      <AutoRefresh enabled={inflight} />
      <header style={{ marginBottom: "1.25rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Écritures</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Statut et propriétaire de chaque écriture. Le contenu des écritures n&apos;est pas exposé.
        </p>
      </header>

      <nav style={{ display: "flex", gap: "0.5rem", margin: "0 0 1.25rem", flexWrap: "wrap" }}>
        {STATUSES.map((s) => (
          <Link
            key={s.value}
            href={s.value ? `/admin/entries?status=${s.value}` : "/admin/entries"}
            className={`nav-link${status === s.value ? " active" : ""}`}
            style={{ border: "1px solid var(--border)" }}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <p className="muted">Aucune écriture.</p>
      ) : (
        <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Statut</th>
                <th>Utilisateur</th>
                <th>ID</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString("fr-FR")}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td>{r.email ?? <span className="muted">{r.client_id}</span>}</td>
                  <td style={mono}>{r.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const mono: React.CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: "0.78rem", color: "var(--muted)" };
