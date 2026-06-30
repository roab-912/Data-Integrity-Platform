import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getEntitlements } from "@/lib/entitlements";
import { listUserTemplates } from "@/lib/templates-db";
import { BUILTIN_TEMPLATES, WORKSPACES, builtinTemplatesFor, workspaceLabel } from "@/lib/templates";
import TemplatesManager from "@/components/TemplatesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes modèles — Data Integrity Platform" };

export default async function TemplatesPage() {
  const user = await requireUser();
  const { templates: canUseTemplates, customTemplates: canCreateTemplates } =
    await getEntitlements(user);
  if (!canUseTemplates) redirect("/app/billing?feature=templates");
  const templates = await listUserTemplates(user.id);
  const isAdmin = user.role === "admin";

  // Admins aren't tied to a single workspace: browse every workspace's built-in
  // templates via a tabbed navigation. Regular users see only their workspace.
  const builtinGroups = isAdmin
    ? WORKSPACES.map((w) => ({ id: w.id, label: w.label, templates: BUILTIN_TEMPLATES[w.id] }))
    : undefined;
  const builtin = isAdmin ? [] : builtinTemplatesFor(user.workspace);

  return (
    <div>
      <Link href="/app/entries" style={{ fontSize: "0.85rem" }}>
        ← Écritures
      </Link>
      <h1 style={{ fontSize: "1.8rem" }}>Mes modèles</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {canCreateTemplates
          ? "Créez des modèles d'écriture pour ne remplir que les valeurs. Vos modèles sont privés et n'apparaissent que pour vous lors de la création d'une écriture."
          : "Accédez aux modèles prédéfinis pour ne remplir que les valeurs. La création de vos propres modèles est réservée à l'offre Pro."}
      </p>
      <TemplatesManager
        initial={templates}
        builtin={builtin}
        builtinGroups={builtinGroups}
        workspaceLabel={workspaceLabel(user.workspace)}
        canCreate={canCreateTemplates}
      />
    </div>
  );
}
