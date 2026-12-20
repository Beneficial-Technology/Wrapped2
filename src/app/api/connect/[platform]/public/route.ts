import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { assertSameOrigin, handleError, jsonError, platformParam, requireUser } from "@/lib/api";
import { fetchGithubPublic, GithubPublicError } from "@/lib/github-public";
import { store } from "@/lib/store";
import { parsePlatformData, type PlatformDataMap } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };
const Body = z.object({ login: z.string().trim().min(1).max(100) });

/** GitHub from a public profile, no OAuth. Unverified unless the same login was proven via Proofable. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  if ((await platformParam(params)) !== "github") return jsonError(404, "Only GitHub has public profiles we can read.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const { login } = Body.parse(await req.json());
    const fetched = await fetchGithubPublic(login);
    const prev = (await store.getConnection(user.id, "github"))?.data as PlatformDataMap["github"] | undefined;
    const keepVerified = !!prev?.ownerVerified && prev.login?.toLowerCase() === fetched.login?.toLowerCase();
    const data = parsePlatformData("github", { ...fetched, ownerVerified: keepVerified, proofQHash: keepVerified ? prev?.proofQHash : undefined });
    await store.upsertConnection(user.id, { platform: "github", mode: "public", accessTokenEnc: null, refreshTokenEnc: null, expiresAt: null, data });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    if (e instanceof GithubPublicError) return jsonError(e.status, e.message);
    return handleError(e);
  }
}
