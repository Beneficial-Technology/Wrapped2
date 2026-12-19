import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError, platformParam, requireUser } from "@/lib/api";
import { decryptToken, encryptToken } from "@/lib/crypto";
import { fetchPlatformData, isOAuthPlatform, refreshIfNeeded } from "@/lib/oauth";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };

/** Re-pull an OAuth platform with its stored (encrypted) tokens, refreshing them if expired. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform || !isOAuthPlatform(platform)) return jsonError(404, "Not an OAuth platform.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const conn = await store.getConnection(user.id, platform);
    if (!conn?.accessTokenEnc) return jsonError(409, "Not connected via OAuth.");
    const tokens = await refreshIfNeeded(platform, {
      accessToken: decryptToken(conn.accessTokenEnc),
      refreshToken: conn.refreshTokenEnc ? decryptToken(conn.refreshTokenEnc) : null,
      expiresAt: conn.expiresAt,
    });
    const data = parsePlatformData(platform, await fetchPlatformData(platform, tokens.accessToken));
    await store.upsertConnection(user.id, {
      platform,
      mode: "oauth",
      accessTokenEnc: encryptToken(tokens.accessToken),
      refreshTokenEnc: tokens.refreshToken ? encryptToken(tokens.refreshToken) : null,
      expiresAt: tokens.expiresAt,
      data,
    });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    return handleError(e);
  }
}
