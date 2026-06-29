"use client";

import AdminUserLimitForm from "@/components/AdminUserLimitForm";
import { usePaged, Pager } from "@/components/pagination";
import type { AdminUserRow } from "@/lib/admin";

const PAGE_SIZE = 12;

const SUB: Record<string, { label: string; color: string }> = {
  active: { label: "Actif", color: "var(--success)" },
  trialing: { label: "Essai", color: "var(--info)" },
  past_due: { label: "Impayé", color: "var(--warning)" },
  canceled: { label: "Annulé", color: "var(--muted)" },
  incomplete: { label: "Incomplet", color: "var(--warning)" },
};

/** Admin users list with client-side pagination. */
export default function AdminUsersTable({ users }: { users: AdminUserRow[] }) {
  const { visible, ...pg } = usePaged(users, PAGE_SIZE);

  if (users.length === 0) {
    return <p className="muted">Aucun utilisateur.</p>;
  }

  return (
    <div>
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
            {visible.map((u) => {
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
              // The plan grants access (and thus a quota floor) when the sub is
              // live, or canceled but not yet expired. Mirrors hasAccess().
              const planAccess = u.sub_status
                ? ["active", "trialing", "past_due"].includes(u.sub_status) ||
                  (u.sub_status === "canceled" &&
                    !!u.current_period_end &&
                    new Date(u.current_period_end) > new Date())
                : false;
              const writeFloor =
                planAccess && u.plan_write_limit !== null ? u.plan_write_limit : 1;
              const proofFloor = planAccess
                ? u.plan_proof_limit ?? 1_000_000
                : 1;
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
                      <>
                        <span style={{ color: ratio >= 1 ? "var(--danger)" : undefined }}>
                          {u.writes_this_month.toLocaleString("fr-FR")} / {u.monthly_write_limit.toLocaleString("fr-FR")}
                        </span>
                        <UsagePct used={u.writes_this_month} limit={u.monthly_write_limit} />
                      </>
                    )}
                  </td>
                  <td className="tnum">
                    {u.monthly_proof_limit === null ? (
                      "—"
                    ) : proofUnlimited ? (
                      "illimité"
                    ) : (
                      <>
                        <span style={{ color: proofsLeft === 0 ? "var(--danger)" : undefined }}>
                          {proofsLeft!.toLocaleString("fr-FR")}
                          <span className="muted" style={{ fontSize: "0.78rem" }}>
                            {" "}/ {u.monthly_proof_limit.toLocaleString("fr-FR")}
                          </span>
                        </span>
                        <UsagePct used={u.proofs_this_month} limit={u.monthly_proof_limit} />
                      </>
                    )}
                  </td>
                  <td>
                    <AdminUserLimitForm
                      userId={u.id}
                      writeLimit={u.monthly_write_limit}
                      proofLimit={u.monthly_proof_limit}
                      writeFloor={writeFloor}
                      proofFloor={proofFloor}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />
    </div>
  );
}

/** Mini-barre + pourcentage d'utilisation d'un quota mensuel. */
function UsagePct({ used, limit }: { used: number; limit: number }) {
  if (limit <= 0) return null;
  const pct = Math.min(100, Math.round((used / limit) * 100));
  const color = pct >= 100 ? "var(--danger)" : pct >= 80 ? "var(--warning)" : "var(--accent)";
  return (
    <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: "0.4rem" }}>
      <div style={{ flex: 1, minWidth: 56, height: 5, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color }} />
      </div>
      <span style={{ fontSize: "0.72rem", color, fontWeight: 600 }}>{pct}%</span>
    </div>
  );
}
