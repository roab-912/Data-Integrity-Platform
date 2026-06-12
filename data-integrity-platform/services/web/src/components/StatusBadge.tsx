// Colors mirror STATUS_COLORS in charts.tsx so badges and charts agree.
const MAP: Record<string, { label: string; color: string }> = {
  pending: { label: "En attente", color: "var(--warning)" },
  anchored_l2: { label: "Ancré L2", color: "var(--info)" },
  anchored_l1: { label: "Ancré L1", color: "var(--success)" },
  generating: { label: "Génération", color: "var(--info)" },
  ready: { label: "Prêt", color: "var(--success)" },
  failed: { label: "Échec", color: "var(--danger)" },
};

export default function StatusBadge({ status }: { status: string }) {
  const s = MAP[status] ?? { label: status, color: "var(--muted)" };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.4rem",
        fontSize: "0.8rem",
        color: "var(--fg)",
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 999, background: s.color }} />
      {s.label}
    </span>
  );
}
