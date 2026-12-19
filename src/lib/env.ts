import "server-only";

const DEV_SECRET = "wrapped2-dev-only-secret-change-me-0123456789";

export const isProd = process.env.NODE_ENV === "production";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return s;
  if (isProd && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("SESSION_SECRET must be set (32+ chars) in production.");
  }
  return DEV_SECRET;
}

/** 32-byte key for AES-256-GCM, supplied as 64 hex chars or base64. */
export function tokenKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (raw) {
    const buf = /^[0-9a-f]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
    if (buf.length === 32) return buf;
    throw new Error("TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes.");
  }
  if (isProd) throw new Error("TOKEN_ENCRYPTION_KEY must be set in production.");
  return Buffer.from(DEV_SECRET.slice(0, 32));
}

export function oauthCreds(platform: "spotify" | "github" | "strava") {
  const up = platform.toUpperCase();
  const clientId = process.env[`${up}_CLIENT_ID`];
  const clientSecret = process.env[`${up}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}
