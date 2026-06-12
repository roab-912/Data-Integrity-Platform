import { requireUser } from "@/lib/auth";
import { getClientApiKey } from "@/lib/client-api";
import ApiKeyManager from "@/components/ApiKeyManager";
import SubscribeNotice from "@/components/SubscribeNotice";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clé API — Data Integrity Platform" };

export default async function ApiKeyPage() {
  const user = await requireUser();
  const key = await getClientApiKey(user.id);

  return (
    <div>
      <h1 style={{ fontSize: "1.8rem" }}>Clé API</h1>
      <p style={{ color: "var(--muted)" }}>
        Identifiant client : <code>{user.client_id}</code>
      </p>
      {key ? <ApiKeyManager /> : <SubscribeNotice />}
    </div>
  );
}
