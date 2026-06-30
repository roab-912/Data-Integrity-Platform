import PublicHeader from "@/components/PublicHeader";
import { H2, P, Li, Note, ul } from "@/components/LegalDoc";
import { env } from "@/lib/env";

export const metadata = {
  title: "Conditions générales de vente et d'utilisation — Data Integrity Platform",
  description:
    "Conditions générales de vente et d'utilisation du service Data Integrity Platform : abonnements, paiement, résiliation, responsabilité.",
};

const UPDATED = "29 juin 2026";

export default function CgvPage() {
  const contact = env.contactEmail;

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "3rem 1.5rem", lineHeight: 1.6 }}>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.25rem" }}>
          Conditions générales de vente et d&apos;utilisation
        </h1>
        <p className="muted" style={{ marginTop: 0 }}>Dernière mise à jour : {UPDATED}</p>

        <Note>
          Modèle à compléter et à faire valider par un conseil juridique avant publication. Les
          champs entre crochets doivent être renseignés par l&apos;exploitant.
        </Note>

        <H2>1. Objet</H2>
        <P>
          Les présentes conditions générales (les « CGV/CGU ») régissent l&apos;accès et
          l&apos;utilisation de la plateforme <strong>Data Integrity Platform</strong> (le
          « Service »), éditée par <strong>[Raison sociale]</strong> (l&apos;« Éditeur »). Toute
          souscription emporte acceptation pleine et entière des présentes.
        </P>

        <H2>2. Description du service</H2>
        <P>
          Le Service permet de sceller l&apos;intégrité de données par calcul d&apos;une empreinte
          cryptographique, horodatage (RFC 3161) et ancrage sur blockchain, puis de générer des
          preuves vérifiables de façon indépendante (y compris hors-ligne). Le contenu en clair des
          documents n&apos;est pas transmis ni stocké : seule son empreinte est traitée.
        </P>

        <H2>3. Compte &amp; éligibilité</H2>
        <P>
          Le Service est réservé aux professionnels. Le client est responsable de
          l&apos;exactitude des informations fournies et de la confidentialité de ses identifiants
          et clés d&apos;API.
        </P>

        <H2>4. Offres, prix &amp; facturation</H2>
        <ul style={ul}>
          <Li>Les offres et tarifs en vigueur sont décrits sur la page <a href="/pricing">Tarifs</a>.</Li>
          <Li>Les prix sont indiqués en euros, hors taxes ; la TVA applicable est ajoutée lors du paiement.</Li>
          <Li>Le paiement est traité par notre prestataire <strong>Stripe</strong> ; aucune donnée de carte n&apos;est stockée par l&apos;Éditeur.</Li>
          <Li>L&apos;abonnement est <strong>récurrent</strong> (mensuel ou annuel) et renouvelé automatiquement à chaque échéance jusqu&apos;à résiliation.</Li>
        </ul>

        <H2>5. Période d&apos;essai</H2>
        <P>
          Un essai gratuit de <strong>14 jours</strong> peut être proposé à l&apos;inscription, sans
          engagement. À l&apos;issue de l&apos;essai, l&apos;accès est suspendu en l&apos;absence de
          souscription d&apos;une offre payante.
        </P>

        <H2>6. Durée, renouvellement &amp; résiliation</H2>
        <ul style={ul}>
          <Li>L&apos;abonnement est conclu pour la période choisie et renouvelé par tacite reconduction.</Li>
          <Li>Le client peut résilier à tout moment depuis l&apos;espace <a href="/app/billing">Facturation</a> ; l&apos;accès est maintenu jusqu&apos;au terme de la période en cours.</Li>
          <Li>Aucun remboursement au prorata n&apos;est dû pour une période entamée, sauf disposition légale impérative.</Li>
        </ul>

        <H2>7. Quotas &amp; usage</H2>
        <P>
          Chaque offre définit des quotas (écritures et preuves mensuelles). Au-delà, le Service peut
          refuser de nouvelles opérations jusqu&apos;au cycle suivant ou jusqu&apos;à montée en gamme.
        </P>

        <H2>8. Obligations &amp; disponibilité</H2>
        <P>
          L&apos;Éditeur met en œuvre les moyens raisonnables pour assurer la disponibilité du
          Service, sans obligation de résultat hors engagement de niveau de service (SLA)
          contractuel distinct. Le client s&apos;engage à un usage licite et à ne pas porter atteinte
          à la sécurité ou à l&apos;intégrité du Service.
        </P>

        <H2>9. Responsabilité</H2>
        <P>
          La responsabilité de l&apos;Éditeur est limitée aux dommages directs et plafonnée au montant
          payé par le client au titre des [12] derniers mois. Le client demeure responsable du
          contenu qu&apos;il soumet et de la licéité de son traitement.
        </P>

        <H2>10. Données personnelles</H2>
        <P>
          Le traitement des données personnelles est décrit dans la{" "}
          <a href="/privacy">politique de confidentialité</a>. Pour les données soumises via
          l&apos;API, le client agit en responsable de traitement et l&apos;Éditeur en sous-traitant
          (art. 28 RGPD) ; un accord de traitement (DPA) est disponible sur demande.
        </P>

        <H2>11. Propriété intellectuelle</H2>
        <P>
          L&apos;Éditeur concède un droit d&apos;usage non exclusif et non cessible du Service pendant
          la durée de l&apos;abonnement. Le client conserve l&apos;entière propriété de ses données.
        </P>

        <H2>12. Droit applicable &amp; litiges</H2>
        <P>
          Les présentes sont régies par le droit français. À défaut de résolution amiable, tout
          litige relève des tribunaux compétents du ressort de <strong>[ville]</strong>.
        </P>

        <H2>13. Contact</H2>
        <P>
          Pour toute question : <a href={`mailto:${contact}`}>{contact}</a>.
        </P>
      </main>
    </div>
  );
}
