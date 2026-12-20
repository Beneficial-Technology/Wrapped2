"use client";

import { useEffect, useRef } from "react";
import { DemoButton, PrimaryCta } from "@/components/AuthButtons";
import { BRAND, COPY } from "@/lib/copy";
import {
  clamp,
  easeOutCubic,
  lerp,
  pinProgress,
  prefersReducedMotion,
  range,
  useFrame,
  useSectionMetrics,
  type Frame,
} from "@/lib/scroll";
import { useFitText } from "@/lib/useFitText";

export interface HeroProps {
  signedIn: boolean;
  syncedCount: number;
  proofStatus: "verified" | "demo" | "standby";
}

const YEAR_START = Date.UTC(2026, 0, 1);
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

function yearClock(now: number) {
  const s = Math.max(0, Math.floor((now - YEAR_START) / 1000));
  const d = Math.floor(s / 86400);
  return `T+${pad(d, 3)}d ${pad(Math.floor((s % 86400) / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

interface Particle { x: number; y: number; a: number; r: number; s: number }

export function Hero({ signedIn, syncedCount, proofStatus }: HeroProps) {
  const { ref: sectionRef, metrics } = useSectionMetrics<HTMLElement>();
  const { containerRef, textRef } = useFitText<HTMLDivElement, HTMLSpanElement>({ max: 520 });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const kickerRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const meterRef = useRef<HTMLSpanElement>(null);
  const particles = useRef<Particle[]>([]);
  const lastSecond = useRef(-1);
  const reduced = useRef(false);
  const veilDone = useRef(false);

  // Canvas setup (size + particles). Re-run on resize only.
  useEffect(() => {
    reduced.current = prefersReducedMotion();
    const canvas = canvasRef.current;
    if (!canvas || reduced.current) return;
    const setup = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.min(2200, Math.round((w * h) / 520));
      particles.current = Array.from({ length: count }, () => ({
        x: Math.random(),
        y: Math.random(),
        a: Math.random() * Math.PI * 2,
        r: Math.random() < 0.08 ? 2 : 1,
        s: 0.4 + Math.random() * 1.6,
      }));
    };
    setup();
    window.addEventListener("resize", setup);
    return () => window.removeEventListener("resize", setup);
  }, []);

  const render = (f: Frame) => {
    const p = reduced.current ? 1 : pinProgress(metrics.current.top, metrics.current.height, f.scrollY, f.vh);

    // Live telemetry (once per second, textContent only).
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    if (sec !== lastSecond.current && clockRef.current) {
      lastSecond.current = sec;
      clockRef.current.textContent = yearClock(now);
    }
    if (meterRef.current) meterRef.current.textContent = `${pad(Math.round(p * 100), 3)}%`;

    // Veil: particles disperse and fade over the first third.
    const clear = easeOutCubic(range(p, 0, 0.32));
    const canvas = canvasRef.current;
    if (canvas) {
      if (clear >= 0.999 || reduced.current) {
        if (!veilDone.current) {
          canvas.style.visibility = "hidden";
          veilDone.current = true;
        }
      } else {
        if (veilDone.current) {
          canvas.style.visibility = "visible";
          veilDone.current = false;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          if (canvas.style.backgroundColor !== "transparent") canvas.style.backgroundColor = "transparent";
          const w = f.vw;
          const h = f.vh;
          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = `rgba(10,10,10,${0.5 * (1 - clear)})`;
          ctx.fillRect(0, 0, w, h);
          const spread = clear * Math.max(w, h) * 0.6;
          const t = f.time;
          for (const pt of particles.current) {
            const flicker = 0.35 + 0.65 * Math.abs(Math.sin(t * 6 * pt.s + pt.a * 10));
            const alpha = flicker * (1 - clear) * 0.85;
            if (alpha < 0.02) continue;
            const x = pt.x * w + Math.cos(pt.a) * spread * pt.s;
            const y = pt.y * h + Math.sin(pt.a) * spread * pt.s;
            ctx.fillStyle = pt.r > 1 ? `rgba(180,255,0,${alpha})` : `rgba(245,245,240,${alpha * 0.7})`;
            ctx.fillRect(x, y, pt.r, pt.r);
          }
          // scanlines
          ctx.fillStyle = `rgba(245,245,240,${0.025 * (1 - clear)})`;
          const offset = (t * 40) % 4;
          for (let y = offset; y < h; y += 4) ctx.fillRect(0, y, w, 1);
        }
      }
    }

    if (cueRef.current) {
      const o = 1 - range(p, 0, 0.1);
      cueRef.current.style.opacity = String(o);
      cueRef.current.style.transform = `translate3d(-50%, ${lerp(0, 24, 1 - o)}px, 0)`;
    }

    // Parallax layers. Each moves at a different rate.
    if (glowRef.current) {
      glowRef.current.style.transform = `translate3d(0, ${-p * 18}vh, 0) scale(${1 + p * 0.35})`;
      glowRef.current.style.opacity = String(lerp(0.4, 1, range(p, 0, 0.4)));
    }
    if (gridRef.current) {
      gridRef.current.style.transform = `perspective(900px) rotateX(${lerp(62, 48, p)}deg) translate3d(0, ${-p * 30}vh, 0)`;
      gridRef.current.style.opacity = String(range(p, 0.04, 0.3) * (1 - range(p, 0.85, 1) * 0.5));
    }
    if (titleRef.current) {
      const enter = easeOutCubic(range(p, 0, 0.34));
      const exit = range(p, 0.78, 1);
      titleRef.current.style.opacity = String(lerp(0.85, 1, enter) * (1 - exit * 0.6));
      titleRef.current.style.transform = `translate3d(0, ${lerp(4, 0, enter) - exit * 14}vh, 0) scale(1)`;
    }
    const reveal = easeOutCubic(range(p, 0.24, 0.42));
    if (kickerRef.current) {
      kickerRef.current.style.opacity = String(reveal);
      kickerRef.current.style.transform = `translate3d(0, ${lerp(28, 0, reveal)}px, 0)`;
    }
    if (ctaRef.current) {
      const r2 = easeOutCubic(range(p, 0.3, 0.48));
      ctaRef.current.style.opacity = String(r2);
      ctaRef.current.style.transform = `translate3d(0, ${lerp(32, 0, r2)}px, 0)`;
      ctaRef.current.style.pointerEvents = r2 > 0.5 ? "auto" : "none";
    }
    if (hudRef.current) {
      const inset = lerp(9, 0, easeOutCubic(range(p, 0, 0.4)));
      hudRef.current.style.setProperty("--inset", `${inset}vmin`);
      hudRef.current.style.opacity = String(clamp(0.35 + range(p, 0, 0.3)));
    }
  };

  useFrame(render);

  const proofLabel = proofStatus === "verified" ? "VERIFIED" : proofStatus === "demo" ? "DEMO" : "STANDBY";

  return (
    <section
      ref={sectionRef}
      aria-label="WRAPPED² introduction"
      className="relative h-[380svh] motion-reduce:h-auto"
    >
      <div className="grain sticky top-0 h-svh overflow-hidden motion-reduce:relative motion-reduce:h-auto motion-reduce:min-h-svh motion-reduce:py-32">
        {/* L0 ambient glow */}
        <div ref={glowRef} aria-hidden className="pointer-events-none absolute inset-0 will-change-transform">
          <div className="absolute left-1/2 top-[38%] h-[90vmin] w-[90vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(180,255,0,0.18),transparent_62%)]" />
          <div className="absolute left-[12%] top-[70%] h-[60vmin] w-[60vmin] rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.12),transparent_65%)]" />
          <div className="absolute right-[6%] top-[12%] h-[50vmin] w-[50vmin] rounded-full bg-[radial-gradient(circle,rgba(157,78,221,0.12),transparent_65%)]" />
        </div>

        {/* L1 data grid */}
        <div
          ref={gridRef}
          aria-hidden
          className="data-grid pointer-events-none absolute -inset-x-1/4 bottom-[-40%] top-[30%] origin-bottom will-change-transform"
        />

        {/* L2 title + copy */}
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 sm:px-8">
          <div ref={containerRef} className="w-full max-w-[1800px]">
            <div ref={titleRef} className="will-change-transform motion-safe:opacity-85 motion-safe:[transform:translate3d(0,4vh,0)]">
              <h1 className="sr-only">WRAPPED² · The Meta-Wrapped</h1>
              <span
                ref={textRef}
                aria-hidden
                className="mx-auto block w-max whitespace-nowrap font-display leading-[0.9] tracking-[-0.02em] text-bone"
                style={{ fontSize: "16vw" }}
              >
                WRAPPED<span className="align-super text-[0.45em] text-acid">²</span>
              </span>
            </div>
          </div>

          <p ref={kickerRef} className="motion-safe:opacity-0 mt-6 max-w-2xl text-balance text-center text-lg leading-snug text-bone/85 sm:mt-10 sm:text-2xl">
            {COPY.kicker}
            <span className="mt-3 block font-mono text-xs uppercase tracking-[0.24em] text-bone/50">
              <a href={BRAND.bylineUrl} target="_blank" rel="noopener noreferrer" className="hover:text-acid">
                {BRAND.byline}
              </a>
            </span>
          </p>

          <div ref={ctaRef} className="motion-safe:pointer-events-none motion-safe:opacity-0 mt-8 flex flex-col items-center gap-5 sm:mt-10">
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <PrimaryCta signedIn={signedIn} />
              <DemoButton />
            </div>
            <p className="max-w-md text-center text-xs leading-relaxed text-bone/50">
              <span className="mr-2 inline-block h-1.5 w-1.5 translate-y-[-1px] rounded-full bg-cyan align-middle" />
              {COPY.proofable}
            </p>
          </div>
        </div>

        {/* L3 HUD */}
        <div
          ref={hudRef}
          aria-hidden
          className="pointer-events-none absolute inset-0 z-20 font-mono text-[10px] uppercase tracking-[0.2em] text-bone/60 sm:text-[11px]"
          style={{ ["--inset" as string]: "0vmin" }}
        >
          <div className="absolute flex flex-col gap-1" style={{ left: "calc(16px + var(--inset))", top: "calc(72px + var(--inset))" }}>
            <Bracket corner="tl" />
            <span className="mt-2 text-acid">Telemetry</span>
            <span ref={clockRef} className="tnum text-bone">T+000d 00:00:00</span>
          </div>
          <div className="absolute flex flex-col items-end gap-1 text-right" style={{ right: "calc(16px + var(--inset))", top: "calc(72px + var(--inset))" }}>
            <Bracket corner="tr" />
            <span className="mt-2">Platforms synced</span>
            <span className="tnum text-bone">{pad(syncedCount)}/06</span>
          </div>
          <div className="absolute flex flex-col gap-1" style={{ left: "calc(16px + var(--inset))", bottom: "calc(16px + var(--inset))" }}>
            <span>Proofable</span>
            <span className={proofStatus === "verified" ? "text-cyan" : "text-bone"}>{proofLabel}</span>
            <Bracket corner="bl" />
          </div>
          <div className="absolute flex flex-col items-end gap-1 text-right" style={{ right: "calc(16px + var(--inset))", bottom: "calc(16px + var(--inset))" }}>
            <span>Marketing cleared</span>
            <span ref={meterRef} className="tnum text-bone">000%</span>
            <Bracket corner="br" />
          </div>
        </div>

        {/* L4 static veil */}
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-30 h-full w-full bg-void/50 motion-reduce:hidden" />
        <div
          ref={cueRef}
          className="pointer-events-none absolute bottom-[12svh] left-1/2 z-40 flex flex-col items-center gap-3 text-center motion-reduce:hidden"
          style={{ transform: "translate3d(-50%, 0, 0)" }}
        >
          <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.3em] text-bone">{COPY.scrollCue}</span>
          <span className="block h-10 w-px bg-gradient-to-b from-acid to-transparent" />
        </div>
      </div>
    </section>
  );
}

function Bracket({ corner }: { corner: "tl" | "tr" | "bl" | "br" }) {
  const rot = { tl: 0, tr: 90, br: 180, bl: 270 }[corner];
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" style={{ transform: `rotate(${rot}deg)` }} className="text-acid">
      <path d="M1 27V1h26" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
