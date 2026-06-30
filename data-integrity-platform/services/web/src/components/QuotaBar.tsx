interface Props {
  used: number;
  limit: number;
  label?: string;
}

// Limites traitées comme "illimité" (miroir du plafond côté backend).
const UNLIMITED = 1_000_000;

/** Simple monthly-quota progress bar (server component, no interactivity). */
export default function QuotaBar({ used, limit, label = "Documents ce mois-ci" }: Props) {
  const unlimited = limit >= UNLIMITED;
  const pct = !unlimited && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const color = pct >= 100 ? "var(--danger)" : pct >= 80 ? "var(--warning)" : "var(--accent)";

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "0.35rem" }}>
        <span style={{ color: "var(--muted)" }}>{label}</span>
        <span>
          {used.toLocaleString("fr-FR")} / {unlimited ? "illimité" : limit.toLocaleString("fr-FR")}
          {!unlimited && (
            <strong style={{ marginLeft: "0.5rem", color }}>{pct}%</strong>
          )}
        </span>
      </div>
      <div style={{ height: 8, background: "var(--surface-2)", borderRadius: 999, overflow: "hidden" }}>
        <div style={{ width: `${unlimited ? 0 : pct}%`, height: "100%", background: color }} />
      </div>
    </div>
  );
}
