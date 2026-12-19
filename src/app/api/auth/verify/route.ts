import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError } from "@/lib/api";
import { CallbackParams, verifyProofableLogin } from "@/lib/proofable";
import { store } from "@/lib/store";
import { getSessionUser, SESSION_COOKIE, sessionCookieOptions, sessionCookieValue } from "@/lib/session";

export async function POST(req: NextRequest) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  try {
    const params = CallbackParams.safeParse(await req.json().catch(() => ({})));
    if (!params.success) return jsonError(400, "Missing proof. Proofable sends a qHash back; we did not get one.");

    const result = await verifyProofableLogin(params.data);
    if (!result.ok) return jsonError(result.status, result.error);

    const user = await store.upsertVerifiedUser({ qHash: result.qHash, address: result.address, handle: result.handle });

    // Carry a demo session's connections over to the verified account.
    const previous = await getSessionUser();
    if (previous && previous.isDemo && previous.id !== user.id) {
      const existing = await store.listConnections(user.id);
      if (!existing.length) {
        for (const c of await store.listConnections(previous.id)) {
          await store.upsertConnection(user.id, { ...c });
        }
      }
    }

    const res = NextResponse.json({ ok: true, qHash: result.qHash, bypass: result.bypass ?? false });
    res.cookies.set(SESSION_COOKIE, sessionCookieValue(user.id), sessionCookieOptions);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
