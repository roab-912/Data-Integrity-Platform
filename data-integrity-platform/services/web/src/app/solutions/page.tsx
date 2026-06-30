import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const metadata = {
  title: "Solutions par métier — Preuves d'intégrité | Data Integrity Platform",
  description:
    "Découvrez comment prouver l'intégrité et l'antériorité de vos documents selon votre métier : RH & Finance, Juridique, Qualité, Immobilier, IT & Cybersécurité.",
};

const SOLUTIONS = [
  {
    href: "/solutions/rh-finance",
    eyebrow: "RH & Finance",
    title: "Documents authentiques et opposables",
    body: "Factures, bulletins de paie, contrats, justificatifs : une preuve datée, expliquée sans jargon.",
  },
  {
    href: "/solutions/juridique",
    eyebrow: "Juridique & Notarial",
    title: "Date certaine et preuve d'antériorité",
    body: "Contrats, procès-verbaux, mises en demeure, dépôts de création : opposables et vérifiables par tous.",
  },
  {
    href: "/solutions/qualite",
    eyebrow: "Qualité & Production",
    title: "Conformité et traçabilité prouvées",
    body: "Certificats, rapports de contrôle, traçabilité de lot, non-conformités : idéal pour vos audits ISO.",
  },
  {
    href: "/solutions/immobilier",
    eyebrow: "Immobilier",
    title: "Baux et états des lieux scellés",
    body: "Baux, états des lieux, diagnostics, mandats : une preuve datée qui désamorce les litiges.",
  },
  {
    href: "/solutions/it-cyber",
    eyebrow: "IT & Cybersécurité",
    title: "Logs et audit trails infalsifiables",
    body: "Empreintes, arbres de Merkle, ancrage on-chain et RFC 3161 : l'intégrité vérifiable jusqu'au détail.",
  },
];

export default function SolutionsHubPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 980, margin: "0 auto", padding: "3.5rem 1.5rem 5rem" }}>
        <div style={{ textAlign: "center", marginBottom: "2.5rem" }}>
          <span className="eyebrow">Solutions par métier</span>
          <h1 style={{ fontSize: "2.2rem", margin: "0 0 0.5rem" }}>
            La preuve d&apos;intégrité, sous l&apos;angle de votre métier
          </h1>
          <p className="muted" style={{ maxWidth: 600, margin: "0 auto" }}>
            Le même socle cryptographique, décliné pour vos usages concrets. Choisissez votre
            domaine pour découvrir des exemples et des modèles prêts à l&apos;emploi.
          </p>
        </div>

        <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
          {SOLUTIONS.map((s) => (
            <Link key={s.href} href={s.href} className="card card-hover" style={{ textDecoration: "none", color: "inherit" }}>
              <span className="eyebrow">{s.eyebrow}</span>
              <h2 style={{ margin: "0.2rem 0 0.4rem", fontSize: "1.15rem" }}>{s.title}</h2>
              <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>{s.body}</p>
              <span style={{ display: "inline-block", marginTop: "0.8rem", color: "var(--accent)", fontWeight: 600, fontSize: "0.9rem" }}>
                Voir la solution →
              </span>
            </Link>
          ))}
        </div>

        <ConfianceVsPreuve
          intro={
            <>
              Quel que soit votre métier, le socle est identique : vous ne demandez à personne de
              vous croire. La preuve est mathématique, ancrée publiquement et vérifiable par tous.
            </>
          }
        />
        <CryptoBasis />

        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Votre métier n&apos;est pas listé ?</h2>
          <p>Le service s&apos;adapte à tout document. Créez un compte ou parlez-en avec nous.</p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/signup" className="btn btn-light">Commencer gratuitement</Link>
            <Link href="/pricing" className="btn btn-ghost">Voir les tarifs</Link>
          </div>
        </section>
      </main>
    </div>
  );
}
