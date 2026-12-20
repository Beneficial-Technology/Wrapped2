# WRAPPED² · The Meta Recap

> **An interactive web app — a sarcastic Meta-Wrapped for 2026 that combines all your platforms into one recap, built by Beneficial.Technology.**

Spotify figured out how to turn the data it collects on you into a viral marketing tool. Now every app does it. WRAPPED² logs into all of them and makes the ultimate Meta-Wrapped, because one surveillance slideshow just wasn't enough.

Live at **https://wrapped2.quest** · brought to you by [Beneficial.Technology](https://beneficial.technology)

**Format:** interactive web app. A scroll-choreographed landing page, a no-login "Edit My 2026" playground, a 7-slide story deck (title, five 2026 moments, closing thank-you) and shareable PNG posters in 9:16, 1:1 and 16:9.

---

## Try it in 10 seconds (no account)

| Path | What it is |
| --- | --- |
| `/` | Landing: static veil, flight-path constellation, highlights reel, and the **Edit My 2026** playground (toggle platforms, drag sliders, press play) |
| `/demo` | The full story deck with sample data |
| `/u/demo/2026` | A public share page with OG and Twitter cards |
| **Try Demo Mode** | Creates an anonymous demo session with all six platforms preloaded. No email, no phone. |

## Story structure

1. **Title:** `2026` and *WRAPPED² — The Meta Recap*
2. **Moment 01 · Audio** (Jan to Dec): minutes counter, waveform, top artist, track and genre
3. **Moment 02 · Commits** (peak month computed from the calendar): heatmap, streak, PRs, repos
4. **Moment 03 · Movement**: SVG stat rings for distance, sessions and cities
5. **Moment 04 · Culture**: Letterboxd and reading cards
6. **Moment 05 · Surveillance consensus**: three cross-platform Meta Insights
7. **Closing:** Super Card with Proofable seal, "Thank you for tolerating another 2026 recap", the byline, and Share and Replay

Controls: tap the left or right side, swipe, hold to pause, arrow keys, space to pause, Esc to close.

## Stack

- Next.js 16 (App Router, TypeScript), Tailwind CSS v4 `@theme` tokens
- Fonts via `next/font/google`: Michroma (display), Manrope (body), IBM Plex Mono (telemetry)
- **Motion:** Lenis driven by one global `requestAnimationFrame` loop in `src/lib/scroll.ts`. No GSAP, no Framer Motion. Every scroll beat is plain arithmetic (`clamp`, `lerp`, `range`, `easeOutCubic`, `pinProgress`) writing straight to DOM refs. React state never changes during scroll.
- Prisma 7 + PostgreSQL (`@prisma/adapter-pg`), with a zero-config local JSON fallback
- Zod validation on every API boundary
- `next/og` posters at `/api/og?slug=…&ratio=story|square|wide`
- Proofable sign-in (`@proofable/sdk` `ProofableSignIn`, OAuth + PKCE), exchanged server-side

## Getting started

```bash
npm install
cp .env.example .env.local     # every value is optional in dev
npm run dev                    # http://localhost:3000
```

With no env vars set, the app runs on the JSON store at `.data/wrapped2.json`. Demo mode, uploads, manual edits, wrap generation, share pages and OG images all work. OAuth buttons show "not configured" until you add keys. Proofable sign-in needs an https origin (see Auth below). In dev, `PROOFABLE_DEV_BYPASS=1` lets you sign in on plain localhost.

### PostgreSQL

```bash
DATABASE_URL=postgresql://… npm run db:push   # or db:migrate
```

When `DATABASE_URL` is set, Prisma is used automatically.

> **Production needs Postgres.** On Vercel without `DATABASE_URL`, the JSON store falls back to `/tmp`, which is per-instance and temporary.

## Auth: Proofable

Sign-in uses `ProofableSignIn` from `@proofable/sdk` (OAuth 2.0 authorization code with PKCE).

1. `GET /api/auth/start` calls `start()`. The PKCE verifier and `state` are stored in a signed, httpOnly, 10-minute cookie, and the person is sent to `proofable.me/oauth/authorize`.
2. Proofable returns to `/auth/callback?code=…&state=…`. The page POSTs those to `/api/auth/verify`.
3. The server checks `state`, calls `finish()` to exchange the code at `proofable.me/api/v1/auth/mcp/token`, and calls `me()` to get the person's account and handle. Nothing in the callback URL is trusted on its own.
4. `GET https://api.proofable.me/api/v1/proofs/check?address=…&includeQHashes=true` looks up the person's latest proof hash, using their token first and `PROOFABLE_PROFILE_KEY` as a fallback. That hash goes on every Super Card they generate.
5. The user is upserted by account address, a signed httpOnly `w2_session` cookie is set, and any connections from a demo session carry over.

