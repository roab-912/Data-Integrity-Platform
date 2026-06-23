import AuthForm from "@/components/AuthForm";
import PublicHeader from "@/components/PublicHeader";

export const metadata = { title: "Connexion — Data Integrity Platform" };

export default function LoginPage() {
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
