import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin, handleError, jsonError, requireUser } from "@/lib/api";
import { buildSnapshot, makeSlug } from "@/lib/engine";
import { displayNameFor } from "@/lib/session";
import { store } from "@/lib/store";
import { WRAP_YEAR, type PlatformDataMap } from "@/lib/types";

export async function POST(req: NextRequest) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const user = await requireUser();
  if (user instanceof NextResponse) return user;
  try {
    const conns = await store.listConnections(user.id);
    if (!conns.length) return jsonError(409, "Connect at least one platform. We cannot summarise a void.");
    const platforms = Object.fromEntries(conns.map((c) => [c.platform, c.data])) as Partial<PlatformDataMap>;
    const name = displayNameFor(user);
    const slug = makeSlug(user.handle ?? (user.isDemo ? "demo" : null));
    const snapshot = buildSnapshot({
      slug,
      displayName: name,
      platforms,
      proof: { verified: !!user.verifiedAt && !user.isDemo, qHash: user.proofQHash },
      isDemo: user.isDemo || conns.every((c) => c.mode === "demo"),
    });
    await store.createWrap({ slug, userId: user.id, year: WRAP_YEAR, data: snapshot });
    return NextResponse.json({ ok: true, slug, snapshot });
  } catch (e) {
    return handleError(e);
  }
}
