import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";

export const metadata = { title: "Vérificateur — Data Integrity Platform" };

const BINARIES = [
  { os: "Windows (x64)", file: "verifier-windows-amd64.exe" },
  { os: "Linux (x64)", file: "verifier-linux-amd64" },
  { os: "macOS (Intel)", file: "verifier-darwin-amd64" },
  { os: "macOS (Apple Silicon)", file: "verifier-darwin-arm64" },
];

export default function DownloadPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "3rem 1.5rem" }}>
        <h1 style={{ fontSize: "2rem" }}>Vérificateur hors-ligne</h1>
        <p style={{ color: "var(--muted)" }}>
          Un outil en ligne de commande, autonome et sans dépendance, qui vérifie
          l&apos;intégrité cryptographique d&apos;un fichier de preuve <strong>hors-ligne</strong> —
          sans nous faire confiance ni dépendre de nos serveurs. Il recalcule chaque
          empreinte et rejoue les preuves de Merkle jusqu&apos;aux racines ancrées.
        </p>

        <h2 className="section-title">Téléchargements</h2>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "0.55rem" }}>
          {BINARIES.map((b) => (
            <li
              key={b.file}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                border: "1px solid var(--border)",
                borderRadius: 12,
                padding: "0.7rem 1rem",
              }}
            >
              <span>{b.os}</span>
              <a href={`/download/${b.file}`} download className="btn btn-primary btn-sm">
                Télécharger
              </a>
            </li>
          ))}
        </ul>

        <h2 className="section-title">Utilisation</h2>
        <pre style={pre}>
{`# Vérification hors-ligne (intégrité cryptographique)
./verifier-linux-amd64 verify proof.json

# Avec vérification on-chain en plus
./verifier-linux-amd64 verify proof.json --online --api-url https://votre-instance`}
        </pre>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
          Le code de sortie est <code>0</code> si la preuve est valide, <code>1</code> sinon.
        </p>

        <h2 className="section-title">Vérification en ligne</h2>
        <p style={{ color: "var(--muted)" }}>
          Vous préférez ne rien installer ? Utilisez la{" "}
          <Link href="/verify">page de vérification en ligne</Link>.
        </p>

        <h2 className="section-title">Comment ça marche</h2>
        <ol style={{ color: "var(--muted)", fontSize: "0.9rem", lineHeight: 1.8 }}>
          <li>Recalcule l&apos;empreinte de chaque écriture à partir de ses données brutes.</li>
          <li>Rejoue la preuve de Merkle jusqu&apos;à la racine ancrée sur L2.</li>
          <li>Rejoue la preuve d&apos;agrégation L2 → racine L1.</li>
          <li>(option) Confirme que les racines existent on-chain.</li>
        </ol>
      </main>
    </div>
  );
}

const pre: React.CSSProperties = {
  background: "var(--surface-2)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  padding: "1rem",
  overflow: "auto",
  fontSize: "0.85rem",
};
