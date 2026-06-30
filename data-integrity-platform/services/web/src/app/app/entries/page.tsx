import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getClientApiKey, userApiFetch, type ListEntriesResult } from "@/lib/client-api";
import EntriesTable from "@/components/EntriesTable";
import SubscribeNotice from "@/components/SubscribeNotice";
import AutoRefresh from "@/components/AutoRefresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mes documents — Data Integrity Platform" };

const STATUSES = [
  { value: "", label: "Tous" },
  { value: "pending", label: "En cours" },
  { value: "anchored_l2", label: "Protégé" },
  { value: "anchored_l1", label: "Confirmé" },
];

export default async function EntriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireUser();
  const key = await getClientApiKey(user.id);

  const sp = await searchParams;
  const status = sp.status && STATUSES.some((s) => s.value === sp.status) ? sp.status : "";

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
        <h1 style={{ fontSize: "1.8rem", margin: 0 }}>Mes documents</h1>
        {key && (
          <Link href="/app/entries/new" className="btn btn-primary btn-sm">
            + Protéger un document
          </Link>
        )}
      </div>

      {!key ? (
        <SubscribeNotice />
      ) : (
        <EntriesList userId={user.id} status={status} />
      )}
    </div>
  );
}

async function EntriesList({ userId, status }: { userId: string; status: string }) {
  const qs = new URLSearchParams({ limit: "50" });
  if (status) qs.set("status", status);
  const result = await userApiFetch<ListEntriesResult>(userId, `/api/v1/entries?${qs.toString()}`);
  const inflight = result.entries.some((e) => e.status === "pending");

  return (
    <>
      <AutoRefresh enabled={inflight} />
      <nav style={{ display: "flex", gap: "0.5rem", margin: "1.25rem 0", flexWrap: "wrap" }}>
        {STATUSES.map((s) => {
          const isActive = status === s.value;
          return (
            <Link
              key={s.value}
              href={s.value ? `/app/entries?status=${s.value}` : "/app/entries"}
              className={`nav-link${isActive ? " active" : ""}`}
              style={{ border: "1px solid var(--border)" }}
            >
              {s.label}
            </Link>
          );
        })}
      </nav>

      {/* Full-bleed: let the wide table use the viewport width, escaping the
          centered 980px page container, so each row fits on a single line. */}
      <div style={wideTable}>
        <EntriesTable entries={result.entries} />
      </div>
    </>
  );
}

const wideTable: React.CSSProperties = {
  width: "min(1400px, calc(100vw - 3rem))",
  position: "relative",
  left: "50%",
  transform: "translateX(-50%)",
};
