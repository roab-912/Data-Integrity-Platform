import PublicHeader from "@/components/PublicHeader";
import { H2, P, Li, Note, ul } from "@/components/LegalDoc";
import { env } from "@/lib/env";

export const metadata = {
  title: "Mentions légales — Data Integrity Platform",
  description: "Informations légales sur l'éditeur et l'hébergeur de Data Integrity Platform.",
};

const UPDATED = "29 juin 2026";

export default function MentionsLegalesPage() {
  const contact = env.contactEmail;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "3rem 1.5rem", lineHeight: 1.6 }}>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.25rem" }}>Mentions légales</h1>
        <p className="muted" style={{ marginTop: 0 }}>Dernière mise à jour : {UPDATED}</p>

        <Note>
          Modèle à compléter par l&apos;exploitant avant publication (champs entre crochets) et à
          faire valider par un conseil juridique. Obligatoire au titre de la loi pour la confiance
          dans l&apos;économie numérique (LCEN, art. 6-III).
        </Note>

        <H2>1. Éditeur du site</H2>
        <P>
          Le présent site et le service <strong>Data Integrity Platform</strong> sont édités par :
        </P>
        <ul style={ul}>
          <Li><strong>Raison sociale :</strong> [Raison sociale]</Li>
          <Li><strong>Forme juridique :</strong> [SAS / SASU / SARL…]</Li>
          <Li><strong>Capital social :</strong> [montant] €</Li>
          <Li><strong>Siège social :</strong> [adresse complète]</Li>
          <Li><strong>RCS / SIREN :</strong> [ville] [numéro]</Li>
          <Li><strong>N° TVA intracommunautaire :</strong> [FR…]</Li>
          <Li><strong>Contact :</strong> <a href={`mailto:${contact}`}>{contact}</a></Li>
        </ul>

        <H2>2. Directeur de la publication</H2>
        <P><strong>[Nom du représentant légal]</strong>, en qualité de [fonction].</P>

        <H2>3. Hébergement</H2>
        <P>
          Le site est hébergé par <strong>[Nom de l&apos;hébergeur]</strong>, [adresse de
          l&apos;hébergeur], [téléphone / contact de l&apos;hébergeur]. Les données sont hébergées au
          sein de l&apos;[Union européenne / pays].
        </P>

        <H2>4. Propriété intellectuelle</H2>
        <P>
          L&apos;ensemble des contenus du site (marques, logos, textes, interfaces) est protégé par le
          droit de la propriété intellectuelle et demeure la propriété de l&apos;éditeur ou de ses
          partenaires. Le vérificateur hors-ligne est distribué sous licence open-source, selon les
          termes indiqués sur la page de téléchargement.
        </P>

        <H2>5. Données personnelles &amp; cookies</H2>
        <P>
          Le traitement des données personnelles et l&apos;usage des cookies sont décrits dans notre{" "}
          <a href="/privacy">politique de confidentialité</a>. Le service n&apos;utilise qu&apos;un
          cookie de session strictement nécessaire (aucun traceur publicitaire).
        </P>

        <H2>6. Conditions d&apos;utilisation</H2>
        <P>
          L&apos;utilisation du service est régie par nos{" "}
          <a href="/cgv">conditions générales de vente et d&apos;utilisation</a>.
        </P>

        <H2>7. Contact</H2>
        <P>
          Pour toute question relative au site : <a href={`mailto:${contact}`}>{contact}</a>.
        </P>
      </main>
    </div>
  );
}
