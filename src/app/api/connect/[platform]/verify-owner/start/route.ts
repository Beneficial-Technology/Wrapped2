import { NextResponse } from "next/server";
import { platformParam } from "@/lib/api";
import { siteUrl } from "@/lib/env";
import { githubOwnershipUrl } from "@/lib/proofable";
import { getSessionUser } from "@/lib/session";

type Ctx = { params: Promise<{ platform: string }> };

/** Proofable Hosted Verify with ownership-social + GitHub OAuth (Proofable's OAuth app, not ours). */
export async function GET(_req: Request, { params }: Ctx) {
  const back = (q: string) => NextResponse.redirect(`${siteUrl()}/connect?${q}`);
  if ((await platformParam(params)) !== "github") return back("error=unknown_platform");
  const user = await getSessionUser();
  if (!user) return NextResponse.redirect(`${siteUrl()}/?signin=1`);
  if (!user.proofAddress) return back("error=needs_proofable&platform=github");
  if (!siteUrl().startsWith("https://")) return back("error=https_required&platform=github");
  return NextResponse.redirect(githubOwnershipUrl(`${siteUrl()}/api/connect/github/verify-owner/callback`));
}
