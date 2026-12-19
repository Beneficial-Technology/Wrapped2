import "server-only";
import { cookies } from "next/headers";
import { sign, unsign } from "./crypto";
import { isProd } from "./env";
import { store, type UserRecord } from "./store";

export const SESSION_COOKIE = "w2_session";
const MAX_AGE = 60 * 60 * 24 * 30;

export function sessionCookieValue(userId: string): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + MAX_AGE * 1000 })).toString("base64url");
  return sign(payload);
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "lax" as const,
  path: "/",
  maxAge: MAX_AGE,
};

export async function setSession(userId: string) {
  (await cookies()).set(SESSION_COOKIE, sessionCookieValue(userId), sessionCookieOptions);
}

export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<UserRecord | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const payload = unsign(raw);
  if (!payload) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid: string; exp: number };
    if (typeof uid !== "string" || Date.now() > exp) return null;
    return await store.getUser(uid);
  } catch {
    return null;
  }
}

export function displayNameFor(user: UserRecord): string {
  if (user.handle) return user.handle;
  if (user.isDemo) return "Demo Pilot";
  if (user.proofAddress) return `${user.proofAddress.slice(0, 6)}…${user.proofAddress.slice(-4)}`;
  return "Verified Human";
}
