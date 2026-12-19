import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { getSessionUser } from "./session";
import { PlatformId } from "./types";
import type { UserRecord } from "./store";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

/** Reject cross-site state-changing requests (cookies are SameSite=Lax; this is belt and braces). */
export function assertSameOrigin(req: NextRequest): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) return jsonError(403, "Cross-origin request blocked.");
  } catch {
    return jsonError(403, "Bad origin.");
  }
  return null;
}

export async function requireUser(): Promise<UserRecord | NextResponse> {
  const user = await getSessionUser();
  return user ?? jsonError(401, "Sign in first. The surveillance needs a subject.");
}

export async function platformParam(params: Promise<{ platform: string }>) {
  const { platform } = await params;
  const parsed = PlatformId.safeParse(platform);
  return parsed.success ? parsed.data : null;
}

export function handleError(e: unknown) {
  if (e instanceof ZodError) return jsonError(400, "Invalid input.", { issues: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
  console.error(e);
  return jsonError(500, e instanceof Error ? e.message : "Something broke.");
}
