import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, TrustlessPillars, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="hero">
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "5.5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Preuves cryptographiques · vérifiables par tous
          </span>

          <h1 style={{ fontSize: "3.25rem", lineHeight: 1.08, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Prouvez que vos données n&apos;ont pas changé,{" "}
            <span className="gradient-text">sans demander qu&apos;on vous croie.</span>
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 660, margin: "0 auto" }}>
            Scellez vos documents et données avec une empreinte cryptographique inscrite sur une
            blockchain publique. N&apos;importe qui peut vérifier, à tout moment, qu&apos;ils sont
            authentiques et antérieurs à une date — <strong>sans nous faire confiance</strong>.
          </p>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "2rem", flexWrap: "wrap", justifyContent: "center" }}>
            {user ? (
              <Link href="/app" className="btn btn-primary">Aller au tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">Commencer gratuitement</Link>
            )}
            <Link href="/verify" className="btn btn-ghost">Vérifier une preuve</Link>
          </div>

          <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
            Essai 14 jours · Vérificateur open-source · Aucune carte bancaire pour démarrer
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        {/* ── En une phrase (pour tout le monde) ───────────────── */}
        <section className="card" style={{ display: "grid", gap: "0.6rem", textAlign: "center", padding: "1.75rem" }}>
          <span className="eyebrow" style={{ marginBottom: 0 }}>En une phrase</span>
          <p style={{ fontSize: "1.25rem", margin: 0, lineHeight: 1.5 }}>
            On calcule une <strong>empreinte unique</strong> de votre fichier — comme une signature
            mathématique — et on l&apos;inscrit sur une <strong>blockchain publique</strong>. Si une
            seule virgule change, l&apos;empreinte ne correspond plus. La preuve, elle, reste vérifiable
            pour toujours.
          </p>
        </section>

        <ConfianceVsPreuve />
        <TrustlessPillars />
        <CryptoBasis />

        {/* ── Comment ça marche ───────────────────────────────── */}
        <section style={{ marginTop: "4.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Quatre étapes, une preuve inaltérable</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Enregistrez" body="Envoyez un fichier ou des données. Nous en calculons l'empreinte — vos données ne quittent pas votre contrôle." />
            <Step n={2} title="Ancrez" body="L'empreinte rejoint un arbre de Merkle dont la racine est inscrite sur la blockchain." />
            <Step n={3} title="Récupérez la preuve" body="Téléchargez un fichier de preuve autonome, signé et horodaté." />
            <Step n={4} title="Vérifiez" body="Vous, ou un tiers, vérifiez l'intégrité à tout moment — en ligne ou hors-ligne." />
          </ol>
        </section>

        {/* ── Ce que ça vous apporte (bénéfices mesurables) ────── */}
        <section style={{ marginTop: "4.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Ce que ça vous apporte</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Des garanties concrètes, mesurables</h2>
          </div>
          <div className="card">
            <ul
              className="checklist"
              style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", display: "grid", gap: "0.7rem 1.75rem" }}
            >
              <li><strong>Date certaine&nbsp;:</strong>&nbsp;prouvez qu&apos;un document existait avant une date précise.</li>
              <li><strong>Intégrité&nbsp;:</strong>&nbsp;détectez la moindre modification, au caractère près.</li>
              <li><strong>Opposabilité&nbsp;:</strong>&nbsp;une preuve recevable, qui ne dépend pas de notre parole.</li>
              <li><strong>Indépendance&nbsp;:</strong>&nbsp;vérifiable par un tiers sans compte ni accès à nos serveurs.</li>
              <li><strong>Pérennité&nbsp;:</strong>&nbsp;la preuve survit à notre plateforme.</li>
              <li><strong>Conformité&nbsp;:</strong>&nbsp;horodatage RFC 3161, idéal pour vos audits ISO / eIDAS.</li>
            </ul>
          </div>
        </section>

        {/* ── Solutions par métier ────────────────────────────── */}
        <section style={{ marginTop: "4.5rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Solutions par métier</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Découvrez la solution sous votre angle</h2>
          </div>
          <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
            <SolutionCard
              href="/solutions/rh-finance"
              eyebrow="RH & Finance"
              title="Prouver qu'un document est authentique"
              body="Factures, contrats, bulletins, justificatifs : une preuve datée et opposable, expliquée sans jargon technique."
              cta="Voir la solution RH / Finance →"
            />
            <SolutionCard
              href="/solutions/juridique"
              eyebrow="Juridique & Notarial"
              title="Une date certaine, opposable"
              body="Contrats, procès-verbaux, mises en demeure, dépôts de création : une preuve d'antériorité vérifiable par tous."
              cta="Voir la solution Juridique →"
            />
            <SolutionCard
              href="/solutions/qualite"
              eyebrow="Qualité & Production"
              title="Conformité et traçabilité prouvées"
              body="Certificats, rapports de contrôle, traçabilité de lot, non-conformités : idéal pour vos audits ISO."
              cta="Voir la solution Qualité →"
            />
            <SolutionCard
              href="/solutions/immobilier"
              eyebrow="Immobilier"
              title="Baux et états des lieux scellés"
              body="Baux, états des lieux, diagnostics, mandats : une preuve datée qui désamorce les litiges."
              cta="Voir la solution Immobilier →"
            />
            <SolutionCard
              href="/solutions/it-cyber"
              eyebrow="IT & Cybersécurité"
              title="Des logs et audit trails infalsifiables"
              body="Empreintes, arbres de Merkle, ancrage on-chain et RFC 3161 : l'intégrité vérifiable, jusque dans les détails techniques."
              cta="Voir la solution IT / Cyber →"
            />
          </div>
          <div style={{ textAlign: "center", marginTop: "1.5rem" }}>
            <Link href="/solutions" className="btn btn-ghost">Voir toutes les solutions</Link>
          </div>
        </section>

        {/* ── Final CTA ───────────────────────────────────────── */}
        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Prêt à prouver l&apos;intégrité de vos données&nbsp;?</h2>
          <p>Commencez gratuitement en quelques minutes. Vous gardez la main, la preuve parle d&apos;elle-même.</p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            {user ? (
              <Link href="/app" className="btn btn-light">Ouvrir le tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-light">Commencer gratuitement</Link>
            )}
            <Link href="/pricing" className="btn btn-ghost">Voir les tarifs</Link>
          </div>
        </section>
      </main>
    </div>
  );
}

/* ── Building blocks ──────────────────────────────────────────── */
function Step({ n, title, body }: { n: number; title: string; body: string }) {
  return (
    <li className="step">
      <span className="step-num">{n}</span>
      <h3 style={{ margin: "0 0 0.3rem", fontSize: "1rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>{body}</p>
    </li>
  );
}

function SolutionCard({
  href,
  eyebrow,
  title,
  body,
  cta,
}: {
  href: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
}) {
  return (
    <Link href={href} className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
      <span className="eyebrow">{eyebrow}</span>
      <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>{body}</p>
      <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
        {cta}
      </span>
    </Link>
  );
}