**Local dev:** the OAuth callback must be `https`. Either run a tunnel (`ngrok http 3000`) and set `NEXT_PUBLIC_SITE_URL` to the tunnel URL, or set `PROOFABLE_DEV_BYPASS=1` to sign in as a local `dev-pilot` (ignored in production).

> Hosted Verify with `intent=login` was the original plan. It returns a one-time `code`, but Proofable doesn't document a way to redeem it, and the other callback parameters are unsigned, so the app switched to the documented OAuth flow.

## Connectors

No card is ever stuck: every platform offers its best live option, an export upload where the platform has one, **Enter manually**, and **Use demo values**. Each card with an export has a **How to get your export** guide (`src/lib/exports.ts`).

| Platform | Live | Without OAuth keys |
| --- | --- | --- |
| Spotify | OAuth (`user-top-read user-read-recently-played`). Minutes are extrapolated and marked *estimated*. | Upload `StreamingHistory_music_*.json` (Account data) or `Streaming_History_Audio_*.json` (Extended history). Exact minutes, top artists and tracks. Genre isn't in the export. |
| GitHub | OAuth (`read:user`) + GraphQL `contributionsCollection` | **Use public profile**: public contribution calendar, PRs and repos for any handle (GraphQL if `GITHUB_TOKEN` is set). **Verify with Proofable**: `ownership-social` + GitHub proves the handle is yours and adds a verified-owner badge. |
| Strava | OAuth (`activity:read_all`) | Upload `activities.csv` from the bulk export (handles its duplicate Distance and Elapsed Time columns) |
| Maps | none | Upload Timeline JSON: the on-device `semanticSegments` export, or legacy Takeout monthly files (several at once) |
| Letterboxd | none | Upload `diary.csv` / `watched.csv`. Runtime isn't exported, so each film counts as about 115 min. |
| Reading | none | Upload a Goodreads export or a Substack `posts.csv`, detected from the headers |

**Exports are parsed in the browser.** Only the summary numbers are POSTed to `/api/connect/{platform}/upload`, so raw files never leave the device and large exports don't hit serverless body limits.

OAuth tokens are encrypted with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) before storage. Re-sync decrypts them and refreshes if expired. OAuth redirect URI: `{NEXT_PUBLIC_SITE_URL}/api/connect/{platform}/callback`.

GitHub owner verification needs `PROOFABLE_PROFILE_KEY` (to read the proof) and an https origin. The proof must belong to the signed-in Proofable account.

## Sharing

The share modal offers three ratios with live poster previews, an editable caption, PNG download, Post to X, LinkedIn, "Copy for IG / Threads / TikTok", the Web Share API (with the PNG attached where supported), and a direct link to `https://wrapped2.quest/u/{slug}/2026`.

## Privacy and security

- The app never asks for email or phone, on any screen.
- No secrets in client code. Server modules import `server-only`, and only `NEXT_PUBLIC_SITE_URL` reaches the browser.
- State-changing routes check the `Origin` header. Cookies are `httpOnly`, `SameSite=Lax`, and `Secure` in production.
- OAuth uses a signed `state` cookie scoped to the callback path.
- Export files are parsed in the browser. Only summaries reach the server, validated with Zod.

## Quality gates

- Zero horizontal scroll at 390, 768, 1280 and 1920 (`overflow-x: clip` on `body`; checked per route and per story slide)
- Full `prefers-reduced-motion` branch: no Lenis, no veil, sections unpinned, path fully drawn, reel shown as a grid, counters static
- CI (`.github/workflows/ci.yml`): lint, typecheck, build

```bash
npm run lint && npm run typecheck && npm run build
```

## Project map

```
src/lib/scroll.ts        one RAF loop, Lenis, scroll math, section metrics
src/lib/useFitText.ts    edge-to-edge title sizing
src/lib/engine.ts        persona, hours, Meta Insights, snapshot
src/lib/proofable.ts     server-side proof verification
src/lib/oauth.ts         Spotify / GitHub / Strava
src/lib/parsers.ts       CSV + Maps Timeline parsers
src/lib/store.ts         Prisma or JSON store
src/components/landing   Hero, Premise, Trajectory, Reel, Playground
src/components/story     StoryDeck, ShareModal
src/app/api/og           poster renderer
```

---

WRAPPED² · The Meta-Wrapped · brought to you by [Beneficial.Technology](https://beneficial.technology)
