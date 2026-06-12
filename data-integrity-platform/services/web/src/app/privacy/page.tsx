import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";
import { env } from "@/lib/env";

export const metadata = { title: "Politique de confidentialité — Data Integrity Platform" };

const UPDATED = "12 juin 2026";

export default function PrivacyPage() {
  const contact = env.contactEmail;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "3rem 1.5rem", lineHeight: 1.6 }}>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.25rem" }}>Politique de confidentialité</h1>
        <p className="muted" style={{ marginTop: 0 }}>Dernière mise à jour : {UPDATED}</p>

        <Note>
          Modèle à compléter par l&apos;exploitant avant publication (champs entre crochets) et à
          faire valider par un conseil juridique / DPO.
        </Note>

        <H2>1. Responsable de traitement</H2>
        <P>
          <strong>[Raison sociale]</strong>, [forme juridique], [adresse], [SIREN], exploite la
          plateforme Data Integrity Platform et est responsable du traitement des données de votre
          compte. Délégué à la protection des données (DPO) : <strong>[nom / e-mail DPO]</strong>.
          Contact : <a href={`mailto:${contact}`}>{contact}</a>.
        </P>

        <H2>2. Données traitées, finalités et bases légales</H2>
        <ul style={ul}>
          <Li><strong>Adresse e-mail</strong> — authentification, facturation, contact. Base : exécution du contrat.</Li>
          <Li><strong>Mot de passe</strong> (haché, jamais en clair) — authentification. Base : exécution du contrat.</Li>
          <Li><strong>Session</strong> (cookie strictement nécessaire) — maintien de la connexion. Base : exécution du contrat.</Li>
          <Li><strong>Données d&apos;abonnement / paiement</strong> — facturation, via Stripe. Base : contrat + obligation légale (comptabilité).</Li>
          <Li>
            <strong>Contenu des écritures</strong> que vous soumettez via l&apos;API — pour ce contenu,
            <strong> vous êtes responsable de traitement</strong> et nous agissons comme
            <strong> sous-traitant</strong> (art. 28). Seule l&apos;empreinte cryptographique (hash) quitte
            le périmètre du clair ; aucune donnée personnelle n&apos;est inscrite sur la blockchain.
          </Li>
        </ul>

        <H2>3. Destinataires &amp; sous-traitants</H2>
        <P>
          Hébergeur, <strong>Stripe</strong> (paiement), fournisseur RPC blockchain (n&apos;échange que des
          empreintes), autorité d&apos;horodatage RFC 3161 (n&apos;échange qu&apos;un hash). La liste des
          sous-processeurs est tenue à jour ; demandez-la à <a href={`mailto:${contact}`}>{contact}</a>.
        </P>

        <H2>4. Transferts hors UE</H2>
        <P>
          Certains sous-traitants (ex. Stripe) peuvent traiter des données hors de l&apos;Union
          européenne, encadrés par des clauses contractuelles types (CCT). L&apos;hébergement principal
          est situé dans l&apos;[UE / pays].
        </P>

        <H2>5. Durées de conservation</H2>
        <ul style={ul}>
          <Li>Compte : pendant la vie du compte ; <strong>anonymisé</strong> à sa suppression.</Li>
          <Li>Sessions : 30 jours ; les sessions expirées sont purgées automatiquement.</Li>
          <Li>Empreintes (hash) : conservées après effacement du clair, pour garantir l&apos;intégrité due à l&apos;ensemble des utilisateurs.</Li>
          <Li>Données de facturation : durée légale de conservation comptable.</Li>
        </ul>

        <H2>6. Vos droits</H2>
        <P>Vous disposez des droits d&apos;accès, de rectification, d&apos;effacement, de limitation, d&apos;opposition et de portabilité :</P>
        <ul style={ul}>
          <Li><strong>Accès &amp; portabilité</strong> : export JSON de vos données depuis <Link href="/app/settings">Paramètres</Link>.</Li>
          <Li><strong>Effacement</strong> : suppression de compte depuis <Link href="/app/settings">Paramètres</Link> (le clair est effacé, les empreintes conservées).</Li>
          <Li><strong>Rectification</strong> : modification du mot de passe depuis Paramètres ; pour l&apos;e-mail, contactez-nous.</Li>
          <Li>Pour tout autre droit : <a href={`mailto:${contact}`}>{contact}</a>.</Li>
        </ul>
        <P>
          Vous pouvez introduire une réclamation auprès de la <strong>CNIL</strong> (
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">cnil.fr</a>).
        </P>

        <H2>7. Cookies</H2>
        <P>
          Nous n&apos;utilisons qu&apos;un <strong>cookie de session strictement nécessaire</strong>
          (<code>dip_session</code>, httpOnly) au fonctionnement de l&apos;authentification. Aucun cookie
          publicitaire ni traceur tiers — aucun consentement préalable n&apos;est donc requis.
        </P>

        <H2>8. Sécurité</H2>
        <P>
          Mots de passe hachés (scrypt), secrets chiffrés au repos (AES-256-GCM), contrôle d&apos;accès
          par rôle et par clé API, en-têtes de sécurité, limitation de débit, et journaux expurgés des
          secrets et adresses IP. Le transport est chiffré (TLS).
        </P>

        <H2>9. Blockchain &amp; effacement</H2>
        <P>
          Par conception, <strong>aucune donnée personnelle n&apos;est écrite sur la blockchain</strong> :
          seules des racines de Merkle (empreintes d&apos;empreintes) y sont ancrées. À l&apos;effacement,
          le contenu en clair est supprimé hors-chaîne, rendant l&apos;empreinte on-chain non réversible
          vers une donnée personnelle.
        </P>

        <H2>10. Contact</H2>
        <P>
          Pour toute question relative à vos données : <a href={`mailto:${contact}`}>{contact}</a>.
        </P>
      </main>
    </div>
  );
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>{children}</h2>;
}
function P({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: "0.5rem 0" }}>{children}</p>;
}
function Li({ children }: { children: React.ReactNode }) {
  return <li style={{ margin: "0.35rem 0" }}>{children}</li>;
}
function Note({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="muted"
      style={{
        border: "1px solid var(--border)",
        background: "var(--surface-2)",
        borderRadius: "var(--radius-sm)",
        padding: "0.75rem 1rem",
        fontSize: "0.85rem",
      }}
    >
      {children}
    </p>
  );
}

const ul: React.CSSProperties = { paddingLeft: "1.25rem", margin: "0.5rem 0" };
