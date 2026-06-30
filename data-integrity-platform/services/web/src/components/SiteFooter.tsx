import Link from "next/link";
import { getSessionUser } from "@/lib/session";

/** Global footer — keeps mandatory legal links (privacy) reachable everywhere. */
export default async function SiteFooter() {
  const year = new Date().getFullYear();
  const user = await getSessionUser();
  return (
    <footer className="site-footer">
      <div className="site-footer-inner">
        <div className="footer-col">
          <Link href="/" className="brand" style={{ marginBottom: "0.75rem" }}>
            <span className="brand-dot" />
            Data Integrity
          </Link>
          <p className="muted" style={{ margin: 0, fontSize: "0.88rem", maxWidth: 320 }}>
            Ancrage blockchain de l&apos;intégrité de vos données — des preuves
            cryptographiques que chacun peut vérifier de façon indépendante.
          </p>
        </div>

        <div className="footer-col">
          <h4>Produit</h4>
          <Link href="/pricing">Tarifs</Link>
          <Link href="/verify">Vérifier une preuve</Link>
          <Link href="/download">Vérificateur hors-ligne</Link>
        </div>

        <div className="footer-col">
          <h4>Solutions</h4>
          <Link href="/solutions/rh-finance">RH / Finance</Link>
          <Link href="/solutions/juridique">Juridique / Notarial</Link>
          <Link href="/solutions/qualite">Qualité / Production</Link>
          <Link href="/solutions/immobilier">Immobilier</Link>
          <Link href="/solutions/it-cyber">IT / Cyber</Link>
        </div>

        <div className="footer-col">
          <h4>Compte</h4>
          {user ? (
            <>
              <Link href="/app">Tableau de bord</Link>
              <Link href="/app/settings">Paramètres</Link>
            </>
          ) : (
            <>
              <Link href="/login">Connexion</Link>
              <Link href="/signup">Créer un compte</Link>
            </>
          )}
        </div>

        <div className="footer-col">
          <h4>Légal</h4>
          <Link href="/mentions-legales">Mentions légales</Link>
          <Link href="/cgv">CGV / CGU</Link>
          <Link href="/privacy">Confidentialité</Link>
        </div>
      </div>

      <div className="footer-bottom">
        <div className="footer-bottom-inner">
          <span className="muted">© {year} Data Integrity Platform</span>
          <span className="muted">Vérificateur open-source · Horodatage RFC 3161</span>
        </div>
      </div>
    </footer>
  );
}
