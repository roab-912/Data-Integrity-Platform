import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="hero">
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "5.5rem 1.5rem 4rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Preuves cryptographiques ancrées on-chain
          </span>

          <h1 style={{ fontSize: "3.25rem", lineHeight: 1.08, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            L&apos;intégrité de vos données,{" "}
            <span className="gradient-text">prouvée et vérifiable.</span>
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 640, margin: "0 auto" }}>
            Ancrez vos données sur blockchain et obtenez des preuves cryptographiques
            que n&apos;importe qui peut vérifier de manière indépendante — sans nous faire confiance.
          </p>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "2rem", flexWrap: "wrap", justifyContent: "center" }}>
            {user ? (
              <Link href="/app" className="btn btn-primary">Aller au tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">Créer un compte gratuit</Link>
            )}
            <Link href="/verify" className="btn btn-ghost">Vérifier une preuve</Link>
          </div>

          <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
            Vérificateur open-source · Aucune carte bancaire requise pour démarrer
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        {/* ── Features ────────────────────────────────────────── */}
        <div
          style={{
            display: "grid",
            gap: "1rem",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          }}
        >
          <Feature
            icon={<IconLayers />}
            title="Ancrage multi-couches"
            body="Agrégation Merkle L2 horaire, ancrage L1 quotidien sur Ethereum. Coûts mutualisés, garanties maximales."
          />
          <Feature
            icon={<IconShield />}
            title="Vérification indépendante"
            body="Un vérificateur open-source recalcule et confirme vos preuves hors-ligne, sans dépendre de nos serveurs."
          />
          <Feature
            icon={<IconClock />}
            title="Horodatage RFC 3161"
            body="Chaque racine est contre-signée par une autorité de temps de confiance, prouvant l'antériorité."
          />
        </div>

        {/* ── How it works ────────────────────────────────────── */}
        <section style={{ marginTop: "4.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Quatre étapes, une preuve inaltérable</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Enregistrez" body="Envoyez vos données via l'API. Nous calculons une empreinte cryptographique unique." />
            <Step n={2} title="Ancrez" body="L'empreinte rejoint un arbre de Merkle, dont la racine est inscrite on-chain." />
            <Step n={3} title="Récupérez la preuve" body="Téléchargez un fichier de preuve autonome, signé et horodaté." />
            <Step n={4} title="Vérifiez" body="Vous, ou un tiers, vérifiez l'intégrité à tout moment — en ligne ou hors-ligne." />
          </ol>
        </section>

        {/* ── Solutions par métier ────────────────────────────── */}
        <section style={{ marginTop: "4.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Solutions par métier</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Découvrez la solution sous votre angle</h2>
          </div>
          <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
            <Link href="/solutions/rh-finance" className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">RH &amp; Finance</span>
              <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>Prouver qu&apos;un document est authentique</h3>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
                Factures, contrats, bulletins, justificatifs : une preuve datée et opposable,
                expliquée sans jargon technique.
              </p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution RH / Finance →
              </span>
            </Link>
            <Link href="/solutions/juridique" className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">Juridique &amp; Notarial</span>
              <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>Une date certaine, opposable</h3>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
                Contrats, procès-verbaux, mises en demeure, dépôts de création : une preuve
                d&apos;antériorité vérifiable par tous.
              </p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution Juridique →
              </span>
            </Link>
            <Link href="/solutions/qualite" className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">Qualité &amp; Production</span>
              <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>Conformité et traçabilité prouvées</h3>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
                Certificats, rapports de contrôle, traçabilité de lot, non-conformités : idéal
                pour vos audits ISO.
              </p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution Qualité →
              </span>
            </Link>
            <Link href="/solutions/immobilier" className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">Immobilier</span>
              <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>Baux et états des lieux scellés</h3>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
                Baux, états des lieux, diagnostics, mandats : une preuve datée qui désamorce les
                litiges.
              </p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution Immobilier →
              </span>
            </Link>
            <Link href="/solutions/it-cyber" className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">IT &amp; Cybersécurité</span>
              <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>Des logs et audit trails infalsifiables</h3>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
                Empreintes, arbres de Merkle, ancrage on-chain et RFC 3161 : l&apos;intégrité
                vérifiable, jusque dans les détails techniques.
              </p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution IT / Cyber →
              </span>
            </Link>
          </div>
          <div style={{ textAlign: "center", marginTop: "1.5rem" }}>
            <Link href="/solutions" className="btn btn-ghost">Voir toutes les solutions</Link>
          </div>
        </section>

        {/* ── Final CTA ───────────────────────────────────────── */}
        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Prêt à prouver l&apos;intégrité de vos données&nbsp;?</h2>
          <p>Commencez gratuitement en quelques minutes, ou explorez la documentation et les tarifs.</p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            {user ? (
              <Link href="/app" className="btn btn-light">Ouvrir le tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-light">Créer un compte gratuit</Link>
            )}
            <Link href="/pricing" className="btn btn-ghost">Voir les tarifs</Link>
          </div>
        </section>
      </main>
    </div>
  );
}

function Feature({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <section className="card card-hover">
      <span className="feature-icon">{icon}</span>
      <h3 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>{body}</p>
    </section>
  );
}

function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="step">
      <span className="step-num">{n}</span>
      <h3 style={{ margin: "0 0 0.3rem", fontSize: "1rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>{body}</p>
    </li>
  );
}

/* ── Inline icons (stroke = currentColor) ─────────────────────── */
function IconLayers() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}
function IconShield() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}
function IconClock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 16 14" />
    </svg>
  );
}
