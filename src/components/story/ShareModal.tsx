"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BRAND, COPY, shareUrl } from "@/lib/copy";
import type { WrapSnapshot } from "@/lib/types";

const RATIOS = [
  { id: "story", label: "9:16 Story", aspect: "aspect-[9/16]", w: 1080, h: 1920 },
  { id: "square", label: "1:1 Square", aspect: "aspect-square", w: 1080, h: 1080 },
  { id: "wide", label: "16:9 Wide", aspect: "aspect-video", w: 1600, h: 900 },
] as const;
type RatioId = (typeof RATIOS)[number]["id"];

const noop = () => () => {};

export function ShareModal({ snapshot, publicBase, onClose }: { snapshot: WrapSnapshot; publicBase: string; onClose: () => void }) {
  const [ratio, setRatio] = useState<RatioId>("story");
  const [caption, setCaption] = useState<string>(COPY.defaultCaption);
  const [toast, setToast] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<RatioId | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const canWebShare = useSyncExternalStore(noop, () => typeof navigator !== "undefined" && !!navigator.share, () => false);

  const link = shareUrl(snapshot.slug, publicBase);
  const imgSrc = `/api/og?slug=${encodeURIComponent(snapshot.slug)}&ratio=${ratio}`;
  const fullText = `${caption}\n${link}`;
  // X auto-links bare domains and may build the preview card from any of them, so keep the wrap URL the only link.
  const xText = caption
    .replace(/\s*(?:at|on)\s+(?:https?:\/\/)?(?:www\.)?wrapped2\.quest\b\/?/gi, " at the link below")
    .replace(/\bBeneficial\.Technology\b/g, "Beneficial Technology");
  const current = RATIOS.find((r) => r.id === ratio)!;

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      prev?.focus();
    };
  }, [onClose]);

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 2400);
  };
  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(msg);
    } catch {
      flash("Clipboard blocked. Select and copy manually.");
    }
  };
  const fetchPng = async () => {
    const res = await fetch(imgSrc);
    if (!res.ok) throw new Error("render failed");
    return new File([await res.blob()], `wrapped2-2026-${ratio}.png`, { type: "image/png" });
  };
  const download = async () => {
    try {
      const file = await fetchPng();
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      flash("Poster downloaded. Marketing asset deployed locally.");
    } catch {
      flash("Download failed. Try again.");
    }
  };
  const webShare = async () => {
    try {
      const file = await fetchPng().catch(() => null);
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "WRAPPED² 2026", text: fullText });
      else await navigator.share({ title: "WRAPPED² 2026", text: caption, url: link });
    } catch {
      /* user cancelled */
    }
  };

  const btn = "min-h-11 rounded-full border border-bone/20 px-4 text-sm transition-colors hover:border-acid hover:text-acid";

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-void/80 backdrop-blur-md sm:items-center" onClick={onClose} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[94svh] w-full max-w-4xl overflow-y-auto rounded-t-[28px] border border-bone/12 bg-void-2 p-5 sm:rounded-[28px] sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">Voluntary marketing asset ready</p>
            <h2 id="share-title" className="mt-2 font-display text-xl sm:text-2xl">Distribute your data. Again.</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full border border-bone/20 px-3 py-2 font-mono text-xs" aria-label="Close share dialog">✕</button>
        </div>

        <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="flex flex-col gap-3">
            <div role="tablist" aria-label="Poster ratio" className="grid grid-cols-3 gap-2">
              {RATIOS.map((r) => (
                <button
                  key={r.id}
                  role="tab"
                  type="button"
                  aria-selected={ratio === r.id}
                  onClick={() => setRatio(r.id)}
                  className={`min-h-11 rounded-full border px-2 font-mono text-[11px] uppercase tracking-[0.12em] transition-colors ${ratio === r.id ? "border-acid bg-acid text-void" : "border-bone/20 text-bone/70 hover:border-bone/50"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="flex max-h-[46svh] items-center justify-center rounded-2xl border border-bone/10 bg-void p-3">
              <div className={`relative ${current.aspect} h-full max-h-[calc(46svh-24px)] max-w-full`}>
                {loaded !== ratio && <div className="absolute inset-0 animate-pulse rounded-xl bg-bone/5" />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={imgSrc}
                  src={imgSrc}
                  alt={`WRAPPED² 2026 poster, ${current.label}`}
                  width={current.w}
                  height={current.h}
                  onLoad={() => setLoaded(ratio)}
                  className="h-full w-full rounded-xl object-contain"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-2">
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-bone/60">Caption</span>
              <textarea value={caption} onChange={(e) => setCaption(e.target.value)} rows={4} maxLength={500} className="w-full resize-none rounded-2xl border border-bone/15 bg-void p-4 text-sm leading-relaxed text-bone focus:border-acid focus:outline-none" />
            </label>
            <div className="flex items-center gap-2 rounded-2xl border border-bone/15 bg-void p-2 pl-4">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-bone/70">{link}</span>
              <button type="button" onClick={() => copy(link, "Direct link copied.")} className="shrink-0 rounded-full bg-bone px-4 py-2 text-xs font-semibold text-void">Copy link</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={download} className="min-h-11 rounded-full bg-acid px-4 text-sm font-semibold text-void">Download PNG</button>
              <a className={`${btn} inline-flex items-center justify-center`} target="_blank" rel="noopener noreferrer" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}&url=${encodeURIComponent(link)}`}>Post to X</a>
              <a className={`${btn} inline-flex items-center justify-center`} target="_blank" rel="noopener noreferrer" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`}>Share on LinkedIn</a>
              <button type="button" className={btn} onClick={async () => { await copy(fullText, "Caption copied. Paste it with the PNG in IG, Threads or TikTok."); }}>Copy for IG / Threads / TikTok</button>
              {canWebShare && <button type="button" onClick={webShare} className={`${btn} col-span-2`}>Share via device…</button>}
            </div>
            <p className="text-xs leading-relaxed text-bone/45">
              {COPY.proofable} Posters render at {current.w}×{current.h}.{" "}
              <a href={BRAND.bylineUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-acid">{BRAND.byline}</a>.
            </p>
          </div>
        </div>

        <div role="status" aria-live="polite" className={`pointer-events-none fixed inset-x-0 bottom-6 flex justify-center transition-opacity ${toast ? "opacity-100" : "opacity-0"}`}>
          <span className="rounded-full bg-bone px-4 py-2 text-sm font-semibold text-void">{toast}</span>
        </div>
      </div>
    </div>
  );
}
