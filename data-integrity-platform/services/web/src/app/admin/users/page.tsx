import { listAdminUsers } from "@/lib/admin";
import AdminUserLimitForm from "@/components/AdminUserLimitForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Utilisateurs" };

const SUB: Record<string, { label: string; color: string }> = {
  active: { label: "Actif", color: "var(--success)" },
  trialing: { label: "Essai", color: "var(--info)" },
  past_due: { label: "Impayé", color: "var(--warning)" },
  canceled: { label: "Annulé", color: "var(--muted)" },
  incomplete: { label: "Incomplet", color: "var(--warning)" },
};

export default async function AdminUsersPage() {
  const users = await listAdminUsers();

  return (
    <div>
      <header style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "1.9rem", margin: 0 }}>Utilisateurs</h1>
        <p className="muted" style={{ margin: "0.35rem 0 0" }}>{users.length} compte(s).</p>
      </header>

      <div className="card" style={{ padding: "0.5rem 0.75rem", overflowX: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th>Email</th>
              <th>Rôle</th>
              <th>Plan</th>
              <th>Abonnement</th>
              <th>Écritures (mois)</th>
              <th>Preuves (reste)</th>
              <th>Quota mensuel</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const sub = u.sub_status ? SUB[u.sub_status] : null;
              const ratio =
                u.monthly_write_limit && u.monthly_write_limit > 0
                  ? u.writes_this_month / u.monthly_write_limit
                  : 0;
              const writeUnlimited =
                u.monthly_write_limit !== null && u.monthly_write_limit >= 1_000_000;
              const proofUnlimited =
                u.monthly_proof_limit !== null && u.monthly_proof_limit >= 1_000_000;
              const proofsLeft =
                u.monthly_proof_limit === null
                  ? null
                  : Math.max(0, u.monthly_proof_limit - u.proofs_this_month);
              return (
                <tr key={u.id}>
                  <td>
                    {u.email}
                    {u.role === "admin" && <span className="muted" style={{ fontSize: "0.75rem" }}> · admin</span>}
                  </td>
                  <td>{u.role}</td>
                  <td>{u.plan_name ?? "—"}</td>
                  <td>
                    {sub ? (
                      <span className="badge">
                        <span className="dot" style={{ background: sub.color }} />
                        {sub.label}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="tnum">
                    {u.monthly_write_limit === null ? (
                      "—"
                    ) : writeUnlimited ? (
                      <span>
                        {u.writes_this_month.toLocaleString("fr-FR")}
                        <span className="muted" style={{ fontSize: "0.78rem" }}> / illimité</span>
                      </span>
                    ) : (
                      <span style={{ color: ratio >= 1 ? "var(--danger)" : undefined }}>
                        {u.writes_this_month.toLocaleString("fr-FR")} / {u.monthly_write_limit.toLocaleString("fr-FR")}
                      </span>
                    )}
                  </td>
                  <td className="tnum">
                    {u.monthly_proof_limit === null ? (
                      "—"
                    ) : proofUnlimited ? (
                      "illimité"
                    ) : (
                      <span style={{ color: proofsLeft === 0 ? "var(--danger)" : undefined }}>
                        {proofsLeft!.toLocaleString("fr-FR")}
                        <span className="muted" style={{ fontSize: "0.78rem" }}>
                          {" "}/ {u.monthly_proof_limit.toLocaleString("fr-FR")}
                        </span>
                      </span>
                    )}
                  </td>
                  <td>
                    <AdminUserLimitForm
                      userId={u.id}
                      writeLimit={u.monthly_write_limit}
                      proofLimit={u.monthly_proof_limit}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {users.length === 0 && <p className="muted">Aucun utilisateur.</p>}
    </div>
  );
}
