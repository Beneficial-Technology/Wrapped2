import type { PlatformDataMap } from "./types";

/** Deterministic PRNG so demo data (and the GitHub heatmap) is stable across renders. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function demoCalendar(): number[] {
  const rand = mulberry32(2026);
  const out: number[] = [];
  for (let d = 0; d < 364; d++) {
    const weekday = d % 7;
    const season = 0.6 + 0.4 * Math.sin((d / 364) * Math.PI * 2 - 1.2);
    const base = weekday === 0 || weekday === 6 ? 0.35 : 1;
    const r = rand();
    out.push(r < 0.12 ? 0 : Math.round(r * 9 * base * season));
  }
  return out;
}

export const DEMO_DATA: PlatformDataMap = {
  spotify: {
    minutes: 48217,
    topArtist: "Fred again..",
    topTrack: "Delilah (pull me out of this)",
    topGenre: "UK garage",
    artists: ["Fred again..", "Jamie xx", "Kaytranada", "Floating Points", "Caribou"],
    tracks: ["Delilah (pull me out of this)", "Gosh", "Intimidated", "Birth4000", "Can't Do Without You"],
    estimated: false,
  },
  github: {
    contributions: 1842,
    commits: 1406,
    prs: 213,
    repos: 37,
    topLanguage: "TypeScript",
    longestStreak: 41,
    calendar: demoCalendar(),
  },
  strava: {
    activities: 186,
    distanceKm: 2140.6,
    hours: 214,
    elevationM: 28410,
    longestKm: 42.2,
    topSport: "Run",
  },
  maps: {
    places: 412,
    cities: 23,
    countries: 7,
    distanceKm: 61840,
    topPlace: "Honolulu",
    travelHours: 268,
  },
  letterboxd: {
    films: 94,
    hours: 181,
    avgRating: 3.7,
    topFilm: "Perfect Days",
    recent: ["Perfect Days", "Past Lives", "The Zone of Interest", "Aftersun", "Dune: Part Two"],
  },
  reading: {
    books: 31,
    pages: 9620,
    articles: 140,
    hours: 264,
    topBook: "The Overstory",
    topAuthor: "Richard Powers",
    source: "manual",
  },
};
