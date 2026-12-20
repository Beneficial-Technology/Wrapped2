"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BRAND } from "@/lib/copy";
import { clamp, easeOutCubic, prefersReducedMotion, subscribe } from "@/lib/scroll";
import { PLATFORM_META, type PlatformId, type WrapSnapshot } from "@/lib/types";
import { ShareModal } from "./ShareModal";

const SLIDE_MS = 7000;
const SLIDE_COUNT = 7;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const n = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d });

/* --------------------------------- Pieces --------------------------------- */

function Counter({ value, active, decimals = 0, duration = 1400 }: { value: number; active: boolean; decimals?: number; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active || prefersReducedMotion()) {
      el.textContent = n(active ? value : 0, decimals);
      if (!active) return;
      return;
    }
    const start = performance.now();
    const unsub = subscribe(() => {
      const t = clamp((performance.now() - start) / duration);
      el.textContent = n(value * easeOutCubic(t), decimals);
      if (t >= 1) unsub();
    });
    return unsub;
  }, [value, active, decimals, duration]);
  return <span ref={ref} className="tnum">{n(value, decimals)}</span>;
}

function Waveform({ color }: { color: string }) {
  return (
    <div aria-hidden className="flex h-24 items-end gap-[3px]">
      {Array.from({ length: 36 }, (_, i) => (
        <span
          key={i}
          className="wave-bar block flex-1 rounded-full"
          style={{ background: color, height: `${Math.round(30 + 70 * Math.abs(Math.sin(i * 0.7)))}%`, animationDelay: `${(i % 9) * -0.12}s`, opacity: Math.round((0.5 + 0.5 * Math.abs(Math.cos(i * 0.3))) * 100) / 100 }}
        />
      ))}
    </div>
  );
}

function Heatmap({ calendar, color }: { calendar: number[]; color: string }) {
  const days = calendar.length ? calendar : Array(364).fill(0);
  const max = Math.max(1, ...days);
  const weeks = Math.ceil(days.length / 7);
  return (
    <svg viewBox={`0 0 ${weeks * 6} 42`} className="w-full" role="img" aria-label="Contribution heatmap for 2026">
      {days.map((v, i) => (
        <rect key={i} x={Math.floor(i / 7) * 6} y={(i % 7) * 6} width="5" height="5" rx="1" fill={v ? color : "rgba(245,245,240,0.08)"} opacity={v ? 0.25 + 0.75 * (v / max) : 1} />
      ))}
    </svg>
  );
}

function Ring({ value, goal, color, label, sub, active }: { value: number; goal: number; color: string; label: string; sub: string; active: boolean }) {
  const ref = useRef<SVGCircleElement>(null);
  const target = clamp(value / goal);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active || prefersReducedMotion()) {
      el.style.strokeDashoffset = String(1 - (active ? target : 0));
      return;
    }
    const start = performance.now();
    const unsub = subscribe(() => {
      const t = clamp((performance.now() - start) / 1600);
      el.style.strokeDashoffset = String(1 - target * easeOutCubic(t));
      if (t >= 1) unsub();
    });
    return unsub;
  }, [active, target]);
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90 sm:h-28 sm:w-28">
        <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(245,245,240,0.1)" strokeWidth="8" />
        <circle ref={ref} cx="50" cy="50" r="42" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ strokeDashoffset: 1 }} />
      </svg>
      <span className="font-display text-lg leading-none"><Counter value={value} active={active} /></span>
      <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/60">{label}</span>
      <span className="text-[11px] leading-tight text-bone/40">{sub}</span>
    </div>
  );
}

function Moment({ index, title, when, line, color, children }: { index: number; title: string; when: string; line: string; color: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.22em]">
        <span style={{ color }}>{`Moment ${String(index).padStart(2, "0")} / 05`}</span>
        <span className="text-bone/60">{when}</span>
      </div>
      <h2 className="mt-4 font-display text-[1.7rem] leading-[1.1] sm:text-3xl">{title}</h2>
      <p className="mt-3 text-base leading-snug text-bone/75">{line}</p>
      <div className="mt-6 flex min-h-0 flex-1 flex-col justify-center gap-5">{children}</div>
    </div>
  );
}

function Stat({ label, value, active, unit, color, decimals = 0 }: { label: string; value: number; active: boolean; unit?: string; color?: string; decimals?: number }) {
  return (
    <div>
      <p className="font-display text-5xl leading-none sm:text-6xl" style={{ color }}>
        <Counter value={value} active={active} decimals={decimals} />
        {unit && <span className="ml-2 font-sans text-base font-semibold text-bone/50">{unit}</span>}
      </p>
      <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.2em] text-bone/55">{label}</p>
    </div>
  );
}

