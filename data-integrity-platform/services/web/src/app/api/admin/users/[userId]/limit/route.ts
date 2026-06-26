import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi, errorToResponse } from "@/lib/route-helpers";
import { getUserClientId } from "@/lib/admin";
import { apiAdminFetch } from "@/lib/api";
import {
  getActiveSubscription,
  hasAccess,
  proofLimitForPlan,
} from "@/lib/subscriptions";

export const dynamic = "force-dynamic";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Adjusts a user's monthly write and/or proof limits on the core API (admin action). */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireAdminApi();
  if ("response" in auth) return auth.response;

  const { userId } = await params;
  if (!UUID_RE.test(userId)) {
    return NextResponse.json({ error: "Identifiant invalide" }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    monthly_write_limit?: unknown;
    monthly_proof_limit?: unknown;
  };

  const patch: { monthly_write_limit?: number; monthly_proof_limit?: number } = {};

  if (body.monthly_write_limit !== undefined) {
    const limit = Number(body.monthly_write_limit);
    if (!Number.isInteger(limit) || limit < 1) {
      return NextResponse.json(
        { error: "monthly_write_limit doit être un entier ≥ 1" },
        { status: 400 },
      );
    }
    patch.monthly_write_limit = limit;
  }

  if (body.monthly_proof_limit !== undefined) {
    const limit = Number(body.monthly_proof_limit);
    if (!Number.isInteger(limit) || limit < 1) {
      return NextResponse.json(
        { error: "monthly_proof_limit doit être un entier ≥ 1" },
        { status: 400 },
      );
    }
    patch.monthly_proof_limit = limit;
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json(
      { error: "Fournir monthly_write_limit et/ou monthly_proof_limit" },
      { status: 400 },
    );
  }

  const clientId = await getUserClientId(userId);
  if (!clientId) {
    return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 });
  }

  // An admin may raise a user's quotas above their plan, but never below the
  // minimum granted by their subscription. The floor is the active plan's limit
  // (or 1 when the user has no plan currently granting access, e.g. an admin
  // account). NULL plan proof limits map to the same high ceiling as elsewhere.
  const sub = await getActiveSubscription(userId);
  const planActive = hasAccess(sub);
  const writeFloor = planActive ? sub!.monthly_write_limit : 1;
  const proofFloor = planActive ? proofLimitForPlan(sub!.monthly_proof_limit) : 1;

  if (patch.monthly_write_limit !== undefined && patch.monthly_write_limit < writeFloor) {
    return NextResponse.json(
      {
        error: `Le quota d'écritures ne peut pas être abaissé sous le minimum de l'abonnement (${writeFloor}).`,
      },
      { status: 400 },
    );
  }
  if (patch.monthly_proof_limit !== undefined && patch.monthly_proof_limit < proofFloor) {
    return NextResponse.json(
      {
        error: `Le quota de preuves ne peut pas être abaissé sous le minimum de l'abonnement (${proofFloor}).`,
      },
      { status: 400 },
    );
  }

  try {
    await apiAdminFetch(`/api/v1/api-keys/${encodeURIComponent(clientId)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    return NextResponse.json({ data: patch });
  } catch (err) {
    return errorToResponse(err);
  }
}
