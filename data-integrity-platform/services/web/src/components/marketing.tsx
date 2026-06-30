import type React from "react";

/**
 * Shared marketing sections used across the public pages (home, solutions,
 * métier, verify, pricing). They carry the core message — security rests on
 * public cryptographic standards, not on trusting us — so the wording stays
 * consistent everywhere. Each section accepts an optional `intro` so a page can
 * frame it in its own vocabulary.
 */

/* ── Confiance vs Preuve ──────────────────────────────────────── */
export function ConfianceVsPreuve({
  title = "La confiance ne se prouve pas. Une empreinte, si.",
  intro,
}: {
  title?: string;
  intro?: React.ReactNode;
}) {
  return (
    <section style={{ marginTop: "4.5rem" }}>
      <div style={{ textAlign: "center", marginBottom: "2rem" }}>
        <span className="eyebrow">La différence</span>
        <h2 style={{ fontSize: "1.9rem", margin: 0 }}>{title}</h2>
        <p className="muted" style={{ maxWidth: 640, margin: "0.6rem auto 0" }}>
          {intro ?? (
            <>
              La plupart des solutions vous demandent de <em>croire</em> qu&apos;un tiers n&apos;a
              rien modifié. Ici, la garantie est mathématique et publique.
            </>
          )}
        </p>
      </div>
      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <div className="card">
          <span className="badge" style={{ background: "var(--surface-2)", marginBottom: "0.8rem" }}>
            <span className="dot" style={{ background: "var(--muted)" }} />
            Le modèle classique — la confiance
          </span>
          <ul className="checklist" style={{ gap: "0.65rem" }}>
            <CrossItem>On vous demande de croire un prestataire sur parole.</CrossItem>
            <CrossItem>Si ses serveurs sont compromis, la preuve peut être falsifiée.</CrossItem>
            <CrossItem>Si l&apos;entreprise disparaît, votre preuve disparaît avec elle.</CrossItem>
            <CrossItem>Difficile à opposer : « c&apos;est leur système qui le dit ».</CrossItem>
          </ul>
        </div>
        <div className="card" style={{ borderColor: "var(--accent)", boxShadow: "0 0 0 1px var(--accent), var(--shadow)" }}>
          <span className="badge" style={{ background: "var(--accent-soft)", color: "var(--accent-strong)", marginBottom: "0.8rem" }}>
            <span className="dot" style={{ background: "var(--accent)" }} />
            Notre modèle — la preuve
          </span>
          <ul className="checklist" style={{ gap: "0.65rem" }}>
            <li>Une empreinte mathématique, impossible à falsifier sans être détecté.</li>
            <li>Scellée sur une blockchain publique que personne ne contrôle.</li>
            <li>Horodatée par une autorité de temps indépendante (RFC 3161).</li>
            <li>Vérifiable par n&apos;importe qui, même si nous disparaissons.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ── Vous n'avez pas à nous croire (3 piliers) ────────────────── */
export function TrustlessPillars({
  title = "Vous n'avez pas à nous croire",
  intro,
}: {
  title?: string;
  intro?: React.ReactNode;
}) {
  return (
    <section style={{ marginTop: "4.5rem" }}>
      <div style={{ textAlign: "center", marginBottom: "2rem" }}>
        <span className="eyebrow">Sans confiance, par conception</span>
        <h2 style={{ fontSize: "1.9rem", margin: 0 }}>{title}</h2>
        <p className="muted" style={{ maxWidth: 640, margin: "0.6rem auto 0" }}>
          {intro ?? (
            <>
              La sécurité ne repose pas sur notre réputation, mais sur des normes cryptographiques
              publiques. Toute personne — un juge, un auditeur, un client — peut le confirmer seule.
            </>
          )}
        </p>
      </div>
      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <FeatureCard
          icon={<IconEye />}
          title="Vérifiable par n'importe qui"
          body="Une preuve autonome que vos clients, partenaires ou un tribunal peuvent contrôler eux-mêmes, sans compte chez nous."
        />
        <FeatureCard
          icon={<IconOffline />}
          title="Hors-ligne, sans nos serveurs"
          body="Le vérificateur est open-source et fonctionne sans connexion. La preuve tient même si notre plateforme s'arrête."
        />
        <FeatureCard
          icon={<IconGlobe />}
          title="Ancrée sur une blockchain publique"
          body="La trace est inscrite sur un registre public et immuable, que ni nous ni personne ne pouvons réécrire."
        />
      </div>
    </section>
  );
}

/* ── Sur quoi ça repose (3 normes) ────────────────────────────── */
export function CryptoBasis({
  title = "Trois normes cryptographiques éprouvées",
  intro,
}: {
  title?: string;
  intro?: React.ReactNode;
}) {
  return (
    <section style={{ marginTop: "4.5rem" }}>
      <div style={{ textAlign: "center", marginBottom: "2rem" }}>
        <span className="eyebrow">Sur quoi ça repose</span>
        <h2 style={{ fontSize: "1.9rem", margin: 0 }}>{title}</h2>
        <p className="muted" style={{ maxWidth: 640, margin: "0.6rem auto 0" }}>
          {intro ?? (
            <>
              Rien d&apos;exotique : des standards utilisés par les banques, les États et Ethereum,
              combinés pour donner une preuve simple à vérifier.
            </>
          )}
        </p>
      </div>
      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        <Pillar
          icon={<IconFingerprint />}
          tag="Empreinte (hash)"
          title="Une signature unique du fichier"
          simple="Comme une empreinte digitale : deux fichiers identiques la partagent, le moindre changement la transforme."
          tech="SHA-256 / Keccak-256, agrégés dans un arbre de Merkle."
        />
        <Pillar
          icon={<IconLayers />}
          tag="Ancrage on-chain"
          title="Scellé sur Ethereum"
          simple="La racine des empreintes est publiée sur une blockchain publique : une trace que personne ne peut effacer ni antidater."
          tech="Agrégation Merkle L2 horaire, ancrage L1 quotidien."
        />
        <Pillar
          icon={<IconClock />}
          tag="Horodatage"
          title="Une date certaine"
          simple="Une autorité de temps de confiance contre-signe l'instant exact, prouvant l'antériorité."
          tech="Jeton d'horodatage RFC 3161 (eIDAS)."
        />
      </div>
    </section>
  );
}

/* ── Building blocks ──────────────────────────────────────────── */
function FeatureCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <section className="card card-hover">
      <span className="feature-icon">{icon}</span>
      <h3 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>{body}</p>
    </section>
  );
}

