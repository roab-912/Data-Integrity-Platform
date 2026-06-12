import Link from "next/link";
import PublicHeader from "@/components/PublicHeader";

export const dynamic = "force-dynamic";
export const metadata = { title: "Vérification de l'e-mail — Data Integrity Platform" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const sp = await searchParams;
  const ok = sp.status === "ok";

  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 560, margin: "0 auto", padding: "4rem 1.5rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.8rem", color: ok ? "var(--success)" : "var(--danger)" }}>
          {ok ? "✅ Adresse e-mail vérifiée" : "❌ Lien invalide ou expiré"}
        </h1>
        <p className="muted">
          {ok
            ? "Votre adresse e-mail a bien été confirmée."
            : "Ce lien de vérification est invalide ou a expiré. Vous pouvez en demander un nouveau depuis vos paramètres."}
        </p>
        <div style={{ marginTop: "1.5rem" }}>
          <Link href="/app/settings" className="btn btn-primary btn-sm">Retour aux paramètres</Link>
        </div>
      </main>
    </div>
  );
}
