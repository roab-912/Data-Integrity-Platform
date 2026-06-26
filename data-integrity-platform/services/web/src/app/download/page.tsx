import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";

export const metadata = { title: "Vérificateur — Data Integrity Platform" };

export default function DownloadPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "3.5rem 1.5rem" }}>
        <span className="eyebrow">Vérificateur hors-ligne</span>
        <h1 style={{ fontSize: "2rem", margin: "0 0 0.5rem" }}>Vérificateur de preuve</h1>
        <p style={{ color: "var(--muted)", marginTop: 0 }}>
          Une application autonome et sans dépendance qui vérifie l&apos;intégrité
          d&apos;un fichier de preuve <strong>hors-ligne</strong> — sans nous faire
          confiance ni dépendre de nos serveurs. Elle recalcule chaque empreinte,
          rejoue les preuves de Merkle jusqu&apos;aux racines ancrées, vérifie la
          signature, et peut confirmer l&apos;ancrage <strong>directement sur la
          blockchain</strong> via vos propres URL RPC.
        </p>

        <h2 className="section-title">Application Windows</h2>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "1rem 1.2rem",
          }}
        >
          <div>
            <strong>DataIntegrityVerifier.exe</strong>
            <div style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: 4 }}>
              Windows 10/11 (x64) · interface graphique · aucune installation · ~13 Mo
            </div>
          </div>
          <a href="/download/DataIntegrityVerifier.exe" download className="btn btn-primary">
            Télécharger
          </a>
        </div>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", marginTop: "0.6rem" }}>
          Double-cliquez sur l&apos;exécutable, choisissez votre preuve (le{" "}
          <strong>PDF</strong> téléchargé ou un fichier <code>client_proof.json</code>),
          puis lancez la vérification. Les URL RPC (Ethereum Sepolia pour la L1,
          Arbitrum Sepolia pour la L2) sont pré-remplies.
        </p>

        <h2 className="section-title">Vérification en ligne</h2>
        <p style={{ color: "var(--muted)" }}>
          Sur un autre système ou vous préférez ne rien installer ? Utilisez la{" "}
          <Link href="/verify">page de vérification en ligne</Link>.
        </p>

        <h2 className="section-title">Comment ça marche</h2>
        <ol style={{ color: "var(--muted)", fontSize: "0.9rem", lineHeight: 1.8 }}>
          <li>Recalcule l&apos;empreinte de chaque écriture à partir de ses données brutes.</li>
          <li>Rejoue la preuve de Merkle jusqu&apos;à la racine ancrée sur L2 (Arbitrum Sepolia).</li>
          <li>Rejoue la preuve d&apos;agrégation L2 → racine L1 (Ethereum Sepolia).</li>
          <li>Vérifie la signature cryptographique de la preuve.</li>
          <li>(option) Confirme que les racines existent on-chain, chaque ancre étant
            interrogée sur le RPC de sa chaîne.</li>
        </ol>
      </main>
    </div>
  );
}
