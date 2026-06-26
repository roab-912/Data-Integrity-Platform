import { listAuditLog } from "@/lib/admin";
import AdminAuditTable from "@/components/AdminAuditTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Journal" };

export default async function AdminAuditPage() {
  const rows = await listAuditLog(150);

  return (
    <div>
      <header style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Journal d&apos;audit</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>
          Trace immuable des actions privilégiées · {rows.length} entrée(s).
        </p>
      </header>

      <AdminAuditTable rows={rows} />
    </div>
  );
}
