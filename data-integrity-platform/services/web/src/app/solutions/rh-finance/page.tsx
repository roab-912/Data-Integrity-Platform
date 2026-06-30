import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "RH & Finance — Preuves de documents | Data Integrity Platform",
  description:
    "Prouvez qu'un document (facture, contrat, bulletin, justificatif) existait à une date donnée et n'a pas été modifié depuis. Une preuve simple à présenter en cas d'audit ou de litige.",
};

export default async function RhFinanceSolutionPage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="hero">
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Pour les équipes RH &amp; Finance
          </span>

          <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Prouvez qu&apos;un document existait{" "}
            <span className="gradient-text">et n&apos;a pas été modifié.</span>
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 660, margin: "0 auto" }}>
            Factures, contrats, bulletins de paie, justificatifs… Scellez vos documents
            au moment où vous les créez et obtenez une <strong>preuve datée et infalsifiable</strong>,
            facile à présenter lors d&apos;un audit, d&apos;un contrôle ou d&apos;un litige.
          </p>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "2rem", flexWrap: "wrap", justifyContent: "center" }}>
            {user ? (
              <Link href="/app" className="btn btn-primary">Aller au tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">Commencer gratuitement</Link>
            )}
            <Link href="/solutions" className="btn btn-ghost">Voir tous les métiers</Link>
          </div>

          <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
            Aucune compétence technique requise · Aucune carte bancaire pour démarrer
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        {/* ── Le problème ─────────────────────────────────────── */}
        <section className="card" style={{ marginBottom: "3rem" }}>
          <span className="eyebrow">Le besoin</span>
          <h2 style={{ fontSize: "1.5rem", margin: "0 0 0.6rem" }}>
            « Comment prouver que ce document n&apos;a pas été modifié après coup ? »
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "1rem" }}>
            Un PDF, un export comptable ou un contrat se modifient sans laisser de trace.
            Lors d&apos;un contrôle fiscal, d&apos;un audit ou d&apos;un désaccord, vous devez pouvoir
            démontrer <strong>quand</strong> un document a été établi et qu&apos;il est resté
            <strong> identique</strong> depuis. C&apos;est exactement ce que nous apportons.
          </p>
        </section>

        {/* ── Cas d'usage ─────────────────────────────────────── */}
        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <span className="eyebrow">Cas d&apos;usage</span>
          <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Pensé pour votre quotidien</h2>
        </div>
        <div style={grid}>
          <Feature title="Factures & justificatifs" body="Scellez chaque facture émise ou reçue. Preuve d'antériorité opposable en cas de contrôle ou de litige fournisseur." />
          <Feature title="Contrats & avenants" body="Figez la version signée d'un contrat. Tout le monde peut vérifier qu'aucune clause n'a été changée après signature." />
          <Feature title="Documents RH" body="Bulletins de paie, attestations, dossiers salariés : une preuve datée, sans stocker le document chez nous." />
          <Feature title="Clôtures comptables" body="Horodatez vos états et exports à la clôture. Une trace fiable pour les commissaires aux comptes." />
        </div>

        {/* ── Comment ça marche (simplifié) ───────────────────── */}
        <section style={{ marginTop: "4rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Trois étapes, zéro complexité</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Vous déposez" body="Importez un document ou saisissez une écriture depuis un modèle (facture, contrat, document RH…)." />
            <Step n={2} title="Nous scellons" body="Une empreinte unique du document est calculée et horodatée. Votre document, lui, ne quitte pas vos systèmes." />
            <Step n={3} title="Vous obtenez une preuve" body="Un fichier PDF de preuve, daté et vérifiable par n'importe qui, prêt à présenter en cas de besoin." />
          </ol>
        </section>

        {/* ── Pourquoi nous faire confiance ───────────────────── */}
        <section className="card" style={{ marginTop: "3.5rem" }}>
          <span className="eyebrow">Ce que ça vous apporte</span>
          <div style={{ ...grid, marginTop: "1rem" }}>
            <Mini title="Valeur probante" body="Une preuve datée et indépendante, vérifiable sans avoir à nous faire confiance." />
            <Mini title="Conformité & RGPD" body="Nous ne conservons qu'une empreinte du document — pas son contenu. Idéal pour les données sensibles." />
            <Mini title="Audits simplifiés" body="Fournissez un fichier de preuve clair à vos auditeurs ; ils vérifient en autonomie." />
          </div>
        </section>

        <ConfianceVsPreuve
          intro={
            <>
              Lors d&apos;un contrôle fiscal, d&apos;un audit ou d&apos;un litige, une preuve ne vaut
              que si elle ne dépend ni de votre parole, ni de la nôtre. La garantie est ici
              mathématique et publique.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Pas besoin d&apos;être expert : vos documents reposent sur des standards éprouvés,
              les mêmes qu&apos;utilisent les banques et les États.
            </>
          }
        />

        {/* ── CTA ─────────────────────────────────────────────── */}
        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Sécurisez votre prochain document dès aujourd&apos;hui.</h2>
          <p>Créez un compte gratuit et générez votre première preuve en quelques minutes.</p>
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

function Feature({ title, body }: { title: string; body: string }) {
  return (
    <section className="card card-hover">
      <h3 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>{body}</p>
    </section>
  );
}

function Mini({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h3 style={{ margin: "0 0 0.3rem", fontSize: "1rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.88rem" }}>{body}</p>
    </div>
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

const grid: React.CSSProperties = {
  display: "grid",
  gap: "1rem",
  gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
};
