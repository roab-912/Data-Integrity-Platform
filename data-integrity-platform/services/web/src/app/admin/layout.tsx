import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import NavLink from "@/components/NavLink";
import LogoutButton from "@/components/LogoutButton";
import SettingsMenu from "@/components/SettingsMenu";
import ThemeToggle from "@/components/ThemeToggle";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin();

  return (
    <div style={{ minHeight: "100vh" }}>
      <header className="nav">
        <div className="nav-links">
          <Link href="/" className="brand">
            <span className="brand-dot" />
            Data Integrity
          </Link>
          <NavLink href="/admin" exact>Dashboard</NavLink>
          <NavLink href="/admin/users">Utilisateurs</NavLink>
          <NavLink href="/admin/entries">Écritures</NavLink>
          <NavLink href="/admin/proofs">Preuves</NavLink>
          <NavLink href="/admin/anchors">Ancrages</NavLink>
          <NavLink href="/admin/audit">Journal</NavLink>
        </div>
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <ThemeToggle />
          <Link href="/" className="btn btn-ghost btn-sm" title="Retour à l'accueil">
            ← Accueil
          </Link>
          <Link href="/app" className="btn btn-ghost btn-sm">Espace utilisateur</Link>
          <span className="muted" style={{ fontSize: "0.85rem" }}>{user.email}</span>
          <SettingsMenu />
          <LogoutButton />
        </div>
      </header>
      <main style={{ maxWidth: 1120, margin: "0 auto", padding: "2.25rem 1.5rem" }}>
        {children}
      </main>
    </div>
  );
}
