import { NextResponse } from "next/server";
import { isProd, siteUrl } from "@/lib/env";
import { PKCE_COOKIE, startSignIn } from "@/lib/proofable";

/** Sends the person to Proofable (OAuth + PKCE). The verifier and state wait in a signed httpOnly cookie. */
export async function GET() {
  try {
    const started = await startSignIn();
    if (!started.ok) return NextResponse.redirect(`${siteUrl()}/auth/callback?error=${started.error}`);
    const res = NextResponse.redirect(started.url, { status: 302 });
    res.cookies.set(PKCE_COOKIE, started.cookie, { httpOnly: true, secure: isProd, sameSite: "lax", path: "/", maxAge: 600 });
    return res;
  } catch (e) {
    console.error("[proofable:start]", e);
    return NextResponse.redirect(`${siteUrl()}/auth/callback?error=start_failed`);
  }
}
