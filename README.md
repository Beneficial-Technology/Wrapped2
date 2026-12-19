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
- Proofable hosted verify (`@proofable/sdk`, `intent=login`), checked server-side

## Getting started

```bash
npm install
cp .env.example .env.local     # every value is optional in dev
npm run dev                    # http://localhost:3000
```

With no env vars set, the app runs on the JSON store at `.data/wrapped2.json`. Demo mode, uploads, manual edits, wrap generation, share pages and OG images all work. OAuth buttons show "not configured" until you add keys. Proofable sign-in returns a clear error until `PROOFABLE_PROFILE_KEY` is set. In dev only, `PROOFABLE_DEV_BYPASS=1` skips the server check.

### PostgreSQL

```bash
DATABASE_URL=postgresql://… npm run db:push   # or db:migrate
```

When `DATABASE_URL` is set, Prisma is used automatically.

> **Production needs Postgres.** On Vercel without `DATABASE_URL`, the JSON store falls back to `/tmp`, which is per-instance and temporary.

## Auth: Proofable

1. `GET /api/auth/start` builds `getHostedCheckoutUrl({ intent: "login", returnUrl: /auth/callback })` and redirects.
2. Proofable returns to `/auth/callback?qHash=…`. The page POSTs the parameters to `/api/auth/verify`.
3. The server calls `GET https://api.proofable.me/api/v1/proofs/{qHash}` to resolve the subject account, then `GET /api/v1/proofs/check?address=…&includeQHashes=true` to confirm that account holds the proof. Both calls send `Authorization: Bearer $PROOFABLE_PROFILE_KEY`.
4. On success the user is upserted, a signed httpOnly `w2_session` cookie is set, and the proof hash is attached to every Super Card the user generates. Any connections from a demo session carry over.

The `npk_` key is read only in `src/lib/proofable.ts`, which imports `server-only`.

## Connectors

| Platform | How | Notes |
| --- | --- | --- |
| Spotify | OAuth (`user-top-read user-read-recently-played`) | Spotify exposes no yearly total, so minutes are extrapolated from recent plays and marked *estimated* |
| GitHub | OAuth (`read:user`) + GraphQL `contributionsCollection` | Full 2026 calendar, streak, top language |
| Strava | OAuth (`activity:read_all`) | Up to 2,000 activities from 2026 |
| Maps | Upload Google Maps Timeline JSON | Handles both the on-device `semanticSegments` format and legacy Takeout `timelineObjects` |
| Letterboxd | Upload `diary.csv` / `watched.csv` | Runtime isn't exported, so ~115 min per film |
| Reading | Upload a Goodreads export or Substack CSV | Detected automatically from the headers |

Every platform has a **Demo / Manual Edit** drawer. OAuth tokens are encrypted with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`) before storage. Re-sync decrypts them and refreshes if expired. OAuth redirect URI: `{NEXT_PUBLIC_SITE_URL}/api/connect/{platform}/callback`.

## Sharing

The share modal offers three ratios with live poster previews, an editable caption, PNG download, Post to X, LinkedIn, "Copy for IG / Threads / TikTok", the Web Share API (with the PNG attached where supported), and a direct link to `https://wrapped2.quest/u/{slug}/2026`.

## Privacy and security

- The app never asks for email or phone, on any screen.
- No secrets in client code. Server modules import `server-only`, and only `NEXT_PUBLIC_SITE_URL` reaches the browser.
- State-changing routes check the `Origin` header. Cookies are `httpOnly`, `SameSite=Lax`, and `Secure` in production.
- OAuth uses a signed `state` cookie scoped to the callback path.
- Uploads are capped at 25 MB and parsed in memory. Raw files are never stored.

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
