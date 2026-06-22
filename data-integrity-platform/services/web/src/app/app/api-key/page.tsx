import { requireUser } from "@/lib/auth";
import { getClientApiKey } from "@/lib/client-api";
import ApiKeyManager from "@/components/ApiKeyManager";
import ApiExplorer from "@/components/ApiExplorer";
import SubscribeNotice from "@/components/SubscribeNotice";

export const dynamic = "force-dynamic";
export const metadata = { title: "API — Data Integrity Platform" };

const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";

export default async function ApiPage() {
  const user = await requireUser();
  const key = await getClientApiKey(user.id);

  return (
    <div style={{ display: "grid", gap: "2rem" }}>
      {/* ── Partie 1 : clé API actuelle ─────────────────────────── */}
      <section>
        <h1 style={{ fontSize: "1.8rem", margin: 0 }}>API</h1>
        <p style={{ color: "var(--muted)", margin: "0.4rem 0 1rem" }}>
          Intégrez la plateforme à votre solution ou testez-la depuis Postman.
          Authentifiez chaque appel avec l&apos;en-tête <code>x-api-key</code>.
        </p>

        <div className="card" style={{ display: "grid", gap: "0.75rem" }}>
          <div style={{ display: "flex", gap: "2rem", flexWrap: "wrap" }}>
            <div>
              <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)" }}>
                Identifiant client
              </div>
              <code style={{ fontSize: "0.9rem" }}>{user.client_id}</code>
            </div>
            <div>
              <div style={{ fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--muted)" }}>
                URL de base de l&apos;API
              </div>
              <code style={{ fontSize: "0.9rem" }}>{PUBLIC_API_URL}</code>
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: "1rem", margin: "0.5rem 0 0.6rem" }}>Votre clé API</h2>
            {key ? <ApiKeyManager /> : <SubscribeNotice />}
          </div>
        </div>
      </section>

      {/* ── Partie 2 : explorateur / testeur d'API ──────────────── */}
      <section>
        <h2 style={{ fontSize: "1.3rem", margin: "0 0 0.3rem" }}>Explorateur d&apos;API</h2>
        <p style={{ color: "var(--muted)", margin: "0 0 1rem", fontSize: "0.9rem" }}>
          Choisissez un endpoint pour voir les champs à remplir (en-têtes, corps,
          paramètres), tester en direct, et copier un exemple cURL / Postman.
        </p>
        {key ? (
          <ApiExplorer clientId={user.client_id ?? ""} apiBaseUrl={PUBLIC_API_URL} />
        ) : (
          <SubscribeNotice />
        )}
      </section>
    </div>
  );
}
