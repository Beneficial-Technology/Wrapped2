import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, jsonError, platformParam, requireUser } from "@/lib/api";
import { DEMO_DATA } from "@/lib/demo";
import { store } from "@/lib/store";

type Ctx = { params: Promise<{ platform: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform) return jsonError(404, "Unknown platform.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  const data = DEMO_DATA[platform];
  await store.upsertConnection(user.id, { platform, mode: "demo", accessTokenEnc: null, refreshTokenEnc: null, expiresAt: null, data });
  return NextResponse.json({ ok: true, data });
}
