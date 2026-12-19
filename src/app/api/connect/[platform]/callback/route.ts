import { NextResponse, type NextRequest } from "next/server";
import { platformParam } from "@/lib/api";
import { encryptToken, unsign } from "@/lib/crypto";
import { siteUrl } from "@/lib/env";
import { exchangeCode, fetchPlatformData, isOAuthPlatform } from "@/lib/oauth";
import { getSessionUser } from "@/lib/session";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const platform = await platformParam(params);
  const back = (q: string) => {
    const res = NextResponse.redirect(`${siteUrl()}/connect?${q}`);
    if (platform) res.cookies.delete({ name: `w2_oauth_${platform}`, path: `/api/connect/${platform}` });
    return res;
  };
  if (!platform || !isOAuthPlatform(platform)) return back("error=unknown_platform");

  const url = req.nextUrl;
  if (url.searchParams.get("error")) return back(`error=denied&platform=${platform}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookie = req.cookies.get(`w2_oauth_${platform}`)?.value;
  if (!code || !state || !cookie || unsign(cookie) !== state) return back(`error=state&platform=${platform}`);

  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/?signin=1`);

  try {
    const tokens = await exchangeCode(platform, code);
    const data = parsePlatformData(platform, await fetchPlatformData(platform, tokens.accessToken));
    await store.upsertConnection(user.id, {
      platform,
      mode: "oauth",
      accessTokenEnc: encryptToken(tokens.accessToken),
      refreshTokenEnc: tokens.refreshToken ? encryptToken(tokens.refreshToken) : null,
      expiresAt: tokens.expiresAt,
      data,
    });
    return back(`connected=${platform}`);
  } catch (e) {
    console.error(`[oauth:${platform}]`, e);
    return back(`error=sync_failed&platform=${platform}`);
  }
}
