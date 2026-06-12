import Link from "next/link";
import AuthForm from "@/components/AuthForm";
import PublicHeader from "@/components/PublicHeader";

export const metadata = { title: "Inscription — Data Integrity Platform" };

export default function SignupPage() {
  return (
    <div>
      <PublicHeader />
      <main style={{ maxWidth: 400, margin: "0 auto", padding: "4rem 1.5rem" }}>
        <h1 style={{ fontSize: "1.8rem" }}>Créer un compte</h1>
        <AuthForm
          endpoint="/api/auth/signup"
          submitLabel="Créer mon compte"
          footer={
            <>
              Déjà un compte ? <a href="/login">Se connecter</a>
            </>
          }
        />
        <p className="muted" style={{ fontSize: "0.8rem", marginTop: "1rem", textAlign: "center" }}>
          En créant un compte, vous reconnaissez avoir pris connaissance de notre{" "}
          <Link href="/privacy">politique de confidentialité</Link>.
        </p>
      </main>
    </div>
  );
}
