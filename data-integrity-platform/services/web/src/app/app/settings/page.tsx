import Link from "next/link";
import { requireUser } from "@/lib/auth";
import ChangePasswordForm from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paramètres — Data Integrity Platform" };

export default async function SettingsPage() {
  const user = await requireUser();

  return (
    <div>
      <h1 style={{ fontSize: "1.8rem" }}>Paramètres</h1>

      <section className="card" style={{ marginTop: "1.5rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Compte</h2>
        <dl style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "0.5rem 1.5rem", margin: 0 }}>
          <dt className="muted" style={{ fontSize: "0.9rem" }}>Email</dt>
          <dd style={{ margin: 0, fontSize: "0.9rem" }}>{user.email}</dd>
          <dt className="muted" style={{ fontSize: "0.9rem" }}>Rôle</dt>
          <dd style={{ margin: 0, fontSize: "0.9rem" }}>{user.role === "admin" ? "Administrateur" : "Utilisateur"}</dd>
          <dt className="muted" style={{ fontSize: "0.9rem" }}>Identifiant client</dt>
          <dd style={{ margin: 0, fontSize: "0.9rem" }}>
            <code>{user.client_id}</code>{" "}
            <Link href="/app/api-key" style={{ fontSize: "0.85rem" }}>Gérer ma clé API →</Link>
          </dd>
        </dl>
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Changer de mot de passe</h2>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
