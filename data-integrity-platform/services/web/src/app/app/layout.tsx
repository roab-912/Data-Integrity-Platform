import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getEntitlements } from "@/lib/entitlements";
import NavLink from "@/components/NavLink";
import LogoutButton from "@/components/LogoutButton";
import SettingsMenu from "@/components/SettingsMenu";
import AdminLink from "@/components/AdminLink";
import ThemeToggle from "@/components/ThemeToggle";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const entitlements = await getEntitlements(user);

  return (
    <div style={{ minHeight: "100vh" }}>
      <header className="nav">
        <div className="nav-links">
          <Link href="/" className="brand">
            <span className="brand-dot" />
            Data Integrity
          </Link>
          <NavLink href="/app" exact>Accueil</NavLink>
          <NavLink href="/app/entries">Mes documents</NavLink>
          {entitlements.templates && <NavLink href="/app/templates">Modèles</NavLink>}
          <NavLink href="/app/proofs">Mes preuves</NavLink>
          <NavLink href="/app/billing">Facturation</NavLink>
        </div>
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <ThemeToggle />
          <Link href="/" className="btn btn-ghost btn-sm" title="Retour à l'accueil">
            ← Accueil
          </Link>
          {user.role === "admin" && <AdminLink />}
          <span className="muted" style={{ fontSize: "0.85rem" }}>{user.email}</span>
          <SettingsMenu />
          <LogoutButton />
        </div>
      </header>
      <main style={{ maxWidth: 980, margin: "0 auto", padding: "2.25rem 1.5rem" }}>
        {children}
      </main>
    </div>
  );
}
