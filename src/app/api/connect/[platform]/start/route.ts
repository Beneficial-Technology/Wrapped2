import { NextResponse, type NextRequest } from "next/server";
import { platformParam } from "@/lib/api";
import { randomToken, sign } from "@/lib/crypto";
import { isProd, oauthCreds, siteUrl } from "@/lib/env";
import { authorizeUrl, isOAuthPlatform } from "@/lib/oauth";
import { getSessionUser } from "@/lib/session";

type Ctx = { params: Promise<{ platform: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const platform = await platformParam(params);
  const back = (q: string) => NextResponse.redirect(`${siteUrl()}/connect?${q}`);
  if (!platform || !isOAuthPlatform(platform)) return back("error=unknown_platform");
  if (!(await getSessionUser())) return NextResponse.redirect(`${siteUrl()}/?signin=1`);
  if (!oauthCreds(platform)) return back(`error=not_configured&platform=${platform}`);

  const state = randomToken();
  const res = NextResponse.redirect(authorizeUrl(platform, state));
  res.cookies.set(`w2_oauth_${platform}`, sign(state), {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: `/api/connect/${platform}`,
    maxAge: 600,
  });
  return res;
}
