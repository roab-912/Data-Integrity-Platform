import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Qualité & Production — Preuve de conformité et traçabilité | Data Integrity Platform",
  description:
    "Prouvez la conformité et la traçabilité de votre production : certificats, rapports de contrôle, traçabilité de lot, non-conformités. Une preuve datée et infalsifiable pour vos audits ISO.",
};

export default async function QualiteSolutionPage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      <section className="hero">
        <div style={{ maxWidth: 880, margin: "0 auto", padding: "5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Pour les équipes Qualité &amp; Production
          </span>

          <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Prouvez la <span className="gradient-text">conformité</span> et la traçabilité.
          </h1>

          <p className="muted" style={{ fontSize: "1.2rem", maxWidth: 660, margin: "0 auto" }}>
            Certificats de conformité, rapports de contrôle, traçabilité de lot, non-conformités :
            scellez vos enregistrements qualité au moment où vous les produisez et obtenez une
            <strong> preuve datée et infalsifiable</strong>, idéale pour vos audits ISO et clients.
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
            Compatible démarche ISO 9001 · Vérification indépendante
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        <section className="card" style={{ marginBottom: "3rem" }}>
          <span className="eyebrow">Le besoin</span>
          <h2 style={{ fontSize: "1.5rem", margin: "0 0 0.6rem" }}>
            « Comment garantir qu&apos;un enregistrement qualité n&apos;a pas été modifié après coup ? »
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "1rem" }}>
            Un audit ou une réclamation client exige de démontrer <strong>quand</strong> un contrôle
            a été réalisé et que son résultat est resté <strong>intact</strong>. Scellez chaque
            enregistrement à sa création : vous disposez d&apos;une preuve opposable, vérifiable par
            l&apos;auditeur en toute autonomie.
          </p>
        </section>

        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <span className="eyebrow">Cas d&apos;usage</span>
          <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Pensé pour votre système qualité</h2>
        </div>
        <div style={grid}>
          <Feature title="Certificats de conformité" body="Scellez chaque certificat émis : une preuve d'authenticité et de date que vos clients peuvent vérifier." />
          <Feature title="Rapports de contrôle" body="Figez les résultats de contrôle dès la saisie. Aucun point mesuré ne peut être modifié après validation." />
          <Feature title="Traçabilité de lot" body="Horodatez les fiches de traçabilité de production : une chaîne de preuve fiable du lot à l'expédition." />
          <Feature title="Non-conformités" body="Datez la détection et le traitement d'un écart. Une trace incontestable pour vos revues et vos audits." />
        </div>

        <section style={{ marginTop: "4rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Comment ça marche</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Trois étapes, zéro complexité</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Vous enregistrez" body="Importez un document ou saisissez-le depuis un modèle (certificat, contrôle, lot, non-conformité)." />
            <Step n={2} title="Nous scellons" body="Une empreinte unique est calculée et horodatée. Vos données ne quittent pas vos systèmes." />
            <Step n={3} title="Vous obtenez une preuve" body="Un fichier de preuve daté et vérifiable, prêt à présenter à un auditeur ou un client." />
          </ol>
        </section>

        <section className="card" style={{ marginTop: "3.5rem" }}>
          <span className="eyebrow">Ce que ça vous apporte</span>
          <div style={{ ...grid, marginTop: "1rem" }}>
            <Mini title="Audits simplifiés" body="Fournissez une preuve claire ; l'auditeur vérifie en autonomie, sans accès à vos systèmes." />
            <Mini title="Intégrité garantie" body="Toute modification post-enregistrement devient détectable et démontrable." />
            <Mini title="Confiance client" body="Des certificats vérifiables renforcent la confiance tout au long de votre chaîne." />
          </div>
        </section>

        <ConfianceVsPreuve
          title="Une traçabilité prouvée, pas déclarée"
          intro={
            <>
              Face à un auditeur ou un organisme certificateur, votre traçabilité ne doit pas
              dépendre de notre bonne foi : elle est prouvée par l&apos;ancrage on-chain et
              l&apos;horodatage, contrôlables en toute autonomie.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Des normes adaptées à vos audits ISO : empreinte cryptographique, ancrage public et
              horodatage RFC 3161 — une chaîne de preuve vérifiable sans nous.
            </>
          }
        />

        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Sécurisez votre prochain enregistrement qualité.</h2>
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
