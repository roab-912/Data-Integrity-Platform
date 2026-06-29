import { z } from "zod";

// ── Workspaces ───────────────────────────────────────────────────
export type Workspace =
  | "rh_finance"
  | "it_cyber"
  | "juridique"
  | "qualite"
  | "immobilier";

export const WORKSPACES: { id: Workspace; label: string; description: string }[] = [
  {
    id: "rh_finance",
    label: "RH / Finance",
    description: "Factures, bulletins de paie, devis, notes de frais, contrats…",
  },
  {
    id: "it_cyber",
    label: "IT / Cyber",
    description: "Logs, audit trail, incidents, sauvegardes, scans de vulnérabilité…",
  },
  {
    id: "juridique",
    label: "Juridique / Notarial",
    description: "Contrats signés, procès-verbaux, mises en demeure, dépôts de création…",
  },
  {
    id: "qualite",
    label: "Qualité / Production",
    description: "Certificats de conformité, contrôles, traçabilité de lot, non-conformités…",
  },
  {
    id: "immobilier",
    label: "Immobilier",
    description: "Baux, états des lieux, diagnostics, mandats de vente…",
  },
];

/** Ordered list of valid workspace ids — single source for validation/UI. */
export const WORKSPACE_IDS = WORKSPACES.map((w) => w.id) as [Workspace, ...Workspace[]];

