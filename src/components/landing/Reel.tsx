"use client";

import { useEffect, useRef } from "react";
import { easeInOutCubic, lerp, pinProgress, prefersReducedMotion, range, useFrame, useSectionMetrics } from "@/lib/scroll";
import { mulberry32 } from "@/lib/demo";
import type { PlatformDataMap } from "@/lib/types";

/** Round render-time math so server (Node) and browser output identical attributes. */
const r2 = (v: number) => Math.round(v * 100) / 100;
const GRID_LEVELS = (() => {
  const rand = mulberry32(7);
  return Array.from({ length: 26 * 7 }, () => r2(rand()));
})();

interface Card {
  kicker: string;
  stat: string;
  unit: string;
  line: string;
  quip: string;
  color: string;
  art: "wave" | "grid" | "contour" | "orbit" | "frames" | "pages" | "venn" | "seal";
}

const n = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d });

function cards(d: PlatformDataMap, totalHours: number): Card[] {
  return [
    { kicker: "Spotify · audio", stat: n(d.spotify.minutes), unit: "minutes", line: `Top artist: ${d.spotify.topArtist}`, quip: "Audio telemetry confirmed. Your mood is now a quarterly metric.", color: "#B4FF00", art: "wave" },
    { kicker: "GitHub · commits", stat: n(d.github.contributions), unit: "contributions", line: `${d.github.longestStreak}-day streak in ${d.github.topLanguage}`, quip: "The squares are green. Somewhere, a recruiter felt something.", color: "#00F0FF", art: "grid" },
    { kicker: "Strava · kinetic", stat: n(d.strava.distanceKm), unit: "km", line: `${n(d.strava.elevationM)} m climbed`, quip: "If it isn't uploaded, did your legs even hurt?", color: "#FF3B6B", art: "contour" },
    { kicker: "Maps · location", stat: n(d.maps.cities), unit: "cities", line: `${n(d.maps.distanceKm)} km, logged without asking`, quip: "Your phone remembers your year better than you do. Helpfully.", color: "#FFB703", art: "orbit" },
    { kicker: "Letterboxd · cinema", stat: n(d.letterboxd.films), unit: "films", line: `Highest rated: ${d.letterboxd.topFilm}`, quip: "Watched, rated, reviewed, and now repackaged. Peak cinema.", color: "#9D4EDD", art: "frames" },
    { kicker: "Reading · literacy", stat: n(d.reading.books), unit: "books", line: `${n(d.reading.pages)} pages, ${d.reading.topAuthor} most`, quip: "Reading, the original offline activity, now with a dashboard.", color: "#F5F5F0", art: "pages" },
    { kicker: "Meta insight", stat: n(totalHours), unit: "hours", line: "Six platforms, one consensus", quip: "Surveillance consensus reached. First time they've agreed on anything.", color: "#00F0FF", art: "venn" },
    { kicker: "Super Card", stat: "1", unit: "asset", line: "Proofable-sealed, share-ready", quip: "Voluntary marketing asset ready. Distribute at will.", color: "#B4FF00", art: "seal" },
  ];
}

