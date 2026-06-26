import Link from "next/link";
import { listAdminEntries } from "@/lib/admin";
import AdminEntriesTable from "@/components/AdminEntriesTable";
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

      <AdminEntriesTable rows={rows} />
    </div>
  );
}
