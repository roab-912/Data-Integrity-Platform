import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      <main style={{ maxWidth: 880, margin: "0 auto", padding: "5rem 1.5rem" }}>
        <span className="badge" style={{ marginBottom: "1.25rem" }}>
          <span className="dot" style={{ background: "var(--accent)" }} />
          Preuves cryptographiques ancrées on-chain
        </span>

        <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1rem", letterSpacing: "-0.03em" }}>
          L&apos;intégrité de vos données,{" "}
          <span
            style={{
              background: "var(--accent-gradient)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}
          >
            prouvée et vérifiable.
          </span>
        </h1>

        <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 620 }}>
          Ancrez vos données sur blockchain et obtenez des preuves cryptographiques
          que n&apos;importe qui peut vérifier de manière indépendante — sans nous faire confiance.
        </p>

        <div style={{ display: "flex", gap: "0.75rem", marginTop: "2rem", flexWrap: "wrap" }}>
          {user ? (
            <Link href="/app" className="btn btn-primary">Aller au tableau de bord</Link>
          ) : (
            <Link href="/signup" className="btn btn-primary">Créer un compte</Link>
          )}
          <Link href="/pricing" className="btn btn-ghost">Voir les tarifs</Link>
          <Link href="/verify" className="btn btn-ghost">Vérifier une preuve</Link>
        </div>

        <div
          style={{
            display: "grid",
            gap: "1rem",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            marginTop: "4rem",
          }}
        >
          <Feature title="Ancrage multi-couches" body="Agrégation Merkle L2 horaire, ancrage L1 quotidien sur Ethereum." />
          <Feature title="Vérification indépendante" body="Un CLI open-source recalcule et vérifie vos preuves hors-ligne." />
          <Feature title="Horodatage RFC 3161" body="Chaque racine est contre-signée par une autorité de temps." />
        </div>
      </main>
    </div>
  );
}

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <section className="card card-hover">
      <h3 style={{ margin: "0 0 0.4rem", fontSize: "1rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>{body}</p>
    </section>
  );
}
