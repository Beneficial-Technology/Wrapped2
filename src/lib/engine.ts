import {
  PLATFORMS,
  WRAP_YEAR,
  type MetaInsight,
  type PlatformDataMap,
  type PlatformId,
  type WrapSnapshot,
} from "./types";

/** Hours of attention each platform represents. Estimates are documented inline. */
export function hoursFor<P extends PlatformId>(platform: P, data: PlatformDataMap[P] | undefined): number {
  if (!data) return 0;
  switch (platform) {
    case "spotify":
      return (data as PlatformDataMap["spotify"]).minutes / 60;
    case "github": {
      // ~35 min of focused work per contribution is a conservative proxy.
      return ((data as PlatformDataMap["github"]).contributions * 35) / 60;
    }
    case "strava":
      return (data as PlatformDataMap["strava"]).hours;
    case "maps":
      return (data as PlatformDataMap["maps"]).travelHours;
    case "letterboxd":
      return (data as PlatformDataMap["letterboxd"]).hours;
    case "reading":
      return (data as PlatformDataMap["reading"]).hours;
    default:
      return 0;
  }
}

const ARCHETYPE: Record<PlatformId, { noun: string; adj: string }> = {
  spotify: { noun: "Frequency", adj: "Resonant" },
  github: { noun: "Architect", adj: "Compiled" },
  strava: { noun: "Engine", adj: "Kinetic" },
  maps: { noun: "Cartographer", adj: "Nomadic" },
  letterboxd: { noun: "Auteur", adj: "Cinematic" },
  reading: { noun: "Archivist", adj: "Literate" },
};

const TAGLINES: Record<string, string> = {
  spotify: "A streaming service now knows your emotional arc better than your therapist. Telemetry confirmed.",
  github: "You committed more to version control than to most plans. The graph is green. The graph is proud.",
  strava: "You logged every kilometre so a server could tell you that you logged every kilometre.",
  maps: "Your phone kept a perfect diary of everywhere you went. You did not ask it to. Very thorough.",
  letterboxd: "You watched films, then rated them, so the ratings could be turned into this slide.",
  reading: "You read books on purpose, which is rare enough that we made it a statistic.",
};

export function computePersona(hours: Record<PlatformId, number>) {
  const ranked = [...PLATFORMS].filter((p) => hours[p] > 0).sort((a, b) => hours[b] - hours[a]);
  const [first, second] = ranked;
  if (!first) {
    return { name: "The Off-Grid Anomaly", tagline: "No platform has data on you. Statistically suspicious. Admirable, though.", archetype: "none" };
  }
  const total = ranked.reduce((s, p) => s + hours[p], 0);
  const share = hours[first] / total;
  if (!second || share > 0.62) {
    return { name: `The Pure ${ARCHETYPE[first].noun}`, tagline: TAGLINES[first], archetype: first };
  }
  const balanced = ranked.length >= 5 && share < 0.3;
  if (balanced) {
    return {
      name: "The Polymath Signal",
      tagline: "No single app could contain you, so all of them took notes. Surveillance consensus reached.",
      archetype: "polymath",
    };
  }
  return {
    name: `The ${ARCHETYPE[second].adj} ${ARCHETYPE[first].noun}`,
    tagline: TAGLINES[first],
    archetype: `${first}+${second}`,
  };
}

const fmt = (n: number, digits = 0) =>
  n.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** Exactly three cross-platform observations, ranked by how many sources they combine. */
