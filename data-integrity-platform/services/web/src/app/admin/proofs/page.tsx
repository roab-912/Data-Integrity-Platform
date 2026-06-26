import Link from "next/link";
import { listAdminProofs } from "@/lib/admin";
import AdminProofsTable from "@/components/AdminProofsTable";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Preuves" };

const STATUSES = [
  { value: "", label: "Toutes" },
  { value: "pending", label: "En attente" },
  { value: "generating", label: "Génération" },
  { value: "ready", label: "Prêtes" },
  { value: "failed", label: "Échecs" },
];

export default async function AdminProofsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const status = sp.status && STATUSES.some((s) => s.value === sp.status) ? sp.status : "";
  const rows = await listAdminProofs(300, status || undefined).catch(() => []);
  const inflight = rows.some((r) => r.status === "pending" || r.status === "generating");

  return (
    <div>
      <AutoRefresh enabled={inflight} />
      <header style={{ marginBottom: "1.25rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Preuves</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Statut et propriétaire de chaque demande de preuve. Le contenu des preuves n&apos;est pas exposé.
        </p>
      </header>

      <nav style={{ display: "flex", gap: "0.5rem", margin: "0 0 1.25rem", flexWrap: "wrap" }}>
        {STATUSES.map((s) => (
          <Link
            key={s.value}
            href={s.value ? `/admin/proofs?status=${s.value}` : "/admin/proofs"}
            className={`nav-link${status === s.value ? " active" : ""}`}
            style={{ border: "1px solid var(--border)" }}
          >
            {s.label}
          </Link>
        ))}
      </nav>

      <AdminProofsTable rows={rows} />
    </div>
  );
}
