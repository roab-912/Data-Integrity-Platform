import Link from "next/link";

/** Shown on user pages when the account has no provisioned API key yet. */
export default function SubscribeNotice() {
  return (
    <div className="card" style={{ marginTop: "1.5rem", maxWidth: 520 }}>
      <p style={{ marginTop: 0 }}>
        Vous devez souscrire un plan pour écrire des données et générer des preuves.
      </p>
      <Link href="/pricing" className="btn btn-primary">
        Voir les tarifs
      </Link>
    </div>
  );
}
