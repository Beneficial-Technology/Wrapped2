"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { COPY } from "@/lib/copy";
import { DEMO_DATA } from "@/lib/demo";
import { EXPORT_GUIDES, type ExportGuide } from "@/lib/exports";
import { parseExport } from "@/lib/parsers";
import { ShareModal } from "@/components/story/ShareModal";
import { PLATFORM_META, PLATFORMS, type AnyPlatformData, type ConnectionSummary, type PlatformId, type WrapSnapshot } from "@/lib/types";

type Field = { key: string; label: string; type: "number" | "text"; step?: string };
const FIELDS: Record<PlatformId, Field[]> = {
  spotify: [
    { key: "minutes", label: "Minutes listened", type: "number" },
    { key: "topArtist", label: "Top artist", type: "text" },
    { key: "topTrack", label: "Top track", type: "text" },
    { key: "topGenre", label: "Top genre", type: "text" },
  ],
  github: [
    { key: "contributions", label: "Contributions", type: "number" },
    { key: "commits", label: "Commits", type: "number" },
    { key: "prs", label: "Pull requests", type: "number" },
    { key: "repos", label: "Repos", type: "number" },
    { key: "longestStreak", label: "Longest streak (days)", type: "number" },
    { key: "topLanguage", label: "Top language", type: "text" },
  ],
  strava: [
    { key: "activities", label: "Activities", type: "number" },
    { key: "distanceKm", label: "Distance (km)", type: "number", step: "0.1" },
    { key: "hours", label: "Moving hours", type: "number" },
    { key: "elevationM", label: "Elevation (m)", type: "number" },
    { key: "longestKm", label: "Longest (km)", type: "number", step: "0.1" },
    { key: "topSport", label: "Top sport", type: "text" },
  ],
  maps: [
    { key: "places", label: "Places visited", type: "number" },
    { key: "cities", label: "Cities", type: "number" },
    { key: "countries", label: "Countries", type: "number" },
    { key: "distanceKm", label: "Distance (km)", type: "number" },
    { key: "travelHours", label: "Travel hours", type: "number" },
    { key: "topPlace", label: "Top place", type: "text" },
  ],
  letterboxd: [
    { key: "films", label: "Films", type: "number" },
    { key: "hours", label: "Hours", type: "number" },
    { key: "avgRating", label: "Average rating (0-5)", type: "number", step: "0.1" },
    { key: "topFilm", label: "Highest rated film", type: "text" },
  ],
  reading: [
    { key: "books", label: "Books", type: "number" },
    { key: "pages", label: "Pages", type: "number" },
    { key: "articles", label: "Articles", type: "number" },
    { key: "hours", label: "Hours", type: "number" },
    { key: "topBook", label: "Standout book", type: "text" },
    { key: "topAuthor", label: "Top author", type: "text" },
  ],
};

const primary = "min-h-11 rounded-full bg-bone px-4 text-sm font-semibold text-void transition-colors hover:bg-acid disabled:opacity-50";
const secondary = "min-h-11 rounded-full border border-bone/20 px-4 text-sm transition-colors hover:border-bone/60 disabled:opacity-50";
const tertiary = "min-h-11 rounded-full px-3 text-sm text-bone/50 transition-colors hover:text-bone disabled:opacity-50";

const MODE_LABEL = { oauth: "Live sync", upload: "From export", manual: "Manually edited", demo: "Demo data", public: "Public profile" } as const;

const ERRORS: Record<string, string> = {
  not_configured: "OAuth keys for this platform aren't configured on this server. Use the manual drawer instead.",
  denied: "You declined the permission screen. A rare act of restraint.",
  state: "The OAuth handshake expired or was tampered with. Try again.",
  sync_failed: "Connected, but pulling the data failed. Try re-syncing or edit manually.",
  unknown_platform: "Unknown platform.",
  https_required: "Proofable verification needs the site on https. It works on wrapped2.quest, or locally through a tunnel.",
  needs_proofable: "Sign in with Proofable first, so the GitHub proof can be tied to you.",
  owner_cancelled: "Proofable verification was cancelled. GitHub remains unproven, like most claims online.",
  owner_failed: "Proofable couldn't confirm the GitHub account.",
};

