import { NextResponse, type NextRequest } from "next/server";
import { assertSameOrigin } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/session";

export async function POST(req: NextRequest) {
  const blocked = assertSameOrigin(req);
  if (blocked) return blocked;
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
}
