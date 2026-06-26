import type { TemplateDef, FieldType } from "@/lib/templates";

const TYPE_META: Record<FieldType, { label: string; color: string }> = {
  text: { label: "Texte", color: "var(--info)" },
  number: { label: "Nombre", color: "var(--accent-strong)" },
  array: { label: "Tableau", color: "var(--warning)" },
};

function TypeBadge({ type }: { type: FieldType }) {
  const m = TYPE_META[type];
  return (
    <span className="badge">
      <span className="dot" style={{ background: m.color }} />
      {m.label}
    </span>
  );
}

/** Clean, read-only visualization of a template's field structure. */
export default function TemplatePreview({ template }: { template: TemplateDef }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      {template.fields.map((f) => (
        <div key={f.name}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <span style={{ fontWeight: 600 }}>{f.label ?? f.name}</span>
            {f.label && f.label !== f.name && <code style={keyStyle}>{f.name}</code>}
            <TypeBadge type={f.type} />
          </div>

          {f.type === "array" && f.fields && f.fields.length > 0 && (
            <div style={subWrap}>
              {f.fields.map((sf) => (
                <div key={sf.name} style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.85rem" }}>{sf.label ?? sf.name}</span>
                  {sf.label && sf.label !== sf.name && <code style={keyStyle}>{sf.name}</code>}
                  <TypeBadge type={sf.type} />
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const keyStyle: React.CSSProperties = {
  fontFamily: "ui-monospace, monospace",
  fontSize: "0.75rem",
  color: "var(--muted)",
};

const subWrap: React.CSSProperties = {
  marginTop: "0.4rem",
  marginLeft: "0.5rem",
  paddingLeft: "0.75rem",
  borderLeft: "2px solid var(--border)",
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
};