interface Props {
  name: string;
  isDemo: boolean;
  verified: boolean;
  qHash: string | null;
  initial: ConnectionSummary[];
  latestWrap: { snapshot: WrapSnapshot; createdAt: string } | null;
  publicBase: string;
  oauthReady: Record<"spotify" | "github" | "strava", boolean>;
  flash: { connected: string | null; error: string | null; platform: string | null; verified: boolean; owner: boolean; detail: string | null };
  storeKind: string;
  isDev: boolean;
}

async function api(url: string, init?: RequestInit) {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

export function Dashboard(props: Props) {
  const router = useRouter();
  const [conns, setConns] = useState<Record<string, ConnectionSummary>>(() => Object.fromEntries(props.initial.map((c) => [c.platform, c])));
  const [open, setOpen] = useState<PlatformId | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [ghOpen, setGhOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const wrap = props.latestWrap;
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(() => {
    const f = props.flash;
    if (f.verified) return { kind: "ok", text: "Proofable verified. You are, officially, you." };
    if (f.owner) return { kind: "ok", text: "GitHub ownership proven via Proofable. The squares are now notarised." };
    if (f.connected) return { kind: "ok", text: `${PLATFORM_META[f.connected as PlatformId]?.name ?? f.connected} connected. Telemetry confirmed.` };
    if (f.error) return { kind: "err", text: `${ERRORS[f.error] ?? "Something went wrong."}${f.detail ? ` (${f.detail})` : ""}` };
    return null;
  });
  const count = Object.keys(conns).length;

  const update = (platform: PlatformId, data: AnyPlatformData, mode: ConnectionSummary["mode"]) =>
    setConns((c) => ({ ...c, [platform]: { platform, mode, data, updatedAt: new Date().toISOString() } }));

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : "Failed." });
    } finally {
      setBusy(null);
    }
  };

  const generate = () =>
    run("generate", async () => {
      await api("/api/wrap/generate", { method: "POST" });
      router.push("/wrap");
    });

  return (
    <div className="mx-auto max-w-7xl">
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// Data intake"}</p>
          <h1 className="mt-3 font-display text-3xl leading-tight sm:text-5xl">Connect your surveillance.</h1>
          <p className="mt-4 max-w-2xl text-bone/65">
            Signed in as <strong className="text-bone">{props.name}</strong>
            {props.verified ? " · Proofable verified" : props.isDemo ? " · demo session" : ""}. Link what you use, upload what you can export, and fake the rest. Every platform has a manual drawer.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <p className="tnum font-mono text-xs uppercase tracking-[0.2em] text-bone/60">{String(count).padStart(2, "0")}/06 platforms synced</p>
          {!wrap && (
            <button type="button" disabled={!count || busy === "generate"} onClick={generate} className="min-h-12 rounded-full bg-acid px-6 text-sm font-semibold text-void disabled:opacity-40">
              {busy === "generate" ? "Compiling surveillance…" : "Generate my Meta-Wrapped →"}
            </button>
          )}
        </div>
      </div>

      {wrap && (
        <section aria-labelledby="your-wrap" className="mt-10 grid grid-cols-1 gap-6 rounded-[28px] border border-acid/30 bg-void-2 p-5 sm:p-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center">
          <Link href="/wrap" className="block overflow-hidden rounded-2xl border border-bone/10 bg-void" aria-label="Open your wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/og?slug=${encodeURIComponent(wrap.snapshot.slug)}&ratio=wide`}
              alt={`${wrap.snapshot.displayName}'s WRAPPED² ${wrap.snapshot.year} poster`}
              width={1600}
              height={900}
              className="aspect-video h-auto w-full object-cover"
            />
          </Link>
          <div className="flex flex-col gap-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// Your year, compiled"}</p>
            <h2 id="your-wrap" className="font-display text-2xl leading-tight sm:text-3xl">Your Wrap</h2>
            <p className="text-bone/70">
              {wrap.snapshot.displayName} is <strong className="text-bone">{wrap.snapshot.persona.name}</strong>.
            </p>
            <p className="tnum font-mono text-xs uppercase tracking-[0.2em] text-bone/55">
              Generated{" "}
              <time dateTime={wrap.createdAt}>
                {new Date(wrap.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}
              </time>
            </p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => setShareOpen(true)} className="min-h-12 flex-1 rounded-full bg-acid px-6 text-sm font-semibold text-void">
                Share this wrap
              </button>
              <Link href="/wrap" className="inline-flex min-h-12 items-center justify-center rounded-full border border-bone/25 px-6 text-sm hover:border-bone/60">
                View wrap
              </Link>
            </div>
            <p className="text-xs leading-relaxed text-bone/45">
              This is your year in review. Connected something new?{" "}
              <button type="button" disabled={busy === "generate"} onClick={generate} className="underline underline-offset-2 hover:text-bone disabled:opacity-50">
                {busy === "generate" ? "Rebuilding…" : "Rebuild it"}
              </button>
              .
            </p>
          </div>
        </section>
      )}
      {wrap && shareOpen && <ShareModal snapshot={wrap.snapshot} publicBase={props.publicBase} onClose={() => setShareOpen(false)} />}

      {notice && (
        <p role={notice.kind === "err" ? "alert" : "status"} className={`mt-8 rounded-2xl border px-5 py-4 text-sm ${notice.kind === "err" ? "border-coral/40 bg-coral/10 text-coral" : "border-acid/40 bg-acid/10 text-bone"}`}>
          {notice.text}
        </p>
      )}

      {!props.verified && (
        <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-cyan/30 bg-cyan/5 px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-bone/75">{COPY.proofable}</span>
          <a href="/api/auth/start" className="shrink-0 rounded-full border border-cyan/50 px-4 py-2 text-center font-mono text-xs uppercase tracking-[0.15em] text-cyan hover:bg-cyan/10">Verify with Proofable</a>
        </div>
      )}

      {props.isDev && (() => {
        const missing = (Object.keys(props.oauthReady) as (keyof Props["oauthReady"])[]).filter((k) => !props.oauthReady[k]);
        return missing.length ? (
          <p className="mt-6 rounded-2xl border border-amber/30 bg-amber/5 px-5 py-3 font-mono text-[11px] leading-relaxed text-amber">
            Dev only · OAuth off for {missing.map((k) => PLATFORM_META[k].name).join(", ")}. Add {missing.map((k) => `${k.toUpperCase()}_CLIENT_ID/SECRET`).join(", ")} to .env.local to enable live sync.
          </p>
        ) : null;
      })()}

      <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {PLATFORMS.map((p) => {
          const meta = PLATFORM_META[p];
          const c = conns[p];
          const isOAuth = meta.kind === "oauth";
          const ready = isOAuth ? props.oauthReady[p as keyof Props["oauthReady"]] : true;
          return (
            <article key={p} className="flex flex-col rounded-[24px] border border-bone/12 bg-void-2 p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase tracking-[0.2em]" style={{ color: meta.color }}>{meta.name}</p>
                  <p className="mt-1 text-xs text-bone/50">
                    {p === "github" && (c?.data as { login?: string } | undefined)?.login
                      ? <>@{(c!.data as { login?: string }).login}{" "}{(c!.data as { ownerVerified?: boolean }).ownerVerified ? <span className="text-cyan">· Proofable-verified owner</span> : <span>· unverified</span>}</>
                      : isOAuth
                        ? ready ? "Live sync (OAuth, read-only)" : meta.accept ? "Export upload or manual entry" : "Public profile or manual entry"
                        : meta.uploadHint}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 font-mono text-[10px] uppercase tracking-[0.15em] ${c ? "bg-acid/15 text-acid" : "bg-bone/5 text-bone/50"}`}>
                  {c ? MODE_LABEL[c.mode] : "Not linked"}
                </span>
              </div>

              <div className="mt-5 min-h-16 flex-1">
                {c ? <Summary platform={p} data={c.data} /> : <p className="text-sm text-bone/50">No data yet. Statistically, that makes you the most private person here.</p>}
              </div>

              <div className="mt-5 flex flex-wrap gap-2">
                {isOAuth && c?.mode === "oauth" && (
                  <button type="button" disabled={busy === `sync-${p}`} onClick={() => run(`sync-${p}`, async () => { const r = await api(`/api/connect/${p}/sync`, { method: "POST" }); update(p, r.data, "oauth"); setNotice({ kind: "ok", text: `${meta.name} re-synced.` }); })} className={primary}>
                    {busy === `sync-${p}` ? "Syncing…" : "Re-sync"}
                  </button>
                )}
                {isOAuth && ready && c?.mode !== "oauth" && (
                  <a href={`/api/connect/${p}/start`} className={`${primary} inline-flex items-center`}>Connect {meta.name}</a>
                )}
                {p === "github" && (
                  <>
                    <button type="button" onClick={() => setGhOpen((v) => !v)} aria-expanded={ghOpen} className={ready ? secondary : primary}>
                      Use public profile
                    </button>
                    {/* API route that redirects off-site to Proofable, so a full navigation is intended. */}
                    {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                    <a href="/api/connect/github/verify-owner/start" className={`${secondary} inline-flex items-center gap-2`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-cyan" />Verify with Proofable
                    </a>
                  </>
                )}
                {meta.accept && (
                  <UploadButton
                    platform={p}
                    accept={meta.accept}
                    multiple={!!meta.multiple}
                    busy={busy === `up-${p}`}
                    emphasis={!(isOAuth && ready)}
                    onFiles={(files) => run(`up-${p}`, async () => {
                      const data = await parseExport(p, files);
                      const r = await api(`/api/connect/${p}/upload`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data }) });
                      update(p, r.data, "upload");
                      setNotice({ kind: "ok", text: `${meta.name} export parsed on your device. Telemetry confirmed.` });
                    })}
                  />
                )}
                <button type="button" onClick={() => setOpen(open === p ? null : p)} aria-expanded={open === p} className={secondary}>
                  Enter manually
                </button>
                <button type="button" disabled={busy === `demo-${p}`} onClick={() => run(`demo-${p}`, async () => { const r = await api(`/api/connect/${p}/demo`, { method: "POST" }); update(p, r.data, "demo"); })} className={tertiary}>
                  Use demo values
                </button>
                {c && (
                  <button type="button" onClick={() => run(`del-${p}`, async () => { await api(`/api/connect/${p}`, { method: "DELETE" }); setConns((x) => { const n = { ...x }; delete n[p]; return n; }); })} className={`${tertiary} hover:text-coral`}>
                    Disconnect
                  </button>
                )}
              </div>

              {isOAuth && !ready && (
                <p className="mt-3 text-xs leading-relaxed text-bone/45">
                  Live sync isn&apos;t switched on for this site yet{meta.accept ? ", so the export is the most accurate option" : ""}.
                </p>
              )}

              {p === "github" && ghOpen && (
                <GithubPublicForm
                  busy={busy === "gh-public"}
                  initial={(c?.data as { login?: string } | undefined)?.login ?? ""}
                  onCancel={() => setGhOpen(false)}
                  onSubmit={(login) => run("gh-public", async () => {
                    const r = await api("/api/connect/github/public", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ login }) });
                    update("github", r.data, "public");
                    setGhOpen(false);
                    setNotice({ kind: "ok", text: `Pulled public stats for @${r.data.login}. Verify with Proofable to make it official.` });
                  })}
                />
              )}

              {EXPORT_GUIDES[p] && <ExportHelp guides={EXPORT_GUIDES[p]!} />}

              {open === p && (
                <ManualDrawer
                  platform={p}
                  current={c?.data}
                  busy={busy === `man-${p}`}
                  onCancel={() => setOpen(null)}
                  onSave={(data) => run(`man-${p}`, async () => {
                    const r = await api(`/api/connect/${p}/manual`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
                    update(p, r.data, "manual");
                    setOpen(null);
                    setNotice({ kind: "ok", text: `${meta.name} updated. We won't tell anyone you rounded up.` });
                  })}
                />
              )}
            </article>
          );
        })}
      </div>

      <p className="mt-10 font-mono text-[10px] uppercase tracking-[0.2em] text-bone/35">
        Storage: {props.storeKind === "postgres" ? "PostgreSQL" : "local JSON (dev)"} · OAuth tokens encrypted with AES-256-GCM · we never ask for email or phone
      </p>
    </div>
  );
}

