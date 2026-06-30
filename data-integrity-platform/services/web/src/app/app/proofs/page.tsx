import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getClientApiKey, userApiFetch, type ListJobsResult } from "@/lib/client-api";
import SubscribeNotice from "@/components/SubscribeNotice";
import ProofGenerateForm from "@/components/ProofGenerateForm";
import ProofsTable from "@/components/ProofsTable";
import VerifyWidget from "@/components/VerifyWidget";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preuves — Data Integrity Platform" };

export default async function ProofsPage() {
  const user = await requireUser();
  const key = await getClientApiKey(user.id);

  return (
    <div>
      <h1 style={{ fontSize: "1.9rem", marginBottom: "0.5rem" }}>Preuves</h1>
      {!key ? <SubscribeNotice /> : <ProofsContent userId={user.id} />}

      <h2 className="section-title">Vérifier une preuve</h2>
      <section className="card">
        <p className="muted" style={{ marginTop: 0, fontSize: "0.9rem" }}>
          Déposez votre preuve (PDF ou <code>client_proof.json</code>) pour contrôler son
          intégrité cryptographique et sa présence on-chain. La vérification est gratuite.
        </p>
        <VerifyWidget />
      </section>

      <h2 className="section-title">Vérificateur autonome</h2>
      <section className="card">
        <p className="muted" style={{ marginTop: 0, fontSize: "0.9rem" }}>
          Préférez vérifier <strong>hors-ligne</strong>, sans dépendre de nos serveurs ?
          Téléchargez l&apos;application Windows (interface graphique) : recalcul des empreintes,
          rejeu des preuves de Merkle, vérification de la signature et de l&apos;ancrage on-chain
          (L2 Arbitrum Sepolia + L1 Ethereum Sepolia).
        </p>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            border: "1px solid var(--border)",
            borderRadius: 12,
            padding: "0.7rem 1rem",
            margin: "0.5rem 0",
          }}
        >
          <span>Windows (x64) — application graphique</span>
          <a href="/download/DataIntegrityVerifier.exe" download className="btn btn-primary btn-sm">
            Télécharger
          </a>
        </div>
        <p style={{ marginTop: "1rem", marginBottom: 0, fontSize: "0.85rem" }}>
          <Link href="/download">Voir les instructions et le fonctionnement →</Link>
        </p>
      </section>
    </div>
  );
}

async function ProofsContent({ userId }: { userId: string }) {
  const result = await userApiFetch<ListJobsResult>(userId, "/api/v1/proofs/jobs?limit=100");
  const inflight = result.jobs.some((j) => j.status === "pending" || j.status === "generating");

  return (
    <>
      <AutoRefresh enabled={inflight} />
      <section className="card" style={{ margin: "1.25rem 0" }}>
        <h2 style={{ fontSize: "1rem", marginTop: 0 }}>Générer une preuve</h2>
        <p className="muted" style={{ fontSize: "0.85rem", marginTop: 0 }}>
          Sélectionnez une période et/ou des mots-clés pour choisir les documents à inclure.
        </p>
        <ProofGenerateForm />
      </section>

      <h2 style={{ fontSize: "1.1rem" }}>Mes preuves</h2>
      <ProofsTable jobs={result.jobs} />

      <p className="muted" style={{ fontSize: "0.8rem", marginTop: "1rem" }}>
        La génération est asynchrone — le statut se met à jour automatiquement.
      </p>
    </>
  );
}
