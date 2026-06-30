import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Juridique & Notarial — Date certaine et preuve d'antériorité | Data Integrity Platform",
  description:
    "Donnez une date certaine et infalsifiable à vos contrats, procès-verbaux, mises en demeure et créations. Une preuve d'antériorité opposable, vérifiable par tous.",
};

export default async function JuridiqueSolutionPage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      <section className="hero">
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Pour les professionnels du droit
          </span>

          <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Donnez une <span className="gradient-text">date certaine</span> à vos actes.
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 660, margin: "0 auto" }}>
            Contrats signés, procès-verbaux, constats, mises en demeure, dépôts de création :
            obtenez une <strong>preuve d&apos;antériorité datée et infalsifiable</strong>, opposable
            et vérifiable par n&apos;importe qui — sans avoir à nous faire confiance.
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
            Aucune donnée confidentielle transmise · Vérification indépendante
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        <section className="card" style={{ marginBottom: "3rem" }}>
          <span className="eyebrow">Le besoin</span>
          <h2 style={{ fontSize: "1.5rem", margin: "0 0 0.6rem" }}>
            « Comment prouver qu&apos;un document existait à cette date, sans avoir été modifié ? »
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "1rem" }}>
            La date certaine et l&apos;intégrité d&apos;un acte sont décisives en cas de litige. Plutôt
            que de dépendre d&apos;un tiers de confiance unique, scellez vos documents au moment de
            leur établissement et obtenez une preuve cryptographique <strong>opposable</strong>,
            que la partie adverse comme le juge peuvent vérifier en autonomie.
          </p>
        </section>

        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <span className="eyebrow">Cas d&apos;usage</span>
          <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Pensé pour votre pratique</h2>
        </div>
        <div style={grid}>
          <Feature title="Contrats & signatures" body="Figez la version signée d'un contrat ou d'un avenant. Chacun peut vérifier qu'aucune clause n'a été modifiée après coup." />
          <Feature title="Procès-verbaux & constats" body="Horodatez un PV d'assemblée ou un constat dès sa rédaction : une trace datée et infalsifiable." />
          <Feature title="Mises en demeure" body="Scellez le contenu et la date d'envoi d'une mise en demeure, prête à produire en cas de contentieux." />
          <Feature title="Dépôts de création" body="Établissez l'antériorité d'une œuvre, d'un dessin ou d'un savoir-faire, sans en divulguer le contenu." />
        </div>

        <section style={{ marginTop: "4rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Trois étapes, zéro complexité</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Vous déposez" body="Importez un acte ou saisissez-le depuis un modèle (contrat, PV, mise en demeure, dépôt)." />
            <Step n={2} title="Nous scellons" body="Une empreinte unique est calculée et horodatée. L'acte lui-même ne quitte pas vos systèmes." />
            <Step n={3} title="Vous obtenez une preuve" body="Un fichier de preuve daté et vérifiable par tous, prêt à produire en cas de litige." />
          </ol>
        </section>

        <section className="card" style={{ marginTop: "3.5rem" }}>
          <span className="eyebrow">Ce que ça vous apporte</span>
          <div style={{ ...grid, marginTop: "1rem" }}>
            <Mini title="Valeur probante" body="Une preuve datée et indépendante, opposable et vérifiable sans intermédiaire." />
            <Mini title="Confidentialité" body="Seule l'empreinte est traitée : le contenu de l'acte reste chez vous." />
            <Mini title="Vérification autonome" body="La partie adverse, un confrère ou le juge vérifient eux-mêmes, en ligne ou hors-ligne." />
          </div>
        </section>

        <ConfianceVsPreuve
          title="Une preuve opposable, pas une parole"
          intro={
            <>
              Devant un tribunal ou face à un tiers, une preuve d&apos;antériorité ne peut pas
              reposer sur la confiance en un prestataire. Ici, elle est ancrée publiquement et
              horodatée par une autorité indépendante.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Des standards reconnus — horodatage RFC 3161 (eIDAS), ancrage sur registre public —
              qu&apos;un expert judiciaire peut contrôler lui-même.
            </>
          }
        />

        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Donnez une date certaine à votre prochain acte.</h2>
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
