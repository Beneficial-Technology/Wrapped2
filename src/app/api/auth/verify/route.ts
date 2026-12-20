import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError } from "@/lib/api";
import { CallbackParams, finishSignIn, PKCE_COOKIE } from "@/lib/proofable";
import { store } from "@/lib/store";
import { getSessionUser, SESSION_COOKIE, sessionCookieOptions, sessionCookieValue } from "@/lib/session";

export async function POST(req: NextRequest) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  try {
    const params = CallbackParams.safeParse(await req.json().catch(() => ({})));
    if (!params.success) return jsonError(400, "Proofable sent you back without a sign-in code.");

    const result = await finishSignIn(params.data, req.cookies.get(PKCE_COOKIE)?.value);
    if (!result.ok) {
      const res = jsonError(result.status, result.error);
      res.cookies.delete(PKCE_COOKIE);
      return res;
    }

    const user = await store.upsertVerifiedUser({ address: result.address, qHash: result.qHash, handle: result.handle });

    // Carry a demo session's connections over to the verified account.
    const previous = await getSessionUser();
    if (previous && previous.isDemo && previous.id !== user.id && !(await store.listConnections(user.id)).length) {
      for (const c of await store.listConnections(previous.id)) await store.upsertConnection(user.id, { ...c });
    }

    const res = NextResponse.json({ ok: true, handle: user.handle, qHash: user.proofQHash, bypass: result.bypass ?? false });
    res.cookies.set(SESSION_COOKIE, sessionCookieValue(user.id), sessionCookieOptions);
    res.cookies.delete(PKCE_COOKIE);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