export function Pillar({
  icon,
  tag,
  title,
  simple,
  tech,
}: {
  icon: React.ReactNode;
  tag: string;
  title: string;
  simple: string;
  tech: string;
}) {
  return (
    <section className="card card-hover" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.7rem" }}>
        <span className="feature-icon" style={{ marginBottom: 0 }}>{icon}</span>
        <span className="eyebrow" style={{ margin: 0 }}>{tag}</span>
      </div>
      <h3 style={{ margin: 0, fontSize: "1.1rem" }}>{title}</h3>
      <p className="muted" style={{ margin: 0, fontSize: "0.9rem" }}>{simple}</p>
      <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--accent-strong)" }}>
        <span className="muted">Sous le capot&nbsp;:</span> {tech}
      </p>
    </section>
  );
}

/** Checklist item with a red cross instead of the green check (the "trust" column). */
function CrossItem({ children }: { children: React.ReactNode }) {
  return (
    <li style={{ listStyle: "none", display: "flex", alignItems: "flex-start", gap: "0.55rem", fontSize: "0.9rem", color: "var(--muted)" }}>
      <span aria-hidden style={{ color: "var(--danger)", fontWeight: 700, lineHeight: 1.5, flex: "none" }}>✕</span>
      <span>{children}</span>
    </li>
  );
}

/* ── Inline icons (stroke = currentColor) ─────────────────────── */
export function IconLayers() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </svg>
  );
}
export function IconClock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 16 14" />
    </svg>
  );
}
export function IconFingerprint() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 11a2 2 0 0 0-2 2c0 2 .5 3.5 1 5" />
      <path d="M8 9a5 5 0 0 1 8 2c0 3 .5 5 1 6.5" />
      <path d="M5 11a7 7 0 0 1 13-3" />
      <path d="M12 15c.3 2 .6 3.2 1.2 4.5" />
    </svg>
  );
}
export function IconEye() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
export function IconOffline() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5a7 7 0 0 1 11-2" />
      <path d="M8.5 16a3.5 3.5 0 0 1 5-1" />
      <line x1="3" y1="3" x2="21" y2="21" />
    </svg>
  );
}
export function IconGlobe() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18z" />
    </svg>
  );
}
