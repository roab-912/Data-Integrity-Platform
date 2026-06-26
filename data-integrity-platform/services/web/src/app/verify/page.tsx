import Link from "next/link";
import VerifyWidget from "@/components/VerifyWidget";
import PublicHeader from "@/components/PublicHeader";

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
    </div>
  );
}
