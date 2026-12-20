import "server-only";
import { oauthCreds, siteUrl } from "./env";
import { WRAP_YEAR, type PlatformDataMap } from "./types";

export type OAuthPlatform = "spotify" | "github" | "strava";
export const OAUTH_PLATFORMS: OAuthPlatform[] = ["spotify", "github", "strava"];
export const isOAuthPlatform = (p: string): p is OAuthPlatform => (OAUTH_PLATFORMS as string[]).includes(p);

export interface TokenSet {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
}

const redirectUri = (p: OAuthPlatform) => `${siteUrl()}/api/connect/${p}/callback`;
const yearStart = new Date(Date.UTC(WRAP_YEAR, 0, 1));
const yearEnd = () => new Date(Math.min(Date.now(), Date.UTC(WRAP_YEAR, 11, 31, 23, 59, 59)));

async function json<T>(res: Response, what: string): Promise<T> {
  if (!res.ok) throw new Error(`${what} failed (${res.status})`);
  return (await res.json()) as T;
}

export function authorizeUrl(p: OAuthPlatform, state: string): string {
  const creds = oauthCreds(p);
  if (!creds) throw new Error(`${p} OAuth is not configured`);
  const q = new URLSearchParams({ client_id: creds.clientId, redirect_uri: redirectUri(p), state });
  switch (p) {
    case "spotify":
      q.set("response_type", "code");
      q.set("scope", "user-top-read user-read-recently-played");
      return `https://accounts.spotify.com/authorize?${q}`;
    case "github":
      q.set("scope", "read:user");
      q.set("allow_signup", "false");
      return `https://github.com/login/oauth/authorize?${q}`;
    case "strava":
      q.set("response_type", "code");
      q.set("scope", "activity:read_all");
      q.set("approval_prompt", "auto");
      return `https://www.strava.com/oauth/authorize?${q}`;
  }
}

interface RawToken {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  expires_at?: number;
  error?: string;
}

function toTokenSet(t: RawToken, prevRefresh: string | null = null): TokenSet {
  if (!t.access_token) throw new Error(t.error ?? "Token exchange returned no access token");
  const expiresAt = t.expires_at
    ? new Date(t.expires_at * 1000).toISOString()
    : t.expires_in
      ? new Date(Date.now() + t.expires_in * 1000).toISOString()
      : null;
  return { accessToken: t.access_token, refreshToken: t.refresh_token ?? prevRefresh, expiresAt };
}

async function tokenRequest(p: OAuthPlatform, body: Record<string, string>): Promise<RawToken> {
  const creds = oauthCreds(p);
  if (!creds) throw new Error(`${p} OAuth is not configured`);
  const form = new URLSearchParams(body);
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  let url: string;
  if (p === "spotify") {
    url = "https://accounts.spotify.com/api/token";
    headers.Authorization = `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`;
  } else {
    url = p === "github" ? "https://github.com/login/oauth/access_token" : "https://www.strava.com/oauth/token";
    form.set("client_id", creds.clientId);
    form.set("client_secret", creds.clientSecret);
  }
  return json<RawToken>(await fetch(url, { method: "POST", headers, body: form, cache: "no-store" }), `${p} token`);
}

export async function exchangeCode(p: OAuthPlatform, code: string): Promise<TokenSet> {
  const body: Record<string, string> = { code, redirect_uri: redirectUri(p) };
  if (p !== "github") body.grant_type = "authorization_code";
  return toTokenSet(await tokenRequest(p, body));
}

export async function refreshIfNeeded(p: OAuthPlatform, t: TokenSet): Promise<TokenSet> {
  if (p === "github" || !t.expiresAt || Date.parse(t.expiresAt) - Date.now() > 60_000) return t;
  if (!t.refreshToken) throw new Error("Token expired. Reconnect this platform.");
  return toTokenSet(await tokenRequest(p, { grant_type: "refresh_token", refresh_token: t.refreshToken }), t.refreshToken);
}

/* ---------------------------------- Fetchers --------------------------------- */

