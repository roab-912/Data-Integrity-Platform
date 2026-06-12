import Link from "next/link";

/**
 * Icon-only entry point to the admin back-office. Deliberately wordless (no
 * "admin" label in the nav) — a shield icon stands in for the text button.
 */
export default function AdminLink() {
  return (
    <Link
      href="/admin"
      className="btn btn-ghost btn-sm"
      title="Back-office"
      aria-label="Back-office"
      style={{
        padding: "0.4rem",
        width: 34,
        height: 34,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <ShieldIcon />
    </Link>
  );
}

function ShieldIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}
