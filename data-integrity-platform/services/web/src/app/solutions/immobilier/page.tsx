import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Immobilier — Preuve de baux, états des lieux et diagnostics | Data Integrity Platform",
  description:
    "Scellez baux, états des lieux, diagnostics et mandats au moment de leur signature. Une preuve datée et infalsifiable, opposable en cas de litige locatif ou de vente.",
};

export default async function ImmobilierSolutionPage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      <section className="hero">
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Pour les professionnels de l&apos;immobilier
          </span>

          <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Scellez baux et <span className="gradient-text">états des lieux.</span>
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 660, margin: "0 auto" }}>
            Baux, états des lieux, diagnostics, mandats : figez chaque document au moment de sa
            signature et obtenez une <strong>preuve datée et infalsifiable</strong>, opposable en
            cas de litige locatif ou de transaction.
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
            Aucune compétence technique requise · Vérification indépendante
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        <section className="card" style={{ marginBottom: "3rem" }}>
          <span className="eyebrow">Le besoin</span>
          <h2 style={{ fontSize: "1.5rem", margin: "0 0 0.6rem" }}>
            « Quel était l&apos;état du bien à l&apos;entrée, et le bail signé n&apos;a-t-il pas changé ? »
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "1rem" }}>
            Un état des lieux ou un bail contesté tourne vite au litige. Scellez chaque document à
            sa signature : vous prouvez <strong>quand</strong> il a été établi et qu&apos;il est resté
            <strong> identique</strong>, une preuve que locataire, bailleur ou tribunal peuvent
            vérifier eux-mêmes.
          </p>
        </section>

        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <span className="eyebrow">Cas d&apos;usage</span>
          <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Pensé pour votre activité</h2>
        </div>
        <div style={grid}>
          <Feature title="Baux & avenants" body="Figez la version signée d'un bail. Chacun peut vérifier qu'aucune clause n'a été modifiée après signature." />
          <Feature title="États des lieux" body="Scellez l'état des lieux d'entrée et de sortie, photos et observations incluses : une preuve datée incontestable." />
          <Feature title="Diagnostics techniques" body="Horodatez DPE, amiante, électricité… : la preuve qu'un diagnostic existait et était valide à la date indiquée." />
          <Feature title="Mandats de vente" body="Datez la signature d'un mandat et son contenu, prêt à produire en cas de contestation de commission." />
        </div>

        <section style={{ marginTop: "4rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Trois étapes, zéro complexité</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Vous déposez" body="Importez un document ou saisissez-le depuis un modèle (bail, état des lieux, diagnostic, mandat)." />
            <Step n={2} title="Nous scellons" body="Une empreinte unique est calculée et horodatée. Le document ne quitte pas vos systèmes." />
            <Step n={3} title="Vous obtenez une preuve" body="Un fichier de preuve daté et vérifiable par tous, prêt à présenter en cas de litige." />
          </ol>
        </section>

        <section className="card" style={{ marginTop: "3.5rem" }}>
          <span className="eyebrow">Ce que ça vous apporte</span>
          <div style={{ ...grid, marginTop: "1rem" }}>
            <Mini title="Litiges sécurisés" body="Une preuve datée et indépendante qui désamorce les contestations locatives." />
            <Mini title="Confidentialité" body="Seule l'empreinte est traitée : les documents restent chez vous." />
            <Mini title="Vérification autonome" body="Locataire, bailleur ou tribunal vérifient eux-mêmes, en ligne ou hors-ligne." />
          </div>
        </section>

        <ConfianceVsPreuve
          title="Une preuve qui désamorce le litige"
          intro={
            <>
              Face à un locataire, un acquéreur ou un juge, votre état des lieux ne vaut que s&apos;il
              ne repose ni sur votre parole, ni sur la nôtre. Ici, la date et l&apos;intégrité sont
              ancrées publiquement et horodatées par une autorité indépendante.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Pas besoin d&apos;être expert : baux, états des lieux et diagnostics reposent sur des
              standards éprouvés — empreinte cryptographique, ancrage public et horodatage RFC 3161 —
              que chaque partie peut contrôler elle-même.
            </>
          }
        />

        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Sécurisez votre prochain bail ou état des lieux.</h2>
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
