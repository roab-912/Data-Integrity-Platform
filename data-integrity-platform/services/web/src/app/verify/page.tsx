import Link from "next/link";
import VerifyWidget from "@/components/VerifyWidget";
import PublicHeader from "@/components/PublicHeader";
import { TrustlessPillars, CryptoBasis } from "@/components/marketing";

export const metadata = { title: "Vérifier une preuve — Data Integrity Platform" };

export default function VerifyPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 680, margin: "0 auto", padding: "3.5rem 1.5rem" }}>
        <span className="eyebrow">Vérification</span>
        <h1 style={{ fontSize: "2rem", margin: "0 0 0.5rem" }}>Vérifier une preuve</h1>
        <p style={{ color: "var(--muted)", margin: 0 }}>
          Déposez votre preuve (PDF ou <code>client_proof.json</code>) pour vérifier son
          intégrité cryptographique et son ancrage on-chain. Le JSON est extrait
          automatiquement du PDF. Vous pouvez aussi vérifier hors-ligne avec le{" "}
          <Link href="/download">vérificateur téléchargeable</Link>.
        </p>
        <div style={{ marginTop: "2rem" }}>
          <VerifyWidget />
        </div>
      </main>

      <section style={{ maxWidth: 980, margin: "0 auto", padding: "0 1.5rem 5rem" }}>
        <TrustlessPillars
          title="Cette vérification ne dépend pas de nous"
          intro={
            <>
              Vous n&apos;avez pas besoin d&apos;un compte ni de notre serveur pour contrôler une
              preuve. Tout repose sur des normes cryptographiques publiques que vous — ou un juge,
              un auditeur, un client — pouvez recalculer en toute autonomie.
            </>
          }
        />
        <CryptoBasis
          intro={
            <>
              C&apos;est exactement ce que vérifie cette page : l&apos;empreinte du fichier,
              son ancrage sur une blockchain publique et son horodatage RFC 3161 — recalculés et
              confrontés à la preuve fournie.
            </>
          }
        />
      </section>
    </div>
  );
}
