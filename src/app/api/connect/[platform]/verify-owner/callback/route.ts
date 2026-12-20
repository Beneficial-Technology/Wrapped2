import { NextResponse, type NextRequest } from "next/server";
import { platformParam } from "@/lib/api";
import { siteUrl } from "@/lib/env";
import { fetchGithubPublic } from "@/lib/github-public";
import { resolveGithubOwnership } from "@/lib/proofable";
import { getSessionUser } from "@/lib/session";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const back = (q: string) => NextResponse.redirect(`${siteUrl()}/connect?${q}`);
  if ((await platformParam(params)) !== "github") return back("error=unknown_platform");
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/?signin=1`);
  const qHash = req.nextUrl.searchParams.get("qHash") ?? req.nextUrl.searchParams.get("proofId");
  if (!qHash) return back("error=owner_cancelled&platform=github");

  const proof = await resolveGithubOwnership(qHash, user.proofAddress);
  if (!proof.ok) {
    console.error("[proofable:github-owner]", proof.error);
    return back(`error=owner_failed&platform=github&detail=${encodeURIComponent(proof.error)}`);
  }
  try {
    const fetched = await fetchGithubPublic(proof.login);
    const data = parsePlatformData("github", { ...fetched, ownerVerified: true, proofQHash: qHash });
    await store.upsertConnection(user.id, { platform: "github", mode: "public", accessTokenEnc: null, refreshTokenEnc: null, expiresAt: null, data });
    return back("connected=github&owner=1");
  } catch (e) {
    console.error("[github-public]", e);
    return back("error=sync_failed&platform=github");
  }
}
