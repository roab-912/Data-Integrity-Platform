import { listAdminUsers } from "@/lib/admin";
import AdminUsersTable from "@/components/AdminUsersTable";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Utilisateurs" };

export default async function AdminUsersPage() {
  const users = await listAdminUsers();

  return (
    <div>
      <header style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Utilisateurs</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>{users.length} compte(s).</p>
      </header>

      <AdminUsersTable users={users} />
    </div>
  );
}