async function fetchSpotify(token: string): Promise<PlatformDataMap["spotify"]> {
  const h = { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" as const };
  type Artist = { name: string; genres?: string[] };
  type Track = { name: string; duration_ms: number };
  // Spotify's API returns intermittent 5xx (recently-played especially), so retry those once.
  const get = async (url: string) => {
    const r = await fetch(url, h);
    return r.status >= 500 ? fetch(url, h) : r;
  };
  const [artists, tracks, recent] = await Promise.all([
    get("https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=10").then((r) => json<{ items: Artist[] }>(r, "Spotify artists")),
    get("https://api.spotify.com/v1/me/top/tracks?time_range=medium_term&limit=10").then((r) => json<{ items: Track[] }>(r, "Spotify tracks")),
    // Only feeds the minutes estimate, which is editable. Don't fail the whole pull over it.
    get("https://api.spotify.com/v1/me/player/recently-played?limit=50")
      .then((r) => json<{ items: { played_at: string; track: Track }[] }>(r, "Spotify recent"))
      .catch((e) => {
        console.warn("[oauth:spotify] recently-played unavailable", e instanceof Error ? e.message : e);
        return { items: [] as { played_at: string; track: Track }[] };
      }),
  ]);
  const genres = new Map<string, number>();
  artists.items.forEach((a, i) => a.genres?.forEach((g) => genres.set(g, (genres.get(g) ?? 0) + (10 - i))));
  // Spotify exposes no yearly total, so extrapolate the last 50 plays across the year so far. Editable.
  const plays = recent.items;
  let minutes = 0;
  if (plays.length > 1) {
    const span = Date.parse(plays[0].played_at) - Date.parse(plays[plays.length - 1].played_at);
    const listened = plays.reduce((s, p) => s + p.track.duration_ms, 0);
    const spanDays = Math.max(span / 86_400_000, 1);
    const perDayMinutes = listened / 60_000 / spanDays;
    const daysElapsed = (yearEnd().getTime() - yearStart.getTime()) / 86_400_000;
    minutes = Math.min(Math.round(perDayMinutes * daysElapsed), 300_000);
    if (!Number.isFinite(minutes) || minutes <= 0) minutes = Math.round(listened / 60_000);
  }
  return {
    minutes,
    topArtist: artists.items[0]?.name ?? "Unknown",
    topTrack: tracks.items[0]?.name ?? "Unknown",
    topGenre: [...genres.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Eclectic",
    artists: artists.items.slice(0, 5).map((a) => a.name),
    tracks: tracks.items.slice(0, 5).map((t) => t.name),
    estimated: true,
  };
}

async function fetchGithub(token: string): Promise<PlatformDataMap["github"]> {
  const query = `query($from: DateTime!, $to: DateTime!) { viewer { contributionsCollection(from: $from, to: $to) {
    totalCommitContributions totalPullRequestContributions totalRepositoriesWithContributedCommits
    contributionCalendar { totalContributions weeks { contributionDays { contributionCount date } } }
    commitContributionsByRepository(maxRepositories: 25) { repository { primaryLanguage { name } } contributions { totalCount } }
  } } }`;
  type Res = {
    data?: { viewer: { contributionsCollection: {
      totalCommitContributions: number; totalPullRequestContributions: number; totalRepositoriesWithContributedCommits: number;
      contributionCalendar: { totalContributions: number; weeks: { contributionDays: { contributionCount: number; date: string }[] }[] };
      commitContributionsByRepository: { repository: { primaryLanguage: { name: string } | null }; contributions: { totalCount: number } }[];
    } } };
    errors?: { message: string }[];
  };
  const res = await json<Res>(
    await fetch("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables: { from: yearStart.toISOString(), to: yearEnd().toISOString() } }),
      cache: "no-store",
    }),
    "GitHub GraphQL",
  );
  if (!res.data) throw new Error(res.errors?.[0]?.message ?? "GitHub returned no data");
  const c = res.data.viewer.contributionsCollection;
  const days = c.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => d.contributionCount);
  let streak = 0;
  let best = 0;
  for (const n of days) {
    streak = n > 0 ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const langs = new Map<string, number>();
  for (const r of c.commitContributionsByRepository) {
    const l = r.repository.primaryLanguage?.name;
    if (l) langs.set(l, (langs.get(l) ?? 0) + r.contributions.totalCount);
  }
  return {
    contributions: c.contributionCalendar.totalContributions,
    commits: c.totalCommitContributions,
    prs: c.totalPullRequestContributions,
    repos: c.totalRepositoriesWithContributedCommits,
    topLanguage: [...langs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Polyglot",
    longestStreak: best,
    calendar: days.slice(-364),
  };
}

async function fetchStrava(token: string): Promise<PlatformDataMap["strava"]> {
  type Act = { distance: number; moving_time: number; total_elevation_gain: number; sport_type?: string; type?: string; start_date: string };
  const after = Math.floor(yearStart.getTime() / 1000);
  const all: Act[] = [];
  for (let page = 1; page <= 10; page++) {
    const batch = await json<Act[]>(
      await fetch(`https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=200&page=${page}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
      "Strava activities",
    );
    all.push(...batch.filter((a) => a.start_date.startsWith(String(WRAP_YEAR))));
    if (batch.length < 200) break;
  }
  const sports = new Map<string, number>();
  for (const a of all) {
    const s = a.sport_type ?? a.type ?? "Workout";
    sports.set(s, (sports.get(s) ?? 0) + a.moving_time);
  }
  return {
    activities: all.length,
    distanceKm: Math.round(all.reduce((s, a) => s + a.distance, 0) / 100) / 10,
    hours: Math.round(all.reduce((s, a) => s + a.moving_time, 0) / 3600),
    elevationM: Math.round(all.reduce((s, a) => s + a.total_elevation_gain, 0)),
    longestKm: Math.round(Math.max(0, ...all.map((a) => a.distance)) / 100) / 10,
    topSport: [...sports.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "None yet",
  };
}

export async function fetchPlatformData(p: OAuthPlatform, token: string) {
  switch (p) {
    case "spotify":
      return fetchSpotify(token);
    case "github":
      return fetchGithub(token);
    case "strava":
      return fetchStrava(token);
  }
}
