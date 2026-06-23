import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import PublicHeader from "@/components/PublicHeader";
import { getSessionUser } from "@/lib/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Connexion — Data Integrity Platform" };

export default async function LoginPage() {
  // Already signed in → straight to the dashboard (covers footer/header links).
  if (await getSessionUser()) redirect("/app");

  return (
    <div>
      <PublicHeader />
      <main className="auth-shell">
        <div className="auth-card">
          <div style={{ textAlign: "center", marginBottom: "1.75rem" }}>
            <h1 style={{ fontSize: "1.8rem", margin: "0 0 0.35rem" }}>Bon retour</h1>
            <p className="muted" style={{ margin: 0 }}>Connectez-vous pour accéder à votre tableau de bord.</p>
          </div>
          <div className="card">
            <AuthForm
              endpoint="/api/auth/login"
              submitLabel="Se connecter"
              footer={
                <>
                  Pas encore de compte ? <a href="/signup">Créer un compte</a>
                </>
              }
            />
          </div>
        </div>
      </main>
    </div>
  );
}