function Summary({ platform, data }: { platform: PlatformId; data: AnyPlatformData }) {
  const d = data as unknown as Record<string, unknown>;
  const fields = FIELDS[platform].slice(0, 4);
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
      {fields.map((f) => (
        <div key={f.key} className="min-w-0">
          <dt className="truncate font-mono text-[10px] uppercase tracking-[0.15em] text-bone/45">{f.label}</dt>
          <dd className="tnum truncate font-display text-base">{typeof d[f.key] === "number" ? (d[f.key] as number).toLocaleString("en-US") : String(d[f.key] ?? "--")}</dd>
        </div>
      ))}
    </dl>
  );
}

function UploadButton({ platform, accept, multiple, busy, emphasis, onFiles }: { platform: PlatformId; accept: string; multiple: boolean; busy: boolean; emphasis: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {/* display:none so the browser's "No file chosen" label never shows or gets read out */}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        tabIndex={-1}
        aria-hidden
        id={`file-${platform}`}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
      <button type="button" disabled={busy} onClick={() => input.current?.click()} className={emphasis ? primary : secondary}>
        {busy ? "Parsing on your device…" : multiple ? "Upload export files" : "Upload export"}
      </button>
    </>
  );
}

function ExportHelp({ guides }: { guides: ExportGuide[] }) {
  return (
    <details className="group mt-4 rounded-2xl border border-bone/10 bg-void/60 open:bg-void">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 font-mono text-[11px] uppercase tracking-[0.18em] text-bone/60 hover:text-bone">
        How to get your export
        <span aria-hidden className="transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="flex flex-col gap-5 px-4 pb-5">
        {guides.map((g) => (
          <div key={g.title}>
            <p className="text-sm font-semibold text-bone">{g.title}</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.15em] text-bone/45">File: {g.file} · {g.wait}</p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-bone/70 marker:text-bone/35">
              {g.steps.map((st) => <li key={st}>{st}</li>)}
            </ol>
            {g.note && <p className="mt-3 text-xs leading-relaxed text-bone/50">{g.note}</p>}
            <a href={g.link.href} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-xs text-acid underline-offset-4 hover:underline">{g.link.label} ↗</a>
          </div>
        ))}
        <p className="text-xs text-bone/40">Files are read in your browser. Only the summary numbers are sent to WRAPPED².</p>
      </div>
    </details>
  );
}

