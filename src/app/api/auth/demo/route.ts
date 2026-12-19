import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError } from "@/lib/api";
import { DEMO_DATA } from "@/lib/demo";
import { store } from "@/lib/store";
import { getSessionUser, SESSION_COOKIE, sessionCookieOptions, sessionCookieValue } from "@/lib/session";
import { PLATFORMS } from "@/lib/types";

/** Creates (or reuses) a demo user pre-loaded with sample data for all six platforms. */
export async function POST(req: NextRequest) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  try {
    const user = (await getSessionUser()) ?? (await store.createDemoUser());
    const have = new Set((await store.listConnections(user.id)).map((c) => c.platform));
    for (const platform of PLATFORMS) {
      if (have.has(platform)) continue;
      await store.upsertConnection(user.id, {
        platform,
        mode: "demo",
        accessTokenEnc: null,
        refreshTokenEnc: null,
        expiresAt: null,
        data: DEMO_DATA[platform],
      });
    }
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, sessionCookieValue(user.id), sessionCookieOptions);
    return res;
  } catch (e) {
    return handleError(e);
  }
}
