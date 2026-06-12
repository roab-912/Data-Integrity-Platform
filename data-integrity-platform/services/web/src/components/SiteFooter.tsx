import Link from "next/link";

/** Global footer — keeps mandatory legal links (privacy) reachable everywhere. */
export default function SiteFooter() {
  const year = new Date().getFullYear();
  return (
    <footer
      style={{
        borderTop: "1px solid var(--border)",
        marginTop: "auto",
        padding: "1.5rem",
      }}
    >
      <div
        style={{
          maxWidth: 1120,
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          gap: "0.5rem 1.25rem",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: "0.85rem",
        }}
      >
        <span className="muted">© {year} Data Integrity Platform</span>
        <nav style={{ display: "flex", gap: "1.25rem", flexWrap: "wrap" }}>
          <Link href="/privacy" className="nav-link">Confidentialité</Link>
          <Link href="/pricing" className="nav-link">Tarifs</Link>
          <Link href="/verify" className="nav-link">Vérifier une preuve</Link>
        </nav>
      </div>
    </footer>
  );
}
