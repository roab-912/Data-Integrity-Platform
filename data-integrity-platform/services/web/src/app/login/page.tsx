import AuthForm from "@/components/AuthForm";
import PublicHeader from "@/components/PublicHeader";

export const metadata = { title: "Connexion — Data Integrity Platform" };

export default function LoginPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 400, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <h1 style={{ fontSize: "1.8rem" }}>Connexion</h1>
        <AuthForm
          endpoint="/api/auth/login"
          submitLabel="Se connecter"
          footer={
            <>
              Pas encore de compte ? <a href="/signup">Créer un compte</a>
            </>
          }
        />
      </main>
    </div>
  );
}