function Art({ kind, color }: { kind: Card["art"]; color: string }) {
  const s = { stroke: color, fill: "none", strokeWidth: 1.5 } as const;
  switch (kind) {
    case "wave":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {Array.from({ length: 40 }, (_, i) => {
            const h = r2(20 + 110 * Math.abs(Math.sin(i * 0.55) * Math.cos(i * 0.17)));
            return <rect key={i} x={i * 7.5 + 2} y={150 - h} width="4" height={h} rx="2" fill={color} opacity={r2(0.35 + 0.65 * (h / 130))} />;
          })}
        </svg>
      );
    case "grid":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {Array.from({ length: 26 * 7 }, (_, i) => {
            const v = GRID_LEVELS[i];
            return <rect key={i} x={(i / 7 | 0) * 11.4 + 2} y={(i % 7) * 11.4 + 40} width="9" height="9" rx="2" fill={color} opacity={v < 0.15 ? 0.06 : r2(0.15 + v * 0.85)} />;
          })}
        </svg>
      );
    case "contour":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {Array.from({ length: 9 }, (_, i) => (
            <path key={i} {...s} opacity={1 - i * 0.09} d={`M0 ${150 - i * 6} C 60 ${120 - i * 12}, 110 ${40 + i * 4}, 160 ${70 - i * 3} S 250 ${130 - i * 10}, 300 ${60 - i * 4}`} />
          ))}
        </svg>
      );
    case "orbit":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {[30, 52, 74].map((r, i) => <ellipse key={r} cx="150" cy="80" rx={r * 1.6} ry={r * 0.7} {...s} opacity={0.9 - i * 0.25} transform={`rotate(${-12 + i * 8} 150 80)`} />)}
          {[[60, 70], [212, 60], [130, 118], [250, 104], [95, 40]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" fill={color} />)}
        </svg>
      );
    case "frames":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {Array.from({ length: 5 }, (_, i) => <rect key={i} x={10 + i * 58} y="36" width="50" height="88" rx="4" {...s} opacity={0.3 + i * 0.17} />)}
          {Array.from({ length: 24 }, (_, i) => <rect key={`h${i}`} x={6 + i * 12.2} y="18" width="6" height="8" rx="1" fill={color} opacity="0.4" />)}
          {Array.from({ length: 24 }, (_, i) => <rect key={`f${i}`} x={6 + i * 12.2} y="134" width="6" height="8" rx="1" fill={color} opacity="0.4" />)}
        </svg>
      );
    case "pages":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {Array.from({ length: 14 }, (_, i) => <line key={i} x1="40" x2={260 - (i % 3) * 30} y1={22 + i * 9} y2={22 + i * 9} stroke={color} strokeWidth="2" opacity={0.15 + (i % 4) * 0.2} />)}
        </svg>
      );
    case "venn":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          {["#B4FF00", "#00F0FF", "#FF3B6B", "#FFB703", "#9D4EDD", "#F5F5F0"].map((c, i) => {
            const a = (i / 6) * Math.PI * 2;
            return <circle key={c} cx={r2(150 + Math.cos(a) * 34)} cy={r2(80 + Math.sin(a) * 28)} r="44" fill="none" stroke={c} strokeWidth="1.5" opacity="0.75" />;
          })}
        </svg>
      );
    case "seal":
      return (
        <svg viewBox="0 0 300 160" className="h-full w-full">
          <circle cx="150" cy="80" r="62" {...s} strokeDasharray="2 5" />
          <circle cx="150" cy="80" r="48" {...s} />
          <path d="M126 82 l16 16 l32 -34" stroke={color} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function Reel({ data, totalHours }: { data: PlatformDataMap; totalHours: number }) {
  const list = cards(data, totalHours);
  const { ref: sectionRef, metrics } = useSectionMetrics<HTMLElement>();
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const artRefs = useRef<(HTMLDivElement | null)[]>([]);
  const counterRef = useRef<HTMLSpanElement>(null);
  const centers = useRef<number[]>([]);
  const step = useRef(1);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const measure = () => {
      centers.current = cardRefs.current.map((c) => (c ? c.offsetLeft + c.offsetWidth / 2 : 0));
      step.current = centers.current.length > 1 ? centers.current[1] - centers.current[0] : 1;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, []);

  useFrame((f) => {
    if (prefersReducedMotion()) return;
    const c = centers.current;
    if (!c.length || !trackRef.current) return;
    const p = pinProgress(metrics.current.top, metrics.current.height, f.scrollY, f.vh);
    const t = easeInOutCubic(range(p, 0.04, 0.96));
    const focus = lerp(c[0], c[c.length - 1], t);
    const x = f.vw / 2 - focus;
    trackRef.current.style.transform = `translate3d(${x}px, 0, 0)`;
    let nearest = 0;
    let best = Infinity;
    cardRefs.current.forEach((el, i) => {
      if (!el) return;
      const d = (c[i] - focus) / step.current;
      const ad = Math.min(Math.abs(d), 2.5);
      if (Math.abs(d) < best) {
        best = Math.abs(d);
        nearest = i;
      }
      el.style.transform = `scale(${1 - ad * 0.12})`;
      el.style.opacity = String(1 - ad * 0.3);
      const art = artRefs.current[i];
      if (art) art.style.transform = `translate3d(${d * -14}%, 0, 0) scale(1.25)`;
    });
    if (counterRef.current) counterRef.current.textContent = `${String(nearest + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}`;
  });

  return (
    <section id="reel" ref={sectionRef} aria-labelledby="reel-title" className="relative h-[420svh] motion-reduce:h-auto">
      <div className="sticky top-0 flex h-svh flex-col justify-center overflow-hidden py-20 motion-reduce:relative motion-reduce:h-auto">
        <div className="mx-auto mb-6 flex w-full max-w-7xl items-end justify-between gap-4 px-4 sm:mb-10 sm:px-8">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// 03 · Highlights reel"}</p>
            <h2 id="reel-title" className="mt-3 max-w-2xl font-display text-2xl leading-tight sm:text-4xl">
              Your greatest hits, as compiled by six companies.
            </h2>
          </div>
          <span ref={counterRef} className="tnum hidden font-mono text-xs tracking-[0.25em] text-bone/60 sm:block motion-reduce:hidden">
            01 / {String(list.length).padStart(2, "0")}
          </span>
        </div>

        <div
          ref={trackRef}
          className="flex w-max gap-5 will-change-transform sm:gap-8 motion-reduce:mx-auto motion-reduce:grid motion-reduce:w-full motion-reduce:max-w-7xl motion-reduce:grid-cols-1 motion-reduce:px-4 sm:motion-reduce:grid-cols-2 lg:motion-reduce:grid-cols-4"
        >
          {list.map((c, i) => (
            <article
              key={c.kicker}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              className="relative flex h-[min(60svh,540px)] w-[min(78vw,400px)] shrink-0 origin-center flex-col overflow-hidden rounded-[28px] border border-bone/12 bg-void-2 will-change-transform motion-reduce:h-auto motion-reduce:w-full"
            >
              <div className="relative h-[46%] min-h-36 overflow-hidden border-b border-bone/10">
                <div
                  ref={(el) => {
                    artRefs.current[i] = el;
                  }}
                  className="absolute inset-0 flex items-center justify-center p-6 will-change-transform"
                  style={{ transform: "scale(1.25)" }}
                >
                  <Art kind={c.art} color={c.color} />
                </div>
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_40%,#111_100%)]" />
              </div>
              <div className="flex flex-1 flex-col justify-between gap-4 p-6">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.25em]" style={{ color: c.color }}>{c.kicker}</p>
                  <p className="mt-3 font-display text-4xl leading-none sm:text-5xl">
                    <span className="tnum">{c.stat}</span>
                    <span className="ml-2 align-baseline font-sans text-sm font-semibold text-bone/50">{c.unit}</span>
                  </p>
                  <p className="mt-3 text-sm text-bone/80">{c.line}</p>
                </div>
                <p className="text-sm leading-relaxed text-bone/50">{c.quip}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
