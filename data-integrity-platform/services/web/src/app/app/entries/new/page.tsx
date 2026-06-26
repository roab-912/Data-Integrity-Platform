import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getClientApiKey } from "@/lib/client-api";
import EntryForm from "@/components/EntryForm";
import SubscribeNotice from "@/components/SubscribeNotice";
import { builtinTemplatesFor } from "@/lib/templates";
import { listUserTemplates } from "@/lib/templates-db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Nouvelle écriture — Data Integrity Platform" };

export default async function NewEntryPage() {
  const user = await requireUser();
  const key = await getClientApiKey(user.id);

  // Admins are not tied to a single workspace: they get every built-in model.
  const builtin =
    user.role === "admin"
      ? builtinTemplatesFor(null)
      : builtinTemplatesFor(user.workspace);
  const custom = key ? await listUserTemplates(user.id) : [];

  return (
    <div>
      <Link href="/app/entries" style={{ fontSize: "0.85rem" }}>
        ← Écritures
      </Link>
      <h1 style={{ fontSize: "1.8rem" }}>Nouvelle écriture</h1>
      {key ? <EntryForm builtin={builtin} custom={custom} /> : <SubscribeNotice />}
    </div>
  );
}