export function isWorkspace(v: unknown): v is Workspace {
  return typeof v === "string" && WORKSPACES.some((w) => w.id === v);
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
    {
      id: "bulletin_paie",
      name: "Bulletin de paie",
      description: "Fiche de paie d'un salarié",
      fields: [
        { name: "periode", label: "Période (mois/année)", type: "text" },
        { name: "employe", label: "Salarié", type: "text" },
        { name: "matricule", label: "Matricule", type: "text" },
        { name: "date_paiement", label: "Date de paiement", type: "text" },
        { name: "salaire_brut", label: "Salaire brut", type: "number" },
        { name: "total_cotisations", label: "Total cotisations", type: "number" },
        { name: "net_a_payer", label: "Net à payer", type: "number" },
        {
          name: "lignes",
          label: "Lignes de paie",
          type: "array",
          fields: [
            { name: "libelle", label: "Libellé", type: "text" },
            { name: "base", label: "Base", type: "number" },
            { name: "taux", label: "Taux", type: "number" },
            { name: "montant", label: "Montant", type: "number" },
          ],
        },
      ],
    },
    {
      id: "devis",
      name: "Devis",
      description: "Devis client avec lignes détaillées",
      fields: [
        { name: "numero", label: "Numéro de devis", type: "text" },
        { name: "client", label: "Client", type: "text" },
        { name: "date_emission", label: "Date d'émission", type: "text" },
        { name: "date_validite", label: "Valable jusqu'au", type: "text" },
        { name: "montant_ht", label: "Montant HT", type: "number" },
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
      id: "bon_commande",
      name: "Bon de commande",
      description: "Commande passée auprès d'un fournisseur",
      fields: [
        { name: "numero", label: "Numéro de commande", type: "text" },
        { name: "fournisseur", label: "Fournisseur", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "montant_ht", label: "Montant HT", type: "number" },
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
      id: "note_frais",
      name: "Note de frais",
      description: "Récapitulatif de dépenses d'un collaborateur",
      fields: [
        { name: "collaborateur", label: "Collaborateur", type: "text" },
        { name: "periode", label: "Période", type: "text" },
        { name: "total", label: "Total", type: "number" },
        {
          name: "depenses",
          label: "Dépenses",
          type: "array",
          fields: [
            { name: "date", label: "Date", type: "text" },
            { name: "categorie", label: "Catégorie", type: "text" },
            { name: "montant", label: "Montant", type: "number" },
            { name: "description", label: "Description", type: "text" },
          ],
        },
      ],
    },
    {
      id: "attestation_employeur",
      name: "Attestation employeur",
      description: "Attestation délivrée à un salarié",
      fields: [
        { name: "employe", label: "Salarié", type: "text" },
        { name: "matricule", label: "Matricule", type: "text" },
        { name: "type_attestation", label: "Type d'attestation", type: "text" },
        { name: "date_emission", label: "Date d'émission", type: "text" },
        { name: "contenu", label: "Contenu", type: "text" },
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
    {
      id: "incident_securite",
      name: "Incident de sécurité",
      description: "Déclaration et suivi d'un incident",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "severite", label: "Sévérité (1-5)", type: "number" },
        { name: "date_detection", label: "Date de détection", type: "text" },
        { name: "systeme", label: "Système concerné", type: "text" },
        { name: "description", label: "Description", type: "text" },
        { name: "statut", label: "Statut", type: "text" },
      ],
    },
    {
      id: "manifeste_sauvegarde",
      name: "Manifeste de sauvegarde",
      description: "Preuve d'intégrité d'une sauvegarde",
      fields: [
        { name: "job", label: "Tâche de sauvegarde", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "empreinte", label: "Empreinte (hash)", type: "text" },
        { name: "taille_octets", label: "Taille (octets)", type: "number" },
        { name: "nombre_fichiers", label: "Nombre de fichiers", type: "number" },
      ],
    },
    {
      id: "scan_vulnerabilite",
      name: "Scan de vulnérabilité",
      description: "Résultat d'un scan de sécurité",
      fields: [
        { name: "cible", label: "Cible", type: "text" },
        { name: "outil", label: "Outil", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "critiques", label: "Critiques", type: "number" },
        { name: "elevees", label: "Élevées", type: "number" },
        { name: "moyennes", label: "Moyennes", type: "number" },
      ],
    },
  ],
  juridique: [
    {
      id: "contrat_signe",
      name: "Contrat signé",
      description: "Contrat conclu entre deux parties",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "type_contrat", label: "Type de contrat", type: "text" },
        { name: "partie_a", label: "Partie A", type: "text" },
        { name: "partie_b", label: "Partie B", type: "text" },
        { name: "date_signature", label: "Date de signature", type: "text" },
        { name: "objet", label: "Objet", type: "text" },
      ],
    },
    {
      id: "proces_verbal",
      name: "Procès-verbal / Constat",
      description: "PV de réunion, d'assemblée ou constat",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "type", label: "Type (assemblée, constat…)", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "lieu", label: "Lieu", type: "text" },
        { name: "redacteur", label: "Rédacteur", type: "text" },
        { name: "contenu", label: "Contenu", type: "text" },
      ],
    },
    {
      id: "mise_en_demeure",
      name: "Mise en demeure",
      description: "Sommation adressée à un destinataire",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "expediteur", label: "Expéditeur", type: "text" },
        { name: "destinataire", label: "Destinataire", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "objet", label: "Objet", type: "text" },
        { name: "delai_jours", label: "Délai (jours)", type: "number" },
        { name: "contenu", label: "Contenu", type: "text" },
      ],
    },
    {
      id: "depot_creation",
      name: "Dépôt de création",
      description: "Preuve d'antériorité d'une œuvre ou création",
      fields: [
        { name: "titre", label: "Titre", type: "text" },
        { name: "auteur", label: "Auteur", type: "text" },
        { name: "type_oeuvre", label: "Type d'œuvre", type: "text" },
        { name: "date_creation", label: "Date de création", type: "text" },
        { name: "description", label: "Description", type: "text" },
      ],
    },
  ],
  qualite: [
    {
      id: "certificat_conformite",
      name: "Certificat de conformité",
      description: "Attestation de conformité à une norme",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "produit", label: "Produit", type: "text" },
        { name: "norme", label: "Norme / référentiel", type: "text" },
        { name: "date_emission", label: "Date d'émission", type: "text" },
        { name: "organisme", label: "Organisme", type: "text" },
        { name: "resultat", label: "Résultat", type: "text" },
      ],
    },
    {
      id: "rapport_controle",
      name: "Rapport de contrôle",
      description: "Contrôle qualité avec points vérifiés",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "produit", label: "Produit", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "controleur", label: "Contrôleur", type: "text" },
        { name: "conforme", label: "Conforme (oui/non)", type: "text" },
        {
          name: "points",
          label: "Points contrôlés",
          type: "array",
          fields: [
            { name: "critere", label: "Critère", type: "text" },
            { name: "valeur", label: "Valeur mesurée", type: "text" },
            { name: "tolerance", label: "Tolérance", type: "text" },
            { name: "conforme", label: "Conforme", type: "text" },
          ],
        },
      ],
    },
    {
      id: "tracabilite_lot",
      name: "Traçabilité de lot",
      description: "Fiche de traçabilité d'un lot de production",
      fields: [
        { name: "numero_lot", label: "Numéro de lot", type: "text" },
        { name: "produit", label: "Produit", type: "text" },
        { name: "date_production", label: "Date de production", type: "text" },
        { name: "quantite", label: "Quantité", type: "number" },
        { name: "site", label: "Site de production", type: "text" },
        { name: "date_expiration", label: "Date d'expiration", type: "text" },
      ],
    },
    {
      id: "non_conformite",
      name: "Fiche de non-conformité",
      description: "Signalement et traitement d'un écart qualité",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "produit", label: "Produit / processus", type: "text" },
        { name: "date_detection", label: "Date de détection", type: "text" },
        { name: "gravite", label: "Gravité", type: "text" },
        { name: "description", label: "Description", type: "text" },
        { name: "action_corrective", label: "Action corrective", type: "text" },
      ],
    },
  ],
  immobilier: [
    {
      id: "bail",
      name: "Bail",
      description: "Contrat de location d'un bien",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "type_bail", label: "Type de bail", type: "text" },
        { name: "bailleur", label: "Bailleur", type: "text" },
        { name: "locataire", label: "Locataire", type: "text" },
        { name: "adresse_bien", label: "Adresse du bien", type: "text" },
        { name: "date_debut", label: "Date de début", type: "text" },
        { name: "loyer_mensuel", label: "Loyer mensuel", type: "number" },
        { name: "depot_garantie", label: "Dépôt de garantie", type: "number" },
      ],
    },
    {
      id: "etat_des_lieux",
      name: "État des lieux",
      description: "État des lieux d'entrée ou de sortie",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "type", label: "Type (entrée/sortie)", type: "text" },
        { name: "adresse_bien", label: "Adresse du bien", type: "text" },
        { name: "date", label: "Date", type: "text" },
        { name: "present", label: "Personnes présentes", type: "text" },
        {
          name: "pieces",
          label: "Pièces",
          type: "array",
          fields: [
            { name: "piece", label: "Pièce", type: "text" },
            { name: "etat", label: "État", type: "text" },
            { name: "observations", label: "Observations", type: "text" },
          ],
        },
      ],
    },
    {
      id: "diagnostic",
      name: "Diagnostic technique",
      description: "Diagnostic immobilier (DPE, amiante…)",
      fields: [
        { name: "type_diagnostic", label: "Type de diagnostic", type: "text" },
        { name: "adresse_bien", label: "Adresse du bien", type: "text" },
        { name: "date_realisation", label: "Date de réalisation", type: "text" },
        { name: "diagnostiqueur", label: "Diagnostiqueur", type: "text" },
        { name: "resultat", label: "Résultat", type: "text" },
        { name: "validite", label: "Validité", type: "text" },
      ],
    },
    {
      id: "mandat_vente",
      name: "Mandat de vente",
      description: "Mandat confié à un agent immobilier",
      fields: [
        { name: "reference", label: "Référence", type: "text" },
        { name: "mandant", label: "Mandant (vendeur)", type: "text" },
        { name: "mandataire", label: "Mandataire (agence)", type: "text" },
        { name: "adresse_bien", label: "Adresse du bien", type: "text" },
        { name: "prix", label: "Prix de vente", type: "number" },
        { name: "date_signature", label: "Date de signature", type: "text" },
        { name: "duree_jours", label: "Durée (jours)", type: "number" },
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
