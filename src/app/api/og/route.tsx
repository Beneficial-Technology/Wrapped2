import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { BRAND } from "@/lib/copy";
import { getSnapshot } from "@/lib/snapshots";
import { PLATFORM_META, PLATFORMS, type WrapSnapshot } from "@/lib/types";

export const runtime = "nodejs";

const SIZES = {
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
  wide: { width: 1600, height: 900 },
} as const;
type Ratio = keyof typeof SIZES;

const fontCache = new Map<string, Promise<ArrayBuffer | null>>();
function googleFont(family: string, weight = 400): Promise<ArrayBuffer | null> {
  const key = `${family}:${weight}`;
  if (!fontCache.has(key)) {
    fontCache.set(
      key,
      (async () => {
        try {
          // No browser UA, so Google serves TTF, which Satori can read.
          const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}`)).text();
          const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
          return src ? await (await fetch(src)).arrayBuffer() : null;
        } catch {
          return null;
        }
      })(),
    );
  }
  return fontCache.get(key)!;
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

function headline(s: WrapSnapshot | null) {
  if (!s) return { persona: "The Meta-Wrapped", hours: "∞", name: "Every app. One recap." };
  return { persona: s.persona.name, hours: fmt(s.totalHours), name: s.displayName };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ratio: Ratio = (["story", "square", "wide"] as const).find((r) => r === sp.get("ratio")) ?? "wide";
  const slug = sp.get("slug");
  const snap = slug ? await getSnapshot(slug) : null;
  const { width, height } = SIZES[ratio];
  const h = headline(snap);
  const tall = ratio === "story";
  const wide = ratio === "wide";
  // Per-ratio type scale. Michroma is very wide (~1.1em per cap), so every size is derived from the safe width.
  const L = {
    story: { pad: 96, persona: 46, name: 30, cols: 2, statNum: 40, statLabel: 18, kicker: 22, footer: 20, gap: 16 },
    square: { pad: 80, persona: 34, name: 24, cols: 3, statNum: 30, statLabel: 15, kicker: 18, footer: 16, gap: 12 },
    wide: { pad: 88, persona: 40, name: 24, cols: 6, statNum: 28, statLabel: 13, kicker: 18, footer: 16, gap: 12 },
  }[ratio];
  const safeW = width - L.pad * 2;
  const titleSize = Math.floor((wide ? safeW * 0.82 : safeW) / 8.4);
  const hoursAvail = wide ? safeW * 0.42 : safeW;
  const hoursSize = Math.floor(Math.min(tall ? 190 : wide ? 128 : 120, hoursAvail / (h.hours.length * 0.98)));
  const statW = (safeW - L.gap * (L.cols - 1)) / L.cols;

  const [michroma, mono, manrope] = await Promise.all([googleFont("Michroma"), googleFont("IBM Plex Mono", 500), googleFont("Manrope", 600)]);
  const fonts = [
    michroma && { name: "Michroma", data: michroma, weight: 400 as const, style: "normal" as const },
    mono && { name: "Plex", data: mono, weight: 500 as const, style: "normal" as const },
    manrope && { name: "Manrope", data: manrope, weight: 600 as const, style: "normal" as const },
  ].filter(Boolean) as { name: string; data: ArrayBuffer; weight: 400 | 500 | 600; style: "normal" }[];

  const stats = PLATFORMS.map((p) => ({
    p,
    name: PLATFORM_META[p].name,
    color: PLATFORM_META[p].color,
    hours: snap ? snap.hoursByPlatform[p] : null,
  }));
  const proofLine = snap?.proof.verified
    ? snap.proof.qHash ? `PROOFABLE VERIFIED · ${snap.proof.qHash.slice(0, 10)}…` : "PROOFABLE VERIFIED"
    : snap?.isDemo
      ? "DEMO DATA · AUTHENTICITY NOT INCLUDED"
      : "TELEMETRY CONFIRMED";

  const hoursBlock = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: wide ? "flex-end" : "flex-start" }}>
      <div style={{ display: "flex", fontFamily: "Michroma", fontSize: hoursSize, color: "#B4FF00", lineHeight: 1 }}>{h.hours}</div>
      <div style={{ display: "flex", fontFamily: "Plex", fontSize: L.kicker, letterSpacing: 4, color: "rgba(245,245,240,0.7)", marginTop: 12 }}>HOURS OF VOLUNTEERED DATA</div>
    </div>
  );
  const identity = (
    <div style={{ display: "flex", flexDirection: "column", maxWidth: wide ? safeW * 0.55 : safeW }}>
      <div style={{ display: "flex", fontFamily: "Michroma", fontSize: L.persona, lineHeight: 1.2, color: "#F5F5F0" }}>{h.persona}</div>
      <div style={{ display: "flex", marginTop: 12, fontSize: L.name, color: "rgba(245,245,240,0.6)" }}>{h.name}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ width, height, display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#0A0A0A", color: "#F5F5F0", padding: L.pad, fontFamily: "Manrope", position: "relative" }}>
        <div style={{ position: "absolute", top: -height * 0.2, right: -width * 0.25, width: width * 0.9, height: width * 0.9, borderRadius: 9999, background: "radial-gradient(circle, rgba(180,255,0,0.22), rgba(10,10,10,0) 65%)", display: "flex" }} />
        <div style={{ position: "absolute", bottom: -height * 0.15, left: -width * 0.3, width: width * 0.8, height: width * 0.8, borderRadius: 9999, background: "radial-gradient(circle, rgba(0,240,255,0.16), rgba(10,10,10,0) 65%)", display: "flex" }} />

        <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "Plex", fontSize: L.kicker, letterSpacing: 3, color: "#B4FF00" }}>
          <span>{"// THE META RECAP"}</span>
          <span style={{ color: "rgba(245,245,240,0.6)" }}>2026</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: tall ? 56 : 28 }}>
          <div style={{ display: "flex", alignItems: "flex-start", fontFamily: "Michroma", fontSize: titleSize, lineHeight: 1 }}>
            <span>WRAPPED</span>
            <span style={{ color: "#B4FF00", fontSize: Math.round(titleSize * 0.5), marginLeft: 4 }}>2</span>
          </div>
          {wide ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
              {identity}
              {hoursBlock}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: tall ? 72 : 28 }}>
              {identity}
              {hoursBlock}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: L.gap }}>
          {stats.map((st) => (
            <div key={st.p} style={{ display: "flex", flexDirection: "column", width: statW, padding: wide ? "14px 16px" : "18px 22px", border: "1px solid rgba(245,245,240,0.14)", borderRadius: 16, background: "rgba(245,245,240,0.03)" }}>
              <div style={{ display: "flex", fontFamily: "Plex", fontSize: L.statLabel, letterSpacing: 2, color: st.color }}>{st.name.toUpperCase()}</div>
              <div style={{ display: "flex", fontFamily: "Michroma", fontSize: L.statNum, marginTop: 8 }}>{st.hours === null ? "--" : `${fmt(st.hours)}h`}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid rgba(245,245,240,0.14)", paddingTop: 20, fontFamily: "Plex", fontSize: L.footer, letterSpacing: 2, color: "rgba(245,245,240,0.6)" }}>
          <span style={{ color: snap?.proof.verified ? "#00F0FF" : "rgba(245,245,240,0.6)" }}>{proofLine}</span>
          <span>{`MAKE YOURS AT ${BRAND.domain.toUpperCase()} · ${BRAND.byline}`}</span>
        </div>
      </div>
    ),
    {
      width,
      height,
      fonts: fonts.length ? fonts : undefined,
      headers: { "Cache-Control": snap ? "public, max-age=3600, s-maxage=86400, immutable" : "public, max-age=600" },
    },
  );
}