function Missing({ what }: { what: string }) {
  return <p className="rounded-2xl border border-dashed border-bone/20 p-5 text-sm text-bone/60">No {what} connected. Either you value your privacy or you forgot. Either way, respect.</p>;
}

/* --------------------------------- Deck ---------------------------------- */

export interface StoryDeckProps {
  snapshot: WrapSnapshot;
  publicBase: string;
  onClose?: () => void;
  /** Full-viewport overlay (default) or inline. */
  inline?: boolean;
  /** "viewer" is someone looking at another person's shared wrap: lead with making their own. */
  audience?: "owner" | "viewer";
}

export function StoryDeck({ snapshot: s, publicBase, onClose, inline = false, audience = "owner" }: StoryDeckProps) {
  const viewer = audience === "viewer";
  const p = s.platforms;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const barRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const elapsed = useRef(0);
  const holdTimer = useRef<number | null>(null);
  const held = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const last = SLIDE_COUNT - 1;
  const go = useCallback((i: number) => {
    elapsed.current = 0;
    setIndex(Math.max(0, Math.min(SLIDE_COUNT - 1, i)));
  }, []);

  const peakMonth = useMemo(() => {
    const cal = p.github?.calendar ?? [];
    if (!cal.length) return null;
    const sums = Array(12).fill(0);
    cal.forEach((v, i) => (sums[Math.min(11, Math.floor((i / cal.length) * 12))] += v));
    return MONTHS[sums.indexOf(Math.max(...sums))];
  }, [p.github]);

  const slides = useMemo(() => {
    const has = (k: PlatformId) => !!p[k];
    return [
      /* 0 · Title */
      (active: boolean) => (
        <div className="flex h-full flex-col justify-between">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// The Meta Recap · 2026"}</p>
          <div>
            <p className="whitespace-nowrap font-display text-[min(calc((100vw-40px)/4.7),90px)] leading-[0.9] text-bone">2026</p>
            <h1 className="mt-4 font-display text-2xl leading-tight sm:text-3xl">
              WRAPPED<span className="text-acid">²</span> — The Meta Recap
            </h1>
            <p className="mt-4 text-base leading-snug text-bone/75">
              Six apps each made you a slideshow. This is the slideshow of the slideshows, compiled for {s.displayName}.
            </p>
          </div>
          <div className="flex items-end justify-between border-t border-bone/10 pt-4">
            <div>
              <p className="font-display text-4xl text-acid"><Counter value={s.totalHours} active={active} /></p>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/55">hours of volunteered data</p>
            </div>
            <p className="text-right font-mono text-[10px] uppercase tracking-[0.2em] text-bone/55">Tap to begin<br />the briefing →</p>
          </div>
        </div>
      ),
      /* 1 · Audio */
      (active: boolean) => (
        <Moment index={1} title="The year had a soundtrack" when="Jan – Dec 2026" line="A streaming service now knows your emotional arc better than your therapist. Audio telemetry confirmed." color={PLATFORM_META.spotify.color}>
          {has("spotify") ? (
            <>
              <Stat label={p.spotify!.estimated ? "minutes streamed (estimated)" : "minutes streamed"} value={p.spotify!.minutes} active={active} color={PLATFORM_META.spotify.color} />
              <Waveform color={PLATFORM_META.spotify.color} />
              <dl className="grid grid-cols-1 gap-3 text-sm">
                {[["Top artist", p.spotify!.topArtist], ["Top track", p.spotify!.topTrack], ["Top genre", p.spotify!.topGenre]].map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-4 border-b border-bone/10 pb-2">
                    <dt className="shrink-0 font-mono text-[10px] uppercase tracking-[0.2em] text-bone/50">{k}</dt>
                    <dd className="truncate text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          ) : <Missing what="music" />}
        </Moment>
      ),
      /* 2 · Commits */
      (active: boolean) => (
        <Moment index={2} title="Commit to something" when={peakMonth ? `Peak: ${peakMonth}` : "Jan – Dec 2026"} line="You committed more to version control than to most plans. The squares are green. The squares are proud." color={PLATFORM_META.github.color}>
          {has("github") ? (
            <>
              <Stat label="contributions" value={p.github!.contributions} active={active} color={PLATFORM_META.github.color} />
              <Heatmap calendar={p.github!.calendar} color={PLATFORM_META.github.color} />
              <div className="grid grid-cols-3 gap-3 text-center">
                {[[p.github!.longestStreak, "day streak"], [p.github!.prs, "pull requests"], [p.github!.repos, "repos"]].map(([v, k]) => (
                  <div key={k as string} className="rounded-2xl border border-bone/10 p-3">
                    <p className="font-display text-xl"><Counter value={v as number} active={active} /></p>
                    <p className="mt-1 font-mono text-[9px] uppercase tracking-[0.15em] text-bone/50">{k}</p>
                  </div>
                ))}
              </div>
              <p className="text-sm text-bone/60">Mostly {p.github!.topLanguage}. Somewhere, a recruiter felt something.</p>
            </>
          ) : <Missing what="code" />}
        </Moment>
      ),
      /* 3 · Movement */
      (active: boolean) => (
        <Moment index={3} title="Movement, logged" when="Every kilometre, apparently" line="Your legs and your phone both kept records. Neither was asked. Both were extremely thorough." color={PLATFORM_META.strava.color}>
          {has("strava") || has("maps") ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                <Ring value={p.strava?.distanceKm ?? 0} goal={2000} color={PLATFORM_META.strava.color} label="km moved" sub="of a goal we made up" active={active} />
                <Ring value={p.strava?.activities ?? 0} goal={365} color={PLATFORM_META.letterboxd.color} label="sessions" sub="of one per day" active={active} />
                <Ring value={p.maps?.cities ?? 0} goal={30} color={PLATFORM_META.maps.color} label="cities" sub="of an arbitrary 30" active={active} />
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {p.strava && <p className="rounded-2xl border border-bone/10 p-4"><span className="block font-display text-xl"><Counter value={p.strava.elevationM} active={active} /> m</span><span className="text-bone/55">climbed, mostly {p.strava.topSport.toLowerCase()}</span></p>}
                {p.maps && <p className="rounded-2xl border border-bone/10 p-4"><span className="block font-display text-xl"><Counter value={p.maps.distanceKm} active={active} /> km</span><span className="text-bone/55">tracked across {p.maps.countries} countries</span></p>}
              </div>
            </>
          ) : <Missing what="movement" />}
        </Moment>
      ),
      /* 4 · Culture */
      (active: boolean) => (
        <Moment index={4} title="Other people's stories" when="Evenings, mostly" line="You watched films, read books, rated both, and now the ratings have been turned into this slide." color={PLATFORM_META.letterboxd.color}>
          <div className="grid grid-cols-1 gap-4">
            {p.letterboxd ? (
              <div className="rounded-3xl border border-violet/40 bg-violet/10 p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-violet">Letterboxd</p>
                <p className="mt-2 font-display text-4xl"><Counter value={p.letterboxd.films} active={active} /><span className="ml-2 font-sans text-sm text-bone/50">films</span></p>
                <p className="mt-2 text-sm text-bone/75">Highest rated: <strong className="text-bone">{p.letterboxd.topFilm}</strong></p>
                <p className="text-xs text-bone/50">Average {p.letterboxd.avgRating.toFixed(1)}★. A generous critic.</p>
              </div>
            ) : <Missing what="film diary" />}
            {p.reading ? (
              <div className="rounded-3xl border border-bone/20 bg-bone/[0.04] p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/70">Reading</p>
                <p className="mt-2 font-display text-4xl">
                  <Counter value={p.reading.books || p.reading.articles} active={active} />
                  <span className="ml-2 font-sans text-sm text-bone/50">{p.reading.books ? "books" : "articles"}</span>
                </p>
                <p className="mt-2 text-sm text-bone/75">Standout: <strong className="text-bone">{p.reading.topBook}</strong></p>
                <p className="text-xs text-bone/50">{p.reading.pages ? `${n(p.reading.pages)} pages. The original offline activity, now with a dashboard.` : "The original offline activity, now with a dashboard."}</p>
              </div>
            ) : <Missing what="reading list" />}
          </div>
        </Moment>
      ),
      /* 5 · Meta insights */
      () => (
        <Moment index={5} title="Surveillance consensus" when="Cross-platform · 2026" line="We cross-referenced every app so you would not have to. You are welcome, probably." color={PLATFORM_META.github.color}>
          <ol className="flex flex-col gap-3">
            {s.insights.map((ins, i) => (
              <li key={ins.id} className="rounded-2xl border border-bone/12 bg-void-3 p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-cyan">{`0${i + 1} · ${ins.title}`}</p>
                  <p className="shrink-0 font-display text-lg text-acid">{ins.stat}</p>
                </div>
                <p className="mt-2 text-sm leading-snug text-bone/80">{ins.body}</p>
              </li>
            ))}
          </ol>
        </Moment>
      ),
      /* 6 · Closing / Super Card */
      () => (
        <div className="flex h-full flex-col">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// Closing transmission"}</p>
          <div className="relative mt-4 overflow-hidden rounded-[26px] border border-acid/40 bg-[linear-gradient(160deg,#151a0a_0%,#0A0A0A_55%,#071416_100%)] p-5">
            <div className="flex items-start justify-between gap-3">
              <p className="font-display text-xl leading-none">WRAPPED<span className="text-acid">²</span><span className="text-bone/40"> {"// 2026"}</span></p>
              <ProofSeal verified={s.proof.verified} demo={s.isDemo} />
            </div>
            <p className="mt-4 font-display text-2xl leading-tight text-acid">{s.persona.name}</p>
            <p className="mt-1 text-sm text-bone/70">{s.persona.tagline}</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(Object.keys(PLATFORM_META) as PlatformId[]).map((k) => (
                <div key={k} className="rounded-xl border border-bone/10 px-2 py-2">
                  <p className="truncate font-mono text-[9px] uppercase tracking-[0.15em]" style={{ color: PLATFORM_META[k].color }}>{PLATFORM_META[k].name}</p>
                  <p className="font-display text-sm">{s.hoursByPlatform[k] ? `${n(s.hoursByPlatform[k])}h` : "--"}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-bone/10 pt-3 font-mono text-[9px] uppercase tracking-[0.18em] text-bone/50">
              <span className="tnum">{n(s.totalHours)} h total</span>
              <a href={BRAND.bylineUrl} target="_blank" rel="noopener noreferrer" className="hover:text-acid">{BRAND.byline}</a>
            </div>
          </div>
          <div className="mt-5 flex flex-1 flex-col justify-end gap-4">
            <h2 className="font-display text-xl leading-snug">Thank you for tolerating another 2026 recap.</h2>
            <p className="text-base text-bone/70">Now go make your own. Every app is going to make one anyway.</p>
            <div className="flex flex-wrap gap-3">
              {viewer && (
                <Link href="/" onClick={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()} className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-acid px-5 text-sm font-semibold text-void">
                  Make your own WRAPPED² →
                </Link>
              )}
              <button type="button" onClick={(e) => { e.stopPropagation(); setShareOpen(true); }} className={viewer ? "min-h-12 flex-1 rounded-full border border-bone/25 px-5 text-sm" : "min-h-12 flex-1 rounded-full bg-acid px-5 text-sm font-semibold text-void"}>
                {viewer ? "Share this wrap" : "Share this marketing asset"}
              </button>
              <button type="button" onClick={(e) => { e.stopPropagation(); go(0); }} className="min-h-12 rounded-full border border-bone/25 px-5 text-sm">
                Replay
              </button>
            </div>
          </div>
        </div>
      ),
    ];
  }, [s, p, peakMonth, go, viewer]);


  // Progress bars: arithmetic on the global loop, writing widths directly.
  useEffect(() => {
    const reduced = prefersReducedMotion();
    let prev = performance.now();
    return subscribe(() => {
      const now = performance.now();
      const dt = now - prev;
      prev = now;
      const running = !paused && !shareOpen && index < last && !reduced;
      if (running) elapsed.current += dt;
      const t = index === last ? 1 : reduced ? 0 : clamp(elapsed.current / SLIDE_MS);
      barRefs.current.forEach((el, i) => {
        if (el) el.style.transform = `scaleX(${i < index ? 1 : i === index ? t : 0})`;
      });
      if (running && elapsed.current >= SLIDE_MS) go(index + 1);
    });
  }, [index, paused, shareOpen, last, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (shareOpen) return;
      if (e.key === "ArrowRight") go(index + 1);
      else if (e.key === "ArrowLeft") go(index - 1);
      else if (e.key === " " || e.key === "k") {
        e.preventDefault();
        setPaused((v) => !v);
      } else if (e.key === "Escape" && onClose) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go, onClose, shareOpen]);

  useEffect(() => {
    if (inline) return;
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prevOverflow;
    };
  }, [inline]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("button,a,input,textarea")) return;
    touchStart.current = { x: e.clientX, y: e.clientY };
    held.current = false;
    holdTimer.current = window.setTimeout(() => {
      held.current = true;
      setPaused(true);
    }, 220);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (holdTimer.current) window.clearTimeout(holdTimer.current);
    const start = touchStart.current;
    touchStart.current = null;
    if (!start) return;
    if (held.current) {
      setPaused(false);
      return;
    }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return go(index + (dx < 0 ? 1 : -1));
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    go(index + (e.clientX - rect.left < rect.width * 0.3 ? -1 : 1));
  };

  return (
    <div
      className={inline ? "relative flex w-full justify-center" : "fixed inset-0 z-[60] flex items-center justify-center bg-void/95 backdrop-blur-xl"}
      role="dialog"
      aria-modal={!inline}
      aria-label="WRAPPED² 2026 story"
    >
      <div
        className="relative flex h-[100svh] w-full max-w-[480px] select-none flex-col overflow-hidden bg-void sm:h-[min(92svh,880px)] sm:rounded-[32px] sm:border sm:border-bone/12"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => holdTimer.current && window.clearTimeout(holdTimer.current)}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -right-1/3 -top-1/4 h-[70%] w-[110%] rounded-full bg-[radial-gradient(circle,rgba(180,255,0,0.12),transparent_60%)]" />
          <div className="absolute -bottom-1/4 -left-1/3 h-[60%] w-[100%] rounded-full bg-[radial-gradient(circle,rgba(0,240,255,0.10),transparent_60%)]" />
        </div>

        <div className="relative z-10 flex gap-1.5 px-4 pt-4">
          {slides.map((_, i) => (
            <span key={i} className="h-[3px] flex-1 overflow-hidden rounded-full bg-bone/15">
              <span ref={(el) => { barRefs.current[i] = el; }} className="block h-full w-full origin-left bg-bone" style={{ transform: "scaleX(0)" }} />
            </span>
          ))}
        </div>
        <div className="relative z-10 flex items-center justify-between px-4 pt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-bone/55">
          <span>{s.isDemo ? "Demo data" : s.proof.verified ? "Proofable verified" : "Unverified"}</span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setPaused((v) => !v)} className="rounded-full px-3 py-2 hover:text-bone" aria-label={paused ? "Play" : "Pause"}>
              {paused ? "▶ Play" : "❚❚ Pause"}
            </button>
            {onClose && (
              <button type="button" onClick={onClose} className="rounded-full px-3 py-2 hover:text-bone" aria-label="Close story">
                ✕
              </button>
            )}
          </div>
        </div>

        <div key={index} className="rise relative z-10 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-4 sm:px-7" aria-live="polite">
          {slides[index](true)}
        </div>

        {viewer && (
          <Link
            href="/"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="relative z-10 mx-5 mb-3 flex min-h-11 items-center justify-between rounded-full border border-acid/40 bg-acid/10 px-4 text-sm text-bone hover:bg-acid/20"
          >
            <span>Get your own Meta-Wrapped</span>
            <span className="font-mono text-[11px] uppercase tracking-[0.15em] text-acid">{BRAND.domain} →</span>
          </Link>
        )}
        <div className="relative z-10 flex items-center justify-between px-5 pb-4 font-mono text-[10px] uppercase tracking-[0.2em] text-bone/40">
          <span className="tnum">{String(index + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}</span>
          <span className="hidden sm:inline">← → to navigate · space to pause</span>
          <span className="sm:hidden">Tap · swipe · hold</span>
        </div>
      </div>

      {shareOpen && <ShareModal snapshot={s} publicBase={publicBase} onClose={() => setShareOpen(false)} />}
    </div>
  );
}

function ProofSeal({ verified, demo }: { verified: boolean; demo: boolean }) {
  const color = verified ? "#00F0FF" : "rgba(245,245,240,0.45)";
  return (
    <div className="flex shrink-0 items-center gap-2" title={verified ? "Verified by Proofable.me" : "Not verified"}>
      <svg viewBox="0 0 40 40" className="h-9 w-9">
        <circle cx="20" cy="20" r="18" fill="none" stroke={color} strokeWidth="1.2" strokeDasharray="2 3" />
        <circle cx="20" cy="20" r="13" fill="none" stroke={color} strokeWidth="1.2" />
        {verified ? <path d="M14 20.5l4 4 8-9" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" /> : <path d="M15 20h10" stroke={color} strokeWidth="2" />}
      </svg>
      <span className="font-mono text-[8px] uppercase leading-tight tracking-[0.15em]" style={{ color }}>
        {verified ? <>Proofable<br />verified</> : demo ? <>Demo<br />unsealed</> : <>Not<br />sealed</>}
      </span>
    </div>
  );
}
