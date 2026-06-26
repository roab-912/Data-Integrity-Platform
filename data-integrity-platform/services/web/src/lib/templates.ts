import { z } from "zod";

// ── Workspaces ───────────────────────────────────────────────────
export type Workspace = "rh_finance" | "it_cyber";

export const WORKSPACES: { id: Workspace; label: string; description: string }[] = [
  {
    id: "rh_finance",
    label: "RH / Finance",
    description: "Factures, contrats, documents RH, justificatifs…",
  },
  {
    id: "it_cyber",
    label: "IT / Cyber",
    description: "Ingestion de logs, audit trail, API SIEM…",
  },
];

export function isWorkspace(v: unknown): v is Workspace {
  return v === "rh_finance" || v === "it_cyber";
}

export function workspaceLabel(w: Workspace | null): string {
  return WORKSPACES.find((x) => x.id === w)?.label ?? "—";
}

// ── Template field model ─────────────────────────────────────────
// A field is text, number, or an "array": a repeatable group of rows, each row
// holding sub-fields (one nesting level only — sub-fields are text or number).
export type FieldType = "text" | "number" | "array";

export interface SubFieldDef {
  name: string;
  label?: string;
  type: "text" | "number";
}

export interface FieldDef {
  name: string;
  label?: string;
  type: FieldType;
  fields?: SubFieldDef[]; // present only when type === "array"
}

export interface TemplateDef {
  id: string;
  name: string;
  description?: string;
  fields: FieldDef[];
}

// ── Built-in templates (hardcoded per workspace) ─────────────────
export const BUILTIN_TEMPLATES: Record<Workspace, TemplateDef[]> = {
  rh_finance: [
    {
      id: "facture",
      name: "Facture",
      description: "Facture client avec lignes détaillées",
      fields: [
        { name: "numero", label: "Numéro de facture", type: "text" },
        { name: "date_emission", label: "Date d'émission", type: "text" },
        { name: "client", label: "Client", type: "text" },
        { name: "montant_ht", label: "Montant HT", type: "number" },
        { name: "tva", label: "TVA (%)", type: "number" },
        { name: "montant_ttc", label: "Montant TTC", type: "number" },
        {
          name: "lignes",
          label: "Lignes",
          type: "array",
          fields: [
            { name: "description", label: "Description", type: "text" },
            { name: "quantite", label: "Quantité", type: "number" },
            { name: "prix_unitaire", label: "Prix unitaire", type: "number" },
          ],
        },
      ],
    },
    {
      id: "contrat",
      name: "Contrat",
      description: "Contrat entre deux parties",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "type_contrat", label: "Type de contrat", type: "text" },
        { name: "partie_a", label: "Partie A", type: "text" },
        { name: "partie_b", label: "Partie B", type: "text" },
        { name: "date_debut", label: "Date de début", type: "text" },
        { name: "date_fin", label: "Date de fin", type: "text" },
        { name: "montant", label: "Montant", type: "number" },
      ],
    },
    {
      id: "document_rh",
      name: "Document RH",
      description: "Document lié à un employé",
      fields: [
        { name: "type_document", label: "Type de document", type: "text" },
        { name: "employe", label: "Employé", type: "text" },
        { name: "matricule", label: "Matricule", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
    },
    {
      id: "justificatif",
      name: "Justificatif",
      description: "Justificatif de dépense",
      fields: [
        { name: "type", label: "Type", type: "text" },
        { name: "montant", label: "Montant", type: "number" },
        { name: "devise", label: "Devise", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
    },
  ],
  it_cyber: [
    {
      id: "ingestion_logs",
      name: "Ingestion de logs",
      description: "Entrée de log applicatif ou système",
      fields: [
        { name: "source", label: "Source", type: "text" },
        { name: "timestamp", label: "Horodatage", type: "text" },
        { name: "level", label: "Niveau", type: "text" },
        { name: "host", label: "Hôte", type: "text" },
        { name: "message", label: "Message", type: "text" },
      ],
    },
    {
      id: "audit_trail",
      name: "Audit trail",
      description: "Action tracée pour audit",
      fields: [
        { name: "actor", label: "Acteur", type: "text" },
        { name: "action", label: "Action", type: "text" },
        { name: "resource", label: "Ressource", type: "text" },
        { name: "timestamp", label: "Horodatage", type: "text" },
        { name: "result", label: "Résultat", type: "text" },
      ],
    },
    {
      id: "api_siem",
      name: "API SIEM",
      description: "Événement remonté via une API SIEM",
      fields: [
        { name: "siem", label: "SIEM", type: "text" },
        { name: "endpoint", label: "Endpoint", type: "text" },
        { name: "event_type", label: "Type d'événement", type: "text" },
        { name: "severity", label: "Sévérité", type: "number" },
        { name: "timestamp", label: "Horodatage", type: "text" },
      ],
    },
  ],
};

/** Built-in templates for a workspace (all of them when workspace is unset). */
export function builtinTemplatesFor(workspace: Workspace | null): TemplateDef[] {
  if (!workspace) {
    return [...BUILTIN_TEMPLATES.rh_finance, ...BUILTIN_TEMPLATES.it_cyber];
  }
  return BUILTIN_TEMPLATES[workspace];
}

// ── Validation of a (user-created) custom template ───────────────
const FIELD_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
const NAME_MSG =
  "Nom de champ invalide (lettres, chiffres et _, commence par une lettre, max 40)";

const subFieldSchema = z.object({
  name: z.string().trim().regex(FIELD_NAME_RE, NAME_MSG),
  label: z.string().trim().max(60).optional(),
  type: z.enum(["text", "number"]),
});

const fieldSchema = z
  .object({
    name: z.string().trim().regex(FIELD_NAME_RE, NAME_MSG),
    label: z.string().trim().max(60).optional(),
    type: z.enum(["text", "number", "array"]),
    fields: z.array(subFieldSchema).max(20).optional(),
  })
  .refine(
    (f) => f.type !== "array" || (f.fields !== undefined && f.fields.length > 0),
    "Un champ de type tableau doit contenir au moins un sous-champ",
  )
  .refine((f) => {
    if (!f.fields) return true;
    const names = f.fields.map((s) => s.name);
    return new Set(names).size === names.length;
  }, "Les sous-champs doivent avoir des noms uniques");

export const templateSchema = z
  .object({
    name: z.string().trim().min(1, "Nom du modèle requis").max(80),
    fields: z.array(fieldSchema).min(1, "Ajoutez au moins un champ").max(40),
  })
  .refine((t) => {
    const names = t.fields.map((f) => f.name);
    return new Set(names).size === names.length;
  }, "Les champs doivent avoir des noms uniques");

export type TemplateInput = z.infer<typeof templateSchema>;
