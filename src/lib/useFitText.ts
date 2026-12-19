"use client";

import { useEffect, useRef } from "react";

/**
 * Sizes a single line of text to fill its container edge to edge.
 * Measures the text at a reference size via offsetWidth, then scales font-size linearly.
 */
export function useFitText<C extends HTMLElement, T extends HTMLElement>(opts: { max?: number; min?: number } = {}) {
  const containerRef = useRef<C>(null);
  const textRef = useRef<T>(null);
  const { max = 900, min = 24 } = opts;

  useEffect(() => {
    const container = containerRef.current;
    const text = textRef.current;
    if (!container || !text) return;
    const fit = () => {
      const REF = 100;
      text.style.fontSize = `${REF}px`;
      const w = text.offsetWidth;
      const avail = container.clientWidth;
      if (!w || !avail) return;
      const size = Math.max(min, Math.min(max, (avail / w) * REF));
      text.style.fontSize = `${size}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(container);
    document.fonts?.ready.then(fit).catch(() => {});
    return () => ro.disconnect();
  }, [max, min]);

  return { containerRef, textRef };
}
