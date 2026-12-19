import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError, platformParam, requireUser } from "@/lib/api";
import { parseLetterboxd, parseMapsTimeline, ParseError, parseReading } from "@/lib/parsers";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };
const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform || !["letterboxd", "reading", "maps"].includes(platform)) return jsonError(404, "This platform does not take uploads.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return jsonError(400, "Attach a file.");
    if (file.size > MAX_BYTES) return jsonError(413, "File is over 25 MB. Your data is impressive, but no.");
    const text = await file.text();
    const raw = platform === "letterboxd" ? parseLetterboxd(text) : platform === "reading" ? parseReading(text) : parseMapsTimeline(text);
    const data = parsePlatformData(platform, raw);
    await store.upsertConnection(user.id, { platform, mode: "upload", accessTokenEnc: null, refreshTokenEnc: null, expiresAt: null, data });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    if (e instanceof ParseError) return jsonError(422, e.message);
    return handleError(e);
  }
}
