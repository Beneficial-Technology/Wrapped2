import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError, platformParam, requireUser } from "@/lib/api";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };
const UPLOADABLE = ["spotify", "strava", "maps", "letterboxd", "reading"];

/**
 * Export files are parsed in the browser (src/lib/parsers.ts). Only the summary arrives here, which
 * keeps raw files on the user's device and stays well under serverless body limits.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform || !UPLOADABLE.includes(platform)) return jsonError(404, "This platform does not take uploads.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const body = (await req.json().catch(() => null)) as { data?: unknown } | null;
    const data = parsePlatformData(platform, body?.data);
    await store.upsertConnection(user.id, { platform, mode: "upload", accessTokenEnc: null, refreshTokenEnc: null, expiresAt: null, data });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    return handleError(e);
  }
}
