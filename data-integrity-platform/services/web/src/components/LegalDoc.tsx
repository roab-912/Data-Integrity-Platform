/**
 * Shared typography helpers for legal/long-form documents (privacy, terms,
 * legal notice). Keeps a single visual style across every legal page instead
 * of each page redefining its own H2/P/Li/Note.
 */

export function H2({ children }: { children: React.ReactNode }) {
  return <h2 style={{ fontSize: "1.2rem", marginTop: "2rem" }}>{children}</h2>;
}

export function P({ children }: { children: React.ReactNode }) {
  return <p style={{ margin: "0.5rem 0" }}>{children}</p>;
}

export function Li({ children }: { children: React.ReactNode }) {
  return <li style={{ margin: "0.35rem 0" }}>{children}</li>;
}

export function Note({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="muted"
      style={{
        border: "1px solid var(--border)",
        background: "var(--surface-2)",
        borderRadius: "var(--radius-sm)",
        padding: "0.75rem 1rem",
        fontSize: "0.85rem",
      }}
    >
      {children}
    </p>
  );
}

export const ul: React.CSSProperties = { paddingLeft: "1.25rem", margin: "0.5rem 0" };
