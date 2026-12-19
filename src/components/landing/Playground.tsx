"use client";

import { useMemo, useState } from "react";
import { StoryDeck } from "@/components/story/StoryDeck";
import { DEMO_DATA } from "@/lib/demo";
import { buildSnapshot } from "@/lib/engine";
import { PLATFORM_META, PLATFORMS, type PlatformDataMap, type PlatformId } from "@/lib/types";

const HEADLINE: Record<PlatformId, { label: string; get: (d: PlatformDataMap) => number; unit: string }> = {
  spotify: { label: "Minutes streamed", get: (d) => d.spotify.minutes, unit: "min" },
  github: { label: "Contributions", get: (d) => d.github.contributions, unit: "" },
  strava: { label: "Distance", get: (d) => d.strava.distanceKm, unit: "km" },
  maps: { label: "Cities", get: (d) => d.maps.cities, unit: "" },
  letterboxd: { label: "Films", get: (d) => d.letterboxd.films, unit: "" },
  reading: { label: "Books", get: (d) => d.reading.books, unit: "" },
};

const KEEP = new Set(["avgRating", "estimated", "source"]);
function scale<T extends object>(obj: T, f: number): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (KEEP.has(k)) out[k] = v;
    else if (typeof v === "number") out[k] = k === "longestStreak" ? Math.min(365, Math.round(v * f)) : Math.round(v * f * 10) / 10;
    else if (Array.isArray(v) && typeof v[0] === "number") out[k] = v.map((x: number) => Math.round(x * f));
    else out[k] = v;
  }
  return out as T;
}

const n = (v: number) => Math.round(v).toLocaleString("en-US");

export function Playground({ publicBase }: { publicBase: string }) {
  const [enabled, setEnabled] = useState<Record<PlatformId, boolean>>(() => Object.fromEntries(PLATFORMS.map((p) => [p, true])) as Record<PlatformId, boolean>);
  const [level, setLevel] = useState<Record<PlatformId, number>>(() => Object.fromEntries(PLATFORMS.map((p) => [p, 100])) as Record<PlatformId, number>);
  const [playing, setPlaying] = useState(false);

  const snapshot = useMemo(() => {
    const platforms: Partial<PlatformDataMap> = {};
    for (const p of PLATFORMS) if (enabled[p]) (platforms as Record<string, unknown>)[p] = scale(DEMO_DATA[p], level[p] / 100);
    return buildSnapshot({ slug: "demo", displayName: "You (hypothetically)", platforms, proof: { verified: false, qHash: null }, isDemo: true });
  }, [enabled, level]);

  const maxHours = Math.max(1, ...PLATFORMS.map((p) => snapshot.hoursByPlatform[p]));
  const activeCount = PLATFORMS.filter((p) => enabled[p]).length;

  return (
    <section id="playground" aria-labelledby="playground-title" className="relative px-4 py-24 sm:px-8 sm:py-32">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// 04 · Edit my 2026 · no sign-in"}</p>
            <h2 id="playground-title" className="mt-3 max-w-3xl font-display text-2xl leading-tight sm:text-4xl">
              Rewrite your year. The algorithm will take it seriously.
            </h2>
          </div>
          <p className="flex items-center gap-3 rounded-full border border-acid/40 bg-acid/10 px-4 py-2 text-sm text-bone">
            <span className="relative flex h-2.5 w-2.5">
              <span className="pulse-ring absolute inline-flex h-full w-full rounded-full bg-acid" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-acid" />
            </span>
            Tap a platform to switch it off. Drag to inflate your stats.
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PLATFORMS.map((p) => {
              const meta = PLATFORM_META[p];
              const on = enabled[p];
              const value = HEADLINE[p].get(DEMO_DATA) * (level[p] / 100);
              return (
                <div key={p} className={`rounded-3xl border p-5 transition-colors duration-300 ${on ? "border-bone/15 bg-void-2" : "border-bone/8 bg-void opacity-60"}`}>
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setEnabled((e) => ({ ...e, [p]: !e[p] }))}
                      className="flex min-h-11 items-center gap-3 text-left"
                    >
                      <span className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${on ? "border-transparent" : "border-bone/30"}`} style={{ background: on ? meta.color : "transparent" }}>
                        <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full transition-transform duration-300 ${on ? "translate-x-[22px] bg-void" : "translate-x-0.5 bg-bone/60"}`} />
                      </span>
                      <span className="font-mono text-xs uppercase tracking-[0.2em]" style={{ color: on ? meta.color : undefined }}>{meta.name}</span>
                    </button>
                    <span className="tnum font-mono text-xs text-bone/60">{snapshot.hoursByPlatform[p] ? `${n(snapshot.hoursByPlatform[p])}h` : "off"}</span>
                  </div>
                  <label className="mt-4 block">
                    <span className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="text-bone/60">{HEADLINE[p].label}</span>
                      <span className="tnum font-display text-base">{n(value)} {HEADLINE[p].unit}</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={250}
                      step={5}
                      value={level[p]}
                      disabled={!on}
                      onChange={(e) => setLevel((l) => ({ ...l, [p]: Number(e.target.value) }))}
                      aria-label={`${meta.name} ${HEADLINE[p].label}`}
                      className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-bone/10 disabled:cursor-not-allowed"
                      style={{ accentColor: meta.color }}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col rounded-[28px] border border-acid/30 bg-[linear-gradient(160deg,#141a08_0%,#0A0A0A_60%)] p-6 sm:p-8" aria-live="polite">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-bone/55">Live persona · {activeCount}/6 platforms</p>
            <p className="mt-3 font-display text-2xl leading-tight text-acid sm:text-3xl">{snapshot.persona.name}</p>
            <p className="mt-2 text-sm leading-relaxed text-bone/70">{snapshot.persona.tagline}</p>
            <p className="mt-6 font-display text-5xl sm:text-6xl">
              <span className="tnum">{n(snapshot.totalHours)}</span>
              <span className="ml-2 font-sans text-base text-bone/50">hours</span>
            </p>
            <div className="mt-5 flex flex-col gap-2" aria-hidden>
              {PLATFORMS.map((p) => (
                <div key={p} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-[0.15em] text-bone/50">{PLATFORM_META[p].name}</span>
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-bone/8">
                    <span className="block h-full origin-left rounded-full transition-transform duration-500 ease-out" style={{ background: PLATFORM_META[p].color, transform: `scaleX(${snapshot.hoursByPlatform[p] / maxHours})` }} />
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 border-t border-bone/10 pt-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan">{snapshot.insights[0].title}</p>
              <p className="mt-2 text-sm leading-relaxed text-bone/75">{snapshot.insights[0].body}</p>
            </div>
            <button type="button" onClick={() => setPlaying(true)} className="mt-6 min-h-12 rounded-full bg-acid px-6 text-sm font-semibold text-void transition-shadow hover:shadow-[0_0_40px_-4px_rgba(180,255,0,0.65)]">
              ▶ Play this as a story
            </button>
            <p className="mt-3 text-center text-xs text-bone/45">No account, email or phone number. Just vibes and fabricated numbers.</p>
          </div>
        </div>
      </div>
      {playing && <StoryDeck snapshot={snapshot} publicBase={publicBase} onClose={() => setPlaying(false)} />}
    </section>
  );
}
