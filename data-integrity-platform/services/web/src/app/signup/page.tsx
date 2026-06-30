import Link from "next/link";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import PublicHeader from "@/components/PublicHeader";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inscription — Data Integrity Platform" };

export default async function SignupPage() {
  // Already signed in → straight to the dashboard.
  if (await getSessionUser()) redirect("/app");

  return (
    <div>
      <PublicHeader />
      <main className="auth-shell">
        <div className="auth-card">
          <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
            <h1 style={{ fontSize: "1.8rem", margin: "0 0 0.35rem" }}>Créer un compte</h1>
            <p className="muted" style={{ margin: 0 }}>Commencez gratuitement — aucune carte bancaire requise.</p>
          </div>
          <div className="card">
            <AuthForm
              endpoint="/api/auth/signup"
              submitLabel="Créer mon compte"
              collectWorkspace
              trialNotice
              footer={
                <>
                  Déjà un compte ? <a href="/login">Se connecter</a>
                </>
              }
            />
          </div>
          <p className="muted" style={{ fontSize: "0.8rem", marginTop: "1rem", textAlign: "center" }}>
            En créant un compte, vous acceptez nos{" "}
            <Link href="/cgv">CGV / CGU</Link> et reconnaissez avoir pris connaissance de notre{" "}
            <Link href="/privacy">politique de confidentialité</Link>.
          </p>
        </div>
      </main>
    </div>
  );
}
