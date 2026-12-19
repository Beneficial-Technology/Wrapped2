import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, jsonError, platformParam, requireUser } from "@/lib/api";
import { store } from "@/lib/store";

type Ctx = { params: Promise<{ platform: string }> };

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const platform = await platformParam(params);
  if (!platform) return jsonError(404, "Unknown platform.");
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  await store.deleteConnection(user.id, platform);
  return NextResponse.json({ ok: true });
}
