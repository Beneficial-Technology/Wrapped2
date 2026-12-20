import "server-only";
import { WRAP_YEAR, type PlatformDataMap } from "./types";

/**
 * GitHub stats for any public profile, with no user OAuth.
 *  - With GITHUB_TOKEN (any server PAT, no scopes needed): GraphQL contributionsCollection for that login.
 *  - Without it: the public contribution calendar (github.com/users/{login}/contributions) for daily
 *    counts, plus unauthenticated REST for public PRs and repos (top language). Commits are derived.
 * Private contributions only appear if the person enabled "private contributions" on their profile.
 */

export const LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const UA = "wrapped2.quest (public profile summary)";
const FROM = `${WRAP_YEAR}-01-01`;
const TO = `${WRAP_YEAR}-12-31`;

export class GithubPublicError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function streak(days: number[]) {
  let cur = 0;
  let best = 0;
  for (const n of days) {
    cur = n > 0 ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}

async function viaGraphql(login: string, token: string): Promise<PlatformDataMap["github"]> {
  const query = `query($login: String!, $from: DateTime!, $to: DateTime!) { user(login: $login) { login contributionsCollection(from: $from, to: $to) {
    totalCommitContributions totalPullRequestContributions totalRepositoriesWithContributedCommits
    contributionCalendar { totalContributions weeks { contributionDays { contributionCount } } }
    commitContributionsByRepository(maxRepositories: 25) { repository { primaryLanguage { name } } contributions { totalCount } }
  } } }`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": UA },
    body: JSON.stringify({ query, variables: { login, from: `${FROM}T00:00:00Z`, to: new Date(Math.min(Date.now(), Date.parse(`${TO}T23:59:59Z`))).toISOString() } }),
    cache: "no-store",
  });
  type Res = { data?: { user: null | { login: string; contributionsCollection: {
    totalCommitContributions: number; totalPullRequestContributions: number; totalRepositoriesWithContributedCommits: number;
    contributionCalendar: { totalContributions: number; weeks: { contributionDays: { contributionCount: number }[] }[] };
    commitContributionsByRepository: { repository: { primaryLanguage: { name: string } | null }; contributions: { totalCount: number } }[];
  } } }; errors?: { message: string }[] };
  const json = (await res.json()) as Res;
  if (!json.data?.user) throw new GithubPublicError(json.errors?.[0]?.message ?? `No GitHub user named ${login}.`, 404);
  const c = json.data.user.contributionsCollection;
  const days = c.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => d.contributionCount));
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
    longestStreak: streak(days),
    calendar: days.slice(-364),
    login: json.data.user.login,
  };
}

async function rest<T>(path: string): Promise<T | null> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", "User-Agent": UA },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) throw new GithubPublicError("That GitHub user doesn't exist.", 404);
  return res.ok ? ((await res.json()) as T) : null;
}

async function viaPublic(login: string): Promise<PlatformDataMap["github"]> {
  const user = await rest<{ login: string }>(`/users/${login}`);
  const canonical = user?.login ?? login;

  const html = await fetch(`https://github.com/users/${canonical}/contributions?from=${FROM}&to=${TO}`, {
    headers: { "User-Agent": UA, Accept: "text/html" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  }).then((r) => (r.ok ? r.text() : ""));
  if (!html) throw new GithubPublicError("GitHub didn't return a contribution calendar for that user.", 502);

  // <td data-date="2026-01-05" id="contribution-day-component-0-1" data-level="2">  +  <tool-tip for="…">3 contributions on …</tool-tip>
  const tips = new Map<string, number>();
  for (const m of html.matchAll(/<tool-tip[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = /^No contributions/i.test(m[2]) ? 0 : Number.parseInt(m[2].replace(/,/g, ""), 10);
    if (Number.isFinite(n)) tips.set(m[1], n);
  }
  const cells: { date: string; count: number }[] = [];
  for (const m of html.matchAll(/<td\b[^>]*>/g)) {
    const tag = m[0];
    const date = tag.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
    if (!date || !date.startsWith(String(WRAP_YEAR))) continue;
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const level = Number(tag.match(/data-level="(\d)"/)?.[1] ?? 0);
    cells.push({ date, count: id && tips.has(id) ? tips.get(id)! : level * 2 });
  }
  cells.sort((a, b) => a.date.localeCompare(b.date));
  const days = cells.map((c) => c.count);

  const range = `${FROM}..${TO}`;
  // Commit search counts every fork and mirror (millions for popular authors), so commits are derived
  // from the calendar instead: contributions minus PRs is a close, conservative estimate.
  const [prs, repos] = await Promise.all([
    rest<{ total_count: number }>(`/search/issues?q=${encodeURIComponent(`author:${canonical} type:pr created:${range}`)}&per_page=1`).catch(() => null),
    rest<{ language: string | null; pushed_at: string; fork: boolean }[]>(`/users/${canonical}/repos?per_page=100&sort=pushed`).catch(() => null),
  ]);
  const active = (repos ?? []).filter((r) => !r.fork && r.pushed_at?.startsWith(String(WRAP_YEAR)));
  const langs = new Map<string, number>();
  for (const r of active) if (r.language) langs.set(r.language, (langs.get(r.language) ?? 0) + 1);

  const contributions = days.reduce((s, n) => s + n, 0);
  const prCount = Math.min(prs?.total_count ?? 0, contributions);
  return {
    contributions,
    commits: Math.max(0, contributions - prCount),
    prs: prCount,
    repos: active.length,
    topLanguage: [...langs.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Polyglot",
    longestStreak: streak(days),
    calendar: days.slice(-364),
    login: canonical,
  };
}

export async function fetchGithubPublic(rawLogin: string): Promise<PlatformDataMap["github"]> {
  const login = rawLogin.trim().replace(/^@/, "").replace(/^https?:\/\/github\.com\//i, "").replace(/\/.*$/, "");
  if (!LOGIN_RE.test(login)) throw new GithubPublicError("That doesn't look like a GitHub username.");
  const token = process.env.GITHUB_TOKEN;
  return token ? viaGraphql(login, token) : viaPublic(login);
}