export function computeInsights(p: Partial<PlatformDataMap>, hours: Record<PlatformId, number>): MetaInsight[] {
  const out: MetaInsight[] = [];
  const total = PLATFORMS.reduce((s, k) => s + hours[k], 0);

  if (p.spotify && p.strava && p.strava.hours > 0) {
    const ratio = hours.spotify / p.strava.hours;
    out.push({
      id: "soundtrack",
      title: "Cardio, scored",
      body: `You streamed enough music to soundtrack every Strava session ${fmt(ratio, 1)} times over. Two companies independently confirmed you ran ${fmt(p.strava.distanceKm)} km while listening to ${p.spotify.topArtist}. Neither asked how you felt about it.`,
      stat: `${fmt(ratio, 1)}x`,
      platforms: ["spotify", "strava"],
    });
  }
  if (p.github && p.spotify && p.github.contributions > 0) {
    const perContribution = p.spotify.minutes / p.github.contributions;
    out.push({
      id: "build-tempo",
      title: "Commit tempo",
      body: `Each contribution arrived with roughly ${fmt(perContribution)} minutes of music attached. Your ${p.github.longestStreak}-day ${p.github.topLanguage} streak was, as far as the data can tell, powered by ${p.spotify.topGenre}. Correlation is not causation. It is, however, a slide.`,
      stat: `${fmt(perContribution)} min`,
      platforms: ["github", "spotify"],
    });
  }
  if (p.maps && p.strava && p.maps.distanceKm > 0) {
    const pct = (p.strava.distanceKm / p.maps.distanceKm) * 100;
    out.push({
      id: "self-powered",
      title: "Self-propelled share",
      body: `Your phone logged ${fmt(p.maps.distanceKm)} km across ${p.maps.cities} cities. ${fmt(pct, 1)}% of it was your own legs. The rest was vehicles, which also have apps, which are probably working on a Wrapped.`,
      stat: `${fmt(pct, 1)}%`,
      platforms: ["maps", "strava"],
    });
  }
  if (p.letterboxd && p.reading) {
    const storyHours = p.letterboxd.hours + p.reading.hours;
    out.push({
      id: "story-hours",
      title: "Other people's plots",
      body: `${fmt(storyHours)} hours spent inside stories that were not yours: ${fmt(p.letterboxd.films)} films and ${fmt(p.reading.books)} books. ${p.letterboxd.topFilm} and ${p.reading.topBook} made the cut. Your own plot was tracked separately, by everyone else on this page.`,
      stat: `${fmt(storyHours)} h`,
      platforms: ["letterboxd", "reading"],
    });
  }
  if (p.github && p.letterboxd && p.letterboxd.films > 0) {
    const r = p.github.contributions / p.letterboxd.films;
    out.push({
      id: "screen-split",
      title: "Screen allocation",
      body: `For every film you logged, you shipped about ${fmt(r)} contributions. Your evenings were split between two screens, and both of them were keeping score.`,
      stat: `${fmt(r)}:1`,
      platforms: ["github", "letterboxd"],
    });
  }
  if (total > 0) {
    const pctOfYear = (total / (365 * 16)) * 100;
    const n = PLATFORMS.filter((k) => hours[k] > 0).length;
    out.push({
      id: "waking-share",
      title: "Surveillance consensus",
      body: `${n} separate platforms agree you spent ${fmt(total)} hours, or ${fmt(pctOfYear, 1)}% of your waking year, generating data for them. They have never agreed on anything else.`,
      stat: `${fmt(pctOfYear, 1)}%`,
      platforms: PLATFORMS.filter((k) => hours[k] > 0),
    });
  }
  while (out.length < 3) {
    out.push({
      id: `placeholder-${out.length}`,
      title: "Insufficient surveillance",
      body: "Connect another platform and we will find a correlation here. We always do.",
      stat: "--",
      platforms: [],
    });
  }
  return out.slice(0, 3);
}

export function buildSnapshot(args: {
  slug: string;
  displayName: string;
  platforms: Partial<PlatformDataMap>;
  proof: { verified: boolean; qHash: string | null };
  isDemo: boolean;
}): WrapSnapshot {
  const hoursByPlatform = Object.fromEntries(
    PLATFORMS.map((k) => [k, Math.round(hoursFor(k, args.platforms[k] as never) * 10) / 10]),
  ) as Record<PlatformId, number>;
  const totalHours = Math.round(PLATFORMS.reduce((s, k) => s + hoursByPlatform[k], 0));
  return {
    year: WRAP_YEAR,
    slug: args.slug,
    displayName: args.displayName,
    persona: computePersona(hoursByPlatform),
    totalHours,
    hoursByPlatform,
    platforms: args.platforms,
    insights: computeInsights(args.platforms, hoursByPlatform),
    proof: args.proof,
    isDemo: args.isDemo,
    createdAt: new Date().toISOString(),
  };
}

const SLUG_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export function makeSlug(seed?: string | null): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const rand = Array.from(bytes, (b) => SLUG_ALPHABET[b % SLUG_ALPHABET.length]).join("");
  const base = (seed ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 18);
  return base ? `${base}-${rand.slice(0, 6)}` : rand;
}