function GithubPublicForm({ initial, busy, onSubmit, onCancel }: { initial: string; busy: boolean; onSubmit: (login: string) => void; onCancel: () => void }) {
  const [login, setLogin] = useState(initial);
  return (
    <form className="mt-4 rounded-2xl border border-bone/12 bg-void p-4" onSubmit={(e) => { e.preventDefault(); onSubmit(login); }}>
      <label className="flex flex-col gap-2">
        <span className="text-xs text-bone/55">GitHub username</span>
        <span className="flex items-center rounded-xl border border-bone/15 bg-void-2 pl-3 focus-within:border-acid">
          <span className="text-sm text-bone/40">github.com/</span>
          <input value={login} onChange={(e) => setLogin(e.target.value)} required maxLength={100} autoComplete="off" autoCapitalize="none" spellCheck={false} className="min-h-11 min-w-0 flex-1 bg-transparent px-1 text-sm text-bone focus:outline-none" placeholder="octocat" />
        </span>
      </label>
      <p className="mt-2 text-xs leading-relaxed text-bone/45">Reads only public data: the contribution calendar, public repos and public pull requests. Private work shows only if you enabled it on your GitHub profile.</p>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-acid px-5 text-sm font-semibold text-void disabled:opacity-50">{busy ? "Reading GitHub…" : "Pull public stats"}</button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-bone/20 px-5 text-sm">Cancel</button>
      </div>
    </form>
  );
}

