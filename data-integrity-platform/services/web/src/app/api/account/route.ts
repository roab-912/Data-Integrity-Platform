import { NextResponse } from "next/server";
import { requireUserApi, errorToResponse } from "@/lib/route-helpers";
import { destroySession } from "@/lib/session";
import { deleteAccount, AdminCannotDeleteError } from "@/lib/account";

export const dynamic = "force-dynamic";

/** Self-service account deletion (anonymization + cleartext erasure). */
export async function DELETE() {
  const auth = await requireUserApi();
  if ("response" in auth) return auth.response;

  try {
    await deleteAccount(auth.user);
    await destroySession();
    return NextResponse.json({ data: { ok: true } });
  } catch (err) {
    if (err instanceof AdminCannotDeleteError) {
      return NextResponse.json(
        {
          error:
            "Un administrateur ne peut pas supprimer son compte, afin d'éviter de laisser la plateforme sans administrateur.",
        },
        { status: 403 },
      );
    }
    return errorToResponse(err);
  }
}
