/**
 * Lightweight, dependency-free SVG charts. Pure presentational components,
 * safe to render in Server Components. Styled around the blue-green accent.
 */

export interface Segment {
  label: string;
  value: number;
  color: string;
}

/** Donut chart with an optional centered value. */
export function Donut({
  data,
  size = 150,
  thickness = 16,
  centerValue,
  centerLabel,
}: {
  data: Segment[];
  size?: number;
  thickness?: number;
  centerValue?: string | number;
  centerLabel?: string;
}) {
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const total = data.reduce((s, d) => s + d.value, 0);

  let offset = 0;
  const arcs =
    total > 0
      ? data
          .filter((d) => d.value > 0)
          .map((d) => {
            const len = (d.value / total) * c;
            const seg = (
              <circle
                key={d.label}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={d.color}
                strokeWidth={thickness}
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-offset}
                strokeLinecap="butt"
              />
            );
            offset += len;
            return seg;
          })
      : null;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", flexWrap: "wrap" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flex: "none" }}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="var(--border)"
            strokeWidth={thickness}
          />
          {arcs}
        </g>
        {centerValue !== undefined && (
          <>
            <text
              x="50%"
              y="48%"
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={size * 0.2}
              fontWeight={700}
              fill="var(--fg)"
            >
              {centerValue}
            </text>
            {centerLabel && (
              <text
                x="50%"
                y="63%"
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={size * 0.085}
                fill="var(--muted)"
              >
                {centerLabel}
              </text>
            )}
          </>
        )}
      </svg>
      <Legend data={data} total={total} />
    </div>
  );
}

function Legend({ data, total }: { data: Segment[]; total: number }) {
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "0.5rem" }}>
      {data.map((d) => {
        const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
        return (
          <li key={d.label} style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontSize: "0.88rem" }}>
            <span className="dot" style={{ background: d.color }} />
            <span style={{ color: "var(--muted)" }}>{d.label}</span>
            <span className="tnum" style={{ marginLeft: "auto", fontWeight: 600 }}>
              {d.value}
            </span>
            <span className="tnum" style={{ color: "var(--muted)", fontSize: "0.78rem", width: 38, textAlign: "right" }}>
              {pct}%
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export interface BarItem {
  label: string;
  value: number;
  color?: string;
  hint?: string;
}

/** Horizontal bar chart — good for distributions (plans, usage…). */
export function HBars({
  data,
  formatValue = (v) => String(v),
}: {
  data: BarItem[];
  formatValue?: (v: number) => string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <div style={{ display: "grid", gap: "0.9rem" }}>
      {data.map((d) => (
        <div key={d.label}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "0.3rem" }}>
            <span style={{ color: "var(--muted)" }}>{d.label}</span>
            <span className="tnum" style={{ fontWeight: 600 }}>
              {formatValue(d.value)}
              {d.hint && <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {d.hint}</span>}
            </span>
          </div>
          <div style={{ height: 8, borderRadius: 999, background: "var(--surface-2)", overflow: "hidden" }}>
            <div
              style={{
                width: `${Math.max((d.value / max) * 100, d.value > 0 ? 3 : 0)}%`,
                height: "100%",
                borderRadius: 999,
                background: d.color ?? "var(--accent-gradient)",
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

export interface StackRow {
  label: string;
  segments: Segment[];
  hint?: string;
}

/**
 * Horizontal bars split into colored segments (e.g. trial vs paying). Each bar's
 * length is the row total relative to the largest row; segments fill it left to
 * right. An optional legend explains the colors.
 */
export function StackedBars({ data, legend }: { data: StackRow[]; legend?: Segment[] }) {
  const totals = data.map((d) => d.segments.reduce((s, x) => s + x.value, 0));
  const max = Math.max(...totals, 1);
  return (
    <div style={{ display: "grid", gap: "0.9rem" }}>
      {legend && legend.length > 0 && (
        <div style={{ display: "flex", gap: "1.1rem", flexWrap: "wrap", marginBottom: "0.1rem" }}>
          {legend.map((l) => (
            <span key={l.label} style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem", color: "var(--muted)" }}>
              <span className="dot" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}
      {data.map((d, i) => {
        const total = totals[i];
        return (
          <div key={d.label}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginBottom: "0.3rem" }}>
              <span style={{ color: "var(--muted)" }}>{d.label}</span>
              <span className="tnum" style={{ fontWeight: 600 }}>
                {total}
                {d.hint && <span style={{ color: "var(--muted)", fontWeight: 400 }}> · {d.hint}</span>}
              </span>
            </div>
            <div style={{ display: "flex", gap: 2, height: 8, borderRadius: 999, background: "var(--surface-2)", overflow: "hidden" }}>
              {d.segments
                .filter((s) => s.value > 0)
                .map((s) => (
                  <div
                    key={s.label}
                    title={`${s.label} · ${s.value}`}
                    style={{ width: `${(s.value / max) * 100}%`, height: "100%", background: s.color }}
                  />
                ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface ColumnPoint {
  /** Tooltip/label for the column (e.g. a date). */
  label: string;
  value: number;
}

/**
 * Compact vertical column chart (activity over time). Dependency-free SVG-less
 * flex bars; renders fine in Server Components. Shows the first/last labels and
 * a peak marker underneath.
 */
export function Columns({
  data,
  height = 120,
  caption,
}: {
  data: ColumnPoint[];
  height?: number;
  caption?: string;
}) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((s, d) => s + d.value, 0);
  const peak = data.reduce((m, d) => (d.value > m.value ? d : m), data[0] ?? { label: "", value: 0 });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height }}>
        {data.map((d, i) => (
          <div
            key={i}
            title={`${d.label} · ${d.value}`}
            style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%" }}
          >
            <div
              style={{
                height: `${(d.value / max) * 100}%`,
                minHeight: d.value > 0 ? 3 : 0,
                background: d.value === peak.value && d.value > 0 ? "var(--accent-strong)" : "var(--accent-gradient)",
                borderRadius: "4px 4px 0 0",
              }}
            />
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.5rem", fontSize: "0.75rem", color: "var(--muted)" }}>
        <span>{data[0]?.label}</span>
        <span className="tnum" style={{ color: "var(--fg)", fontWeight: 600 }}>
          {total.toLocaleString("fr-FR")} {caption ?? ""}
        </span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

/** Compact KPI tile. */
export function StatCard({
  label,
  value,
  sub,
  accent = false,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <section
      className="card card-tight card-hover"
      style={accent ? { background: "var(--accent-soft)", borderColor: "transparent" } : undefined}
    >
      <p style={{ margin: 0, color: "var(--muted)", fontSize: "0.82rem" }}>{label}</p>
      <p className="tnum" style={{ margin: "0.4rem 0 0", fontSize: "1.7rem", fontWeight: 700, letterSpacing: "-0.02em" }}>
        {value}
      </p>
      {sub && <p style={{ margin: "0.3rem 0 0", color: "var(--muted)", fontSize: "0.8rem" }}>{sub}</p>}
    </section>
  );
}

/** Shared status colors used across charts and badges. */
export const STATUS_COLORS = {
  pending: "var(--warning)",
  anchored_l2: "var(--info)",
  anchored_l1: "var(--success)",
  generating: "var(--info)",
  ready: "var(--success)",
  failed: "var(--danger)",
} as const;
