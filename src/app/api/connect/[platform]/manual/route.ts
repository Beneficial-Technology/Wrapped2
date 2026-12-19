import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError, platformParam, requireUser } from "@/lib/api";
import { store } from "@/lib/store";
import { parsePlatformData } from "@/lib/types";

type Ctx = { params: Promise<{ platform: string }> };

/** Manual / demo override. Keeps encrypted tokens so a later re-sync still works. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform) return jsonError(404, "Unknown platform.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const data = parsePlatformData(platform, await req.json());
    const prev = await store.getConnection(user.id, platform);
    await store.upsertConnection(user.id, {
      platform,
      mode: "manual",
      accessTokenEnc: prev?.accessTokenEnc ?? null,
      refreshTokenEnc: prev?.refreshTokenEnc ?? null,
      expiresAt: prev?.expiresAt ?? null,
      data,
    });
    return NextResponse.json({ ok: true, data });
  } catch (e) {
    return handleError(e);
  }
}
