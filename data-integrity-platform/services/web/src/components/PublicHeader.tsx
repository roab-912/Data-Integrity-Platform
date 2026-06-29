import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import LogoutButton from "@/components/LogoutButton";
import SettingsMenu from "@/components/SettingsMenu";
import AdminLink from "@/components/AdminLink";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * Shared chrome for every public (unauthenticated-friendly) page: landing,
 * pricing, verify, download, login, signup. Keeps one navigation pattern across
 * the whole public surface instead of each page rolling its own.
 */
export default async function PublicHeader() {
  const user = await getSessionUser();

  return (
    <header className="nav">
      <div className="nav-links">
        <Link href="/" className="brand">
          <span className="brand-dot" />
          Data Integrity
        </Link>
        <Link href="/solutions/rh-finance" className="nav-link">RH / Finance</Link>
        <Link href="/solutions/it-cyber" className="nav-link">IT / Cyber</Link>
        <Link href="/pricing" className="nav-link">Tarifs</Link>
        <Link href="/verify" className="nav-link">Vérifier</Link>
      </div>

      {user ? (
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <ThemeToggle />
          {user.role === "admin" && <AdminLink />}
          <Link href="/app" className="btn btn-primary btn-sm">Tableau de bord</Link>
          <span className="muted" style={{ fontSize: "0.85rem" }}>{user.email}</span>
          <SettingsMenu />
          <LogoutButton />
        </div>
      ) : (
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <ThemeToggle />
          <Link href="/login" className="nav-link">Connexion</Link>
          <Link href="/signup" className="btn btn-primary btn-sm">Créer un compte</Link>
        </div>
      )}
    </header>
  );
}
