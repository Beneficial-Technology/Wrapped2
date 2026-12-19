"use client";

import { useRef, useSyncExternalStore } from "react";
import { clamp, easeOutCubic, pinProgress, prefersReducedMotion, range, useFrame, useSectionMetrics } from "@/lib/scroll";
import { PLATFORM_META, PLATFORMS, type PlatformId } from "@/lib/types";

type Pt = [number, number];
const LAYOUTS: Record<"wide" | "tall", { vb: [number, number]; pts: Pt[] }> = {
  wide: { vb: [1000, 560], pts: [[95, 420], [265, 150], [435, 390], [600, 130], [765, 380], [905, 160]] },
  tall: { vb: [400, 760], pts: [[80, 60], [310, 180], [90, 320], [310, 450], [90, 590], [300, 710]] },
};

function legPath(a: Pt, b: Pt, tall: boolean) {
  if (tall) {
    const my = (a[1] + b[1]) / 2;
    return `M${a[0]} ${a[1]} C${a[0]} ${my} ${b[0]} ${my} ${b[0]} ${b[1]}`;
  }
  const mx = (a[0] + b[0]) / 2;
  return `M${a[0]} ${a[1]} C${mx} ${a[1]} ${mx} ${b[1]} ${b[0]} ${b[1]}`;
}

