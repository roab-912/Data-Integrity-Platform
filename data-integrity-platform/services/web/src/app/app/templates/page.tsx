import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEntitlements } from "@/lib/entitlements";
import { listUserTemplates } from "@/lib/templates-db";
import { builtinTemplatesFor, workspaceLabel } from "@/lib/templates";
import TemplatesManager from "@/components/TemplatesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes modèles — Data Integrity Platform" };

export default async function TemplatesPage() {
  const user = await requireUser();
  const { templates: canUseTemplates } = await getEntitlements(user);
  if (!canUseTemplates) redirect("/app/billing?feature=templates");
  const templates = await listUserTemplates(user.id);
  const builtin = builtinTemplatesFor(user.workspace);

  return (
    <div>
      <Link href="/app/entries" style={{ fontSize: "0.85rem" }}>
        ← Écritures
      </Link>
      <h1 style={{ fontSize: "1.8rem" }}>Mes modèles</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        Créez des modèles d&apos;écriture pour ne remplir que les valeurs. Vos modèles sont
        privés et n&apos;apparaissent que pour vous lors de la création d&apos;une écriture.
      </p>
      <TemplatesManager
        initial={templates}
        builtin={builtin}
        workspaceLabel={workspaceLabel(user.workspace)}
      />
    </div>
  );
}
