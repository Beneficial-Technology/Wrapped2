import "server-only";
import { DEMO_DATA } from "./demo";
import { buildSnapshot } from "./engine";
import { store } from "./store";
import type { WrapSnapshot } from "./types";

export const DEMO_SLUG = "demo";

/** Public, login-free sample wrap. Served at /demo and /u/demo/2026. */
export function demoSnapshot(): WrapSnapshot {
  return buildSnapshot({
    slug: DEMO_SLUG,
    displayName: "Demo Pilot",
    platforms: DEMO_DATA,
    proof: { verified: false, qHash: null },
    isDemo: true,
  });
}

export async function getSnapshot(slug: string): Promise<WrapSnapshot | null> {
  if (slug === DEMO_SLUG) return demoSnapshot();
  if (!/^[a-z0-9-]{4,64}$/.test(slug)) return null;
  return (await store.getWrap(slug))?.data ?? null;
}

export function publicBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://wrapped2.quest").replace(/\/+$/, "");
}
