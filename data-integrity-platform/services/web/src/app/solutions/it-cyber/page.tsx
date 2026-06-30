import Link from "next/link";
import { getSessionUser } from "@/lib/session";
import PublicHeader from "@/components/PublicHeader";
import { ConfianceVsPreuve, CryptoBasis } from "@/components/marketing";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "IT & Cybersécurité — Intégrité & audit trail infalsifiable | Data Integrity Platform",
  description:
    "Scellez logs, audit trails et artefacts forensics par empreinte cryptographique, agrégation Merkle et ancrage on-chain horodaté (RFC 3161). Vérification indépendante via API et vérificateur open-source.",
};

export default async function ItCyberSolutionPage() {
  const user = await getSessionUser();

  return (
    <div>
      <PublicHeader />

      {/* ── Hero ──────────────────────────────────────────────── */}
      <section className="hero">
        <div style={{ maxWidth: 900, margin: "0 auto", padding: "5rem 1.5rem 3.5rem", textAlign: "center" }}>
          <span className="badge" style={{ marginBottom: "1.25rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Pour les équipes IT &amp; Cybersécurité
          </span>

          <h1 style={{ fontSize: "3rem", lineHeight: 1.1, margin: "0 0 1.1rem", letterSpacing: "-0.03em" }}>
            Logs et preuves d&apos;intégrité{" "}
            <span className="gradient-text">infalsifiables et vérifiables.</span>
          </h1>

          <p className="muted" style={{ fontSize: "1.15rem", maxWidth: 700, margin: "0 auto" }}>
            Transformez vos journaux, audit trails et artefacts forensics en preuves
            <em> tamper-evident</em> : empreinte cryptographique par entrée, agrégation
            Merkle, ancrage on-chain horodaté <strong>RFC 3161</strong>. Vérifiables par un
            tiers, sans dépendre de vos serveurs ni des nôtres.
          </p>

          <div style={{ display: "flex", gap: "0.75rem", marginTop: "2rem", flexWrap: "wrap", justifyContent: "center" }}>
            {user ? (
              <Link href="/app" className="btn btn-primary">Aller au tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-primary">Créer un compte</Link>
            )}
            <Link href="/verify" className="btn btn-ghost">Vérifier une preuve</Link>
            <Link href="/solutions" className="btn btn-ghost">Voir tous les métiers</Link>
          </div>

          <p className="muted" style={{ fontSize: "0.85rem", marginTop: "1rem" }}>
            API REST · Vérificateur open-source · Empreintes uniquement (aucun contenu stocké)
          </p>
        </div>
      </section>

      <main style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        {/* ── Le problème ─────────────────────────────────────── */}
        <section className="card" style={{ marginBottom: "3rem" }}>
          <span className="eyebrow">Le problème</span>
          <h2 style={{ fontSize: "1.5rem", margin: "0 0 0.6rem" }}>
            Un attaquant — ou un insider — peut altérer des logs après coup.
          </h2>
          <p className="muted" style={{ margin: 0, fontSize: "1rem" }}>
            Des journaux stockés en base ou sur disque restent modifiables, y compris par un
            administrateur. Sans ancre externe, impossible de prouver qu&apos;une ligne de log,
            un événement SIEM ou une pièce forensics n&apos;a pas été <strong>modifié, supprimé
            ou antidaté</strong>. Nous fournissons cette ancre indépendante et horodatée.
          </p>
        </section>

        {/* ── Cas d'usage ─────────────────────────────────────── */}
        <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
          <span className="eyebrow">Cas d&apos;usage</span>
          <h2 style={{ fontSize: "1.9rem", margin: 0 }}>Là où l&apos;intégrité compte vraiment</h2>
        </div>
        <div style={grid}>
          <Feature title="Intégrité des logs & SIEM" body="Scellez vos flux de logs (applicatifs, système, accès) à l'ingestion. Détection immédiate de toute altération ou suppression a posteriori." />
          <Feature title="Chaîne de custody / forensics" body="Ancrez les empreintes des artefacts de réponse à incident. Preuve d'antériorité et d'intégrité recevable." />
          <Feature title="Audit trail applicatif" body="Tracez les actions sensibles (changements de config, accès privilégiés) dans un journal vérifiable et inviolable." />
          <Feature title="Conformité ISO 27001 / NIS2" body="Apportez une preuve technique d'intégrité et de non-répudiation pour vos exigences d'audit et de reporting." />
        </div>

        {/* ── Pipeline technique ──────────────────────────────── */}
        <section style={{ marginTop: "4rem" }}>
          <div style={{ textAlign: "center", marginBottom: "2rem" }}>
            <span className="eyebrow">Pipeline d&apos;ancrage</span>
            <h2 style={{ fontSize: "1.9rem", margin: 0 }}>De l&apos;événement à la preuve on-chain</h2>
          </div>
          <ol className="steps">
            <Step n={1} title="Empreinte" body="À l'ingestion (POST /entries), chaque entrée est hachée (keccak-256 / SHA-256). Le contenu n'est jamais conservé — seule l'empreinte l'est." />
            <Step n={2} title="Agrégation Merkle L2" body="Les empreintes sont regroupées dans un arbre de Merkle ; sa racine est ancrée sur une couche L2 (coût mutualisé, fréquence horaire)." />
            <Step n={3} title="Ancrage L1" body="Les racines L2 sont elles-mêmes agrégées et ancrées quotidiennement sur Ethereum (L1) — garantie maximale d'immuabilité." />
            <Step n={4} title="Horodatage RFC 3161" body="Chaque racine est contre-signée par une autorité d'horodatage qualifiée (eIDAS), prouvant l'antériorité indépendamment de la chaîne." />
            <Step n={5} title="Vérification" body="Le fichier de preuve contient les chemins de Merkle et les références on-chain. Rejouable via l'API ou le vérificateur open-source, hors-ligne." />
          </ol>
        </section>

        {/* ── Détails techniques ──────────────────────────────── */}
        <section className="card" style={{ marginTop: "3.5rem" }}>
          <span className="eyebrow">Sous le capot</span>
          <div style={{ ...grid, marginTop: "1rem" }}>
            <Mini title="Empreintes & preuves" body="keccak-256 ou SHA-256 ; chemins de Merkle inclus dans la preuve pour reconstruire la racine indépendamment." />
            <Mini title="Ancrage 2 couches" body="L2 horaire + L1 quotidien sur Ethereum. Vérification on-chain de l'existence de la racine via le smart contract." />
            <Mini title="Intégration" body="API REST + clé API, modèles d'écriture (ingestion logs, audit trail, API SIEM), idempotent et scriptable." />
            <Mini title="Zéro confiance" body="Le vérificateur open-source recalcule tout localement : vous ne dépendez ni de nos serveurs, ni d'un tiers." />
          </div>
        </section>

        <ConfianceVsPreuve
          title="Tamper-evident, pas « tamper-trust »"
          intro={
            <>
              Un log n&apos;est probant que s&apos;il ne repose sur la confiance en aucun
              administrateur — y compris les vôtres et les nôtres. L&apos;intégrité est garantie par
              l&apos;ancrage on-chain et l&apos;horodatage, pas par une politique interne.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              Des primitives standards et auditables : hachage keccak-256 / SHA-256, arbres de
              Merkle, ancrage Ethereum et jetons RFC 3161 — recalculables par le vérificateur
              open-source.
            </>
          }
        />

        {/* ── CTA ─────────────────────────────────────────────── */}
        <section className="cta-band" style={{ marginTop: "4.5rem" }}>
          <h2>Rendez vos journaux infalsifiables.</h2>
          <p>Créez un compte, récupérez une clé API et ancrez votre premier flux en quelques minutes.</p>
          <div style={{ display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            {user ? (
              <Link href="/app" className="btn btn-light">Ouvrir le tableau de bord</Link>
            ) : (
              <Link href="/signup" className="btn btn-light">Créer un compte</Link>
            )}
            <Link href="/verify" className="btn btn-ghost">Vérifier une preuve</Link>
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
