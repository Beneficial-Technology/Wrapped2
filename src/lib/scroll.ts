"use client";

import Lenis from "lenis";
import { useEffect, useRef } from "react";

/* ---------------------------------------------------------------------------
 * ONE global requestAnimationFrame loop. Lenis (when enabled) is ticked from it,
 * then every subscriber receives the same frame. Subscribers write straight to
 * DOM refs; nothing here touches React state.
 * ------------------------------------------------------------------------- */

export interface Frame {
  scrollY: number;
  vw: number;
  vh: number;
  time: number;
  dt: number;
  velocity: number;
}

type Subscriber = (f: Frame) => void;

const subs = new Set<Subscriber>();
let rafId = 0;
let last = 0;
let lenis: Lenis | null = null;
let lenisRefs = 0;
const frame: Frame = { scrollY: 0, vw: 0, vh: 0, time: 0, dt: 0, velocity: 0 };

function tick(t: number) {
  frame.dt = last ? Math.min((t - last) / 1000, 0.1) : 0;
  last = t;
  frame.time = t / 1000;
  if (lenis) {
    lenis.raf(t);
    frame.scrollY = lenis.scroll;
    frame.velocity = lenis.velocity;
  } else {
    const y = window.scrollY;
    frame.velocity = frame.dt ? (y - frame.scrollY) / frame.dt / 60 : 0;
    frame.scrollY = y;
  }
  frame.vw = window.innerWidth;
  frame.vh = window.innerHeight;
  for (const fn of subs) fn(frame);
  rafId = subs.size || lenis ? requestAnimationFrame(tick) : 0;
}

function ensureLoop() {
  if (!rafId && typeof window !== "undefined") {
    last = 0;
    rafId = requestAnimationFrame(tick);
  }
}

export function subscribe(fn: Subscriber): () => void {
  subs.add(fn);
  ensureLoop();
  return () => {
    subs.delete(fn);
  };
}

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Ref-counted Lenis. Skipped entirely under prefers-reduced-motion. */
export function enableSmoothScroll(): () => void {
  if (prefersReducedMotion()) return () => {};
  lenisRefs++;
  if (!lenis) {
    lenis = new Lenis({ autoRaf: false, lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    ensureLoop();
  }
  return () => {
    lenisRefs--;
    if (lenisRefs <= 0 && lenis) {
      lenis.destroy();
      lenis = null;
    }
  };
}

export function scrollToTarget(target: string | HTMLElement) {
  if (lenis) lenis.scrollTo(target, { duration: 1.6 });
  else {
    const el = typeof target === "string" ? document.querySelector(target) : target;
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }
}

/** Subscribe for the lifetime of a component. The latest callback is always used. */
export function useFrame(fn: Subscriber, enabled = true) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (!enabled) return;
    return subscribe((f) => ref.current(f));
  }, [enabled]);
}

/* --------------------------------- Math ---------------------------------- */

export const clamp = (v: number, min = 0, max = 1) => (v < min ? min : v > max ? max : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Map v from [inMin, inMax] onto [0, 1], clamped. */
export const range = (v: number, inMin: number, inMax: number) => clamp((v - inMin) / (inMax - inMin || 1));
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Damp toward a target independent of frame rate. */
export const damp = (a: number, b: number, lambda: number, dt: number) => lerp(a, b, 1 - Math.exp(-lambda * dt));

/**
 * Progress of a pinned section: 0 when its top meets the viewport top,
 * 1 when its bottom meets the viewport bottom.
 */
export const pinProgress = (top: number, height: number, scrollY: number, vh: number) =>
  clamp((scrollY - top) / Math.max(height - vh, 1));

/** Cache an element's document offset; re-measured on resize, not per frame. */
export function useSectionMetrics<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const metrics = useRef({ top: 0, height: 1 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      metrics.current = { top: r.top + window.scrollY, height: r.height };
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(document.body);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);
  return { ref, metrics };
}