function ManualDrawer({ platform, current, busy, onSave, onCancel }: { platform: PlatformId; current?: AnyPlatformData; busy: boolean; onSave: (d: Record<string, unknown>) => void; onCancel: () => void }) {
  const base = (current ?? DEMO_DATA[platform]) as unknown as Record<string, unknown>;
  const [values, setValues] = useState<Record<string, unknown>>(base);
  return (
    <form
      className="mt-5 rounded-2xl border border-bone/12 bg-void p-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(values);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-bone/60">Manual override</p>
        <button type="button" onClick={() => setValues(DEMO_DATA[platform] as unknown as Record<string, unknown>)} className="font-mono text-[10px] uppercase tracking-[0.15em] text-acid hover:underline">
          Load demo values
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {FIELDS[platform].map((f) => (
          <label key={f.key} className="flex flex-col gap-1">
            <span className="text-xs text-bone/55">{f.label}</span>
            <input
              type={f.type}
              step={f.step ?? (f.type === "number" ? "1" : undefined)}
              min={f.type === "number" ? 0 : undefined}
              required={f.type === "text"}
              maxLength={f.type === "text" ? 120 : undefined}
              value={String(values[f.key] ?? "")}
              onChange={(e) => setValues((v) => ({ ...v, [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value }))}
              className="min-h-11 rounded-xl border border-bone/15 bg-void-2 px-3 text-sm text-bone focus:border-acid focus:outline-none"
            />
          </label>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-acid px-5 text-sm font-semibold text-void disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-bone/20 px-5 text-sm">Cancel</button>
      </div>
    </form>
  );
}