const mq = "(max-width: 767px)";
const subscribeMq = (cb: () => void) => {
  const m = window.matchMedia(mq);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

const SUBTITLE: Record<PlatformId, string> = {
  spotify: "Audio telemetry",
  github: "Commit telemetry",
  strava: "Kinetic telemetry",
  maps: "Location telemetry",
  letterboxd: "Cinema telemetry",
  reading: "Literacy telemetry",
};

export function Trajectory({ hours }: { hours: Record<PlatformId, number> }) {
  const tall = useSyncExternalStore(subscribeMq, () => window.matchMedia(mq).matches, () => false);
  const layout = LAYOUTS[tall ? "tall" : "wide"];
  const { ref: sectionRef, metrics } = useSectionMetrics<HTMLElement>();
  const legRefs = useRef<(SVGPathElement | null)[]>([]);
  const nodeRefs = useRef<(SVGGElement | null)[]>([]);
  const riderRef = useRef<SVGGElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const legLabelRef = useRef<HTMLSpanElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const legs = PLATFORMS.length - 1;
  const total = PLATFORMS.reduce((s, p) => s + hours[p], 0);

  useFrame((f) => {
    const reduced = prefersReducedMotion();
    const p = reduced ? 1 : pinProgress(metrics.current.top, metrics.current.height, f.scrollY, f.vh);
    const draw = reduced ? 1 : range(p, 0.08, 0.88);
    const pos = draw * legs;

    legRefs.current.forEach((el, i) => {
      if (el) el.style.strokeDashoffset = String(1 - clamp(pos - i));
    });
    nodeRefs.current.forEach((el, i) => {
      if (!el) return;
      const lit = clamp((pos - (i - 1)) * 1.5);
      el.style.opacity = String(0.25 + 0.75 * lit);
      el.setAttribute("data-lit", lit >= 0.99 ? "1" : "0");
    });

    const leg = Math.min(legs - 1, Math.floor(pos));
    const path = legRefs.current[leg];
    if (path && riderRef.current) {
      const len = path.getTotalLength();
      const pt = path.getPointAtLength(len * clamp(pos - leg));
      riderRef.current.setAttribute("transform", `translate(${pt.x} ${pt.y})`);
      riderRef.current.style.opacity = draw > 0 && draw < 1 ? "1" : draw >= 1 ? "0.6" : "0";
    }
    if (legLabelRef.current) {
      const a = PLATFORM_META[PLATFORMS[leg]].name;
      const b = PLATFORM_META[PLATFORMS[leg + 1]].name;
      legLabelRef.current.textContent = draw >= 1 ? "ALL LEGS LOGGED" : `LEG ${String(leg + 1).padStart(2, "0")} · ${a} → ${b}`;
    }
    if (counterRef.current) {
      let acc = hours[PLATFORMS[0]] * clamp(draw * 40);
      for (let i = 1; i < PLATFORMS.length; i++) acc += hours[PLATFORMS[i]] * easeOutCubic(clamp(pos - (i - 1)));
      counterRef.current.textContent = Math.round(acc).toLocaleString("en-US");
    }
    if (headRef.current) {
      const r = easeOutCubic(range(p, 0, 0.12));
      headRef.current.style.opacity = String(reduced ? 1 : r);
      headRef.current.style.transform = `translate3d(0, ${(1 - r) * 24}px, 0)`;
    }
  });

  const [vw, vh] = layout.vb;
  return (
    <section id="trajectory" ref={sectionRef} aria-labelledby="trajectory-title" className="relative h-[320svh] motion-reduce:h-auto">
      <div className="sticky top-0 flex h-svh flex-col overflow-hidden px-4 pb-6 pt-20 sm:px-8 sm:pt-24 motion-reduce:relative motion-reduce:h-auto motion-reduce:py-24">
        <div ref={headRef} className="mx-auto w-full max-w-7xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// 02 · Trajectory"}</p>
          <h2 id="trajectory-title" className="mt-3 max-w-3xl font-display text-2xl leading-tight sm:text-4xl">
            Six apps. One flight path. Zero terms of service read.
          </h2>
        </div>

        <div className="relative mx-auto mt-4 flex min-h-0 w-full max-w-7xl flex-1 items-center justify-center">
          <svg viewBox={`0 0 ${vw} ${vh}`} className="h-full max-h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Path linking Spotify, GitHub, Strava, Maps, Letterboxd and Reading">
            <defs>
              <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="6" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <linearGradient id="traj" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#B4FF00" />
                <stop offset="0.5" stopColor="#00F0FF" />
                <stop offset="1" stopColor="#9D4EDD" />
              </linearGradient>
            </defs>

            {layout.pts.slice(0, -1).map((a, i) => (
              <path key={`bg${i}`} d={legPath(a, layout.pts[i + 1], tall)} fill="none" stroke="rgba(245,245,240,0.12)" strokeWidth="1" strokeDasharray="3 6" />
            ))}
            {layout.pts.slice(0, -1).map((a, i) => (
              <path
                key={`leg${i}`}
                ref={(el) => {
                  legRefs.current[i] = el;
                }}
                d={legPath(a, layout.pts[i + 1], tall)}
                pathLength={1}
                fill="none"
                stroke={PLATFORM_META[PLATFORMS[i + 1]].color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="1"
                style={{ strokeDashoffset: 1 }}
                filter="url(#glow)"
              />
            ))}

            {layout.pts.map(([x, y], i) => {
              const id = PLATFORMS[i];
              const meta = PLATFORM_META[id];
              const labelRight = tall ? x < vw / 2 : i % 2 === 0;
              const ly = tall ? y : i % 2 === 0 ? y + 44 : y - 52;
              return (
                <g
                  key={id}
                  ref={(el) => {
                    nodeRefs.current[i] = el;
                  }}
                  style={{ opacity: 0.25, transition: "opacity 200ms" }}
                >
                  <circle cx={x} cy={y} r="14" fill="#0A0A0A" stroke={meta.color} strokeWidth="1.5" />
                  <circle cx={x} cy={y} r="4" fill={meta.color} />
                  <text
                    x={tall ? (labelRight ? x + 26 : x - 26) : x}
                    y={ly}
                    textAnchor={tall ? (labelRight ? "start" : "end") : "middle"}
                    className="font-mono"
                    fontSize={tall ? 13 : 13}
                    letterSpacing="2"
                    fill={meta.color}
                  >
                    {meta.name.toUpperCase()}
                  </text>
                  <text
                    x={tall ? (labelRight ? x + 26 : x - 26) : x}
                    y={ly + 20}
                    textAnchor={tall ? (labelRight ? "start" : "end") : "middle"}
                    className="font-display"
                    fontSize={tall ? 17 : 20}
                    fill="#F5F5F0"
                  >
                    {Math.round(hours[id]).toLocaleString("en-US")}h
                  </text>
                  <text
                    x={tall ? (labelRight ? x + 26 : x - 26) : x}
                    y={ly + 36}
                    textAnchor={tall ? (labelRight ? "start" : "end") : "middle"}
                    className="font-mono"
                    fontSize="10"
                    letterSpacing="1.5"
                    fill="rgba(245,245,240,0.45)"
                  >
                    {SUBTITLE[id].toUpperCase()}
                  </text>
                </g>
              );
            })}

            <g ref={riderRef} style={{ opacity: 0 }}>
              <circle r="18" fill="rgba(180,255,0,0.15)" />
              <circle r="7" fill="#B4FF00" filter="url(#glow)" />
              <circle r="3" fill="#0A0A0A" />
            </g>
          </svg>
        </div>

        <div className="mx-auto flex w-full max-w-7xl flex-col gap-2 border-t border-bone/10 pt-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-bone/50">Hours voluntarily logged</p>
            <p className="font-display text-4xl text-acid sm:text-6xl">
              <span ref={counterRef} className="tnum">{Math.round(total).toLocaleString("en-US")}</span>
              <span className="ml-2 text-lg text-bone/50 sm:text-2xl">h</span>
            </p>
          </div>
          <span ref={legLabelRef} className="tnum font-mono text-[11px] uppercase tracking-[0.25em] text-bone/60">
            LEG 01 · Spotify → GitHub
          </span>
        </div>
      </div>
    </section>
  );
}
