import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getEmailVerifiedAt } from "@/lib/users";
import { getEntitlements } from "@/lib/entitlements";
import ChangePasswordForm from "@/components/ChangePasswordForm";
import DeleteAccountForm from "@/components/DeleteAccountForm";
import EmailSettings from "@/components/EmailSettings";
import WorkspaceSettings from "@/components/WorkspaceSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Paramètres — Data Integrity Platform" };

export default async function SettingsPage() {
  const user = await requireUser();
  const emailVerifiedAt = await getEmailVerifiedAt(user.id);
  const entitlements = await getEntitlements(user);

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

      {(entitlements.workspaces || entitlements.templates) && (
        <section className="card" style={{ marginTop: "1rem" }}>
          <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Espace de travail</h2>
          {entitlements.workspaces && <WorkspaceSettings current={user.workspace} />}
          {entitlements.templates && (
            <p className="muted" style={{ fontSize: "0.85rem", marginBottom: 0 }}>
              <Link href="/app/templates">Gérer mes modèles d&apos;écriture →</Link>
            </p>
          )}
        </section>
      )}

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Adresse e-mail</h2>
        <EmailSettings email={user.email} verified={emailVerifiedAt !== null} />
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Changer de mot de passe</h2>
        <ChangePasswordForm />
      </section>

      <section className="card" style={{ marginTop: "1rem" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0 }}>Mes données</h2>
        <p className="muted" style={{ marginTop: 0, fontSize: "0.9rem" }}>
          Téléchargez l&apos;ensemble des données que nous détenons sur vous (profil, abonnement,
          documents et preuves) au format JSON — droit d&apos;accès et de portabilité (RGPD).
        </p>
        <a href="/api/account/export" download className="btn btn-ghost btn-sm">
          Exporter mes données (JSON)
        </a>
      </section>

      <section className="card" style={{ marginTop: "1rem", borderColor: "var(--danger)" }}>
        <h2 style={{ fontSize: "1.1rem", marginTop: 0, color: "var(--danger)" }}>
          Supprimer mon compte
        </h2>
        <DeleteAccountForm isAdmin={user.role === "admin"} />
      </section>
    </div>
  );
}
