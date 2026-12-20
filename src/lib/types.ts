import { z } from "zod";

export const WRAP_YEAR = 2026;

export const PLATFORMS = ["spotify", "github", "strava", "maps", "letterboxd", "reading"] as const;
export const PlatformId = z.enum(PLATFORMS);
export type PlatformId = z.infer<typeof PlatformId>;

export const ConnectionMode = z.enum(["oauth", "upload", "manual", "demo", "public"]);
export type ConnectionMode = z.infer<typeof ConnectionMode>;

const nonNeg = z.coerce.number().finite().min(0).max(1e9);
const label = z.string().trim().max(120);
const labelList = z.array(label).max(12);

export const SpotifyData = z.object({
  minutes: nonNeg,
  topArtist: label,
  topTrack: label,
  topGenre: label,
  artists: labelList.default([]),
  tracks: labelList.default([]),
  estimated: z.boolean().default(false),
});

export const GithubData = z.object({
  contributions: nonNeg,
  commits: nonNeg,
  prs: nonNeg,
  repos: nonNeg,
  topLanguage: label,
  longestStreak: nonNeg,
  /** 364 daily counts, oldest first. */
  calendar: z.array(z.number().min(0).max(1e5)).max(371).default([]),
  /** Set when pulled from a public profile. */
  login: z.string().trim().max(39).optional(),
  /** True when the login was proven via Proofable ownership-social. */
  ownerVerified: z.boolean().optional(),
  proofQHash: z.string().max(256).optional(),
});

export const StravaData = z.object({
  activities: nonNeg,
  distanceKm: nonNeg,
  hours: nonNeg,
  elevationM: nonNeg,
  longestKm: nonNeg,
  topSport: label,
});

export const MapsData = z.object({
  places: nonNeg,
  cities: nonNeg,
  countries: nonNeg,
  distanceKm: nonNeg,
  topPlace: label,
  travelHours: nonNeg,
});

export const LetterboxdData = z.object({
  films: nonNeg,
  hours: nonNeg,
  avgRating: z.coerce.number().min(0).max(5),
  topFilm: label,
  recent: labelList.default([]),
});

export const ReadingData = z.object({
  books: nonNeg,
  pages: nonNeg,
  articles: nonNeg.default(0),
  hours: nonNeg,
  topBook: label,
  topAuthor: label,
  source: z.enum(["goodreads", "substack", "manual"]).default("manual"),
});

export const PlatformSchemas = {
  spotify: SpotifyData,
  github: GithubData,
  strava: StravaData,
  maps: MapsData,
  letterboxd: LetterboxdData,
  reading: ReadingData,
} as const;

export type PlatformDataMap = {
  spotify: z.infer<typeof SpotifyData>;
  github: z.infer<typeof GithubData>;
  strava: z.infer<typeof StravaData>;
  maps: z.infer<typeof MapsData>;
  letterboxd: z.infer<typeof LetterboxdData>;
  reading: z.infer<typeof ReadingData>;
};

export type AnyPlatformData = PlatformDataMap[PlatformId];

export function parsePlatformData<P extends PlatformId>(platform: P, input: unknown): PlatformDataMap[P] {
  return PlatformSchemas[platform].parse(input) as PlatformDataMap[P];
}

export interface ConnectionSummary {
  platform: PlatformId;
  mode: ConnectionMode;
  updatedAt: string;
  data: AnyPlatformData;
}

export interface MetaInsight {
  id: string;
  title: string;
  body: string;
  stat: string;
  platforms: PlatformId[];
}

export interface WrapSnapshot {
  year: number;
  slug: string;
  displayName: string;
  persona: { name: string; tagline: string; archetype: string };
  totalHours: number;
  hoursByPlatform: Record<PlatformId, number>;
  platforms: Partial<PlatformDataMap>;
  insights: MetaInsight[];
  proof: { verified: boolean; qHash: string | null };
  isDemo: boolean;
  createdAt: string;
}

export const PLATFORM_META: Record<
  PlatformId,
  { name: string; color: string; verb: string; kind: "oauth" | "upload"; accept?: string; uploadHint?: string; multiple?: boolean }
> = {
  spotify: {
    name: "Spotify",
    color: "#B4FF00",
    verb: "listened",
    kind: "oauth",
    accept: ".json,application/json",
    uploadHint: "StreamingHistory JSON files from “Download your data”",
    multiple: true,
  },
  github: { name: "GitHub", color: "#00F0FF", verb: "shipped", kind: "oauth" },
  strava: {
    name: "Strava",
    color: "#FF3B6B",
    verb: "moved",
    kind: "oauth",
    accept: ".csv,text/csv",
    uploadHint: "activities.csv from your Strava archive",
  },
  maps: {
    name: "Maps",
    color: "#FFB703",
    verb: "travelled",
    kind: "upload",
    accept: ".json,application/json",
    uploadHint: "Google Maps Timeline JSON (on-device export or Takeout)",
    multiple: true,
  },
  letterboxd: {
    name: "Letterboxd",
    color: "#9D4EDD",
    verb: "watched",
    kind: "upload",
    accept: ".csv,text/csv",
    uploadHint: "Letterboxd diary.csv or watched.csv",
  },
  reading: {
    name: "Reading",
    color: "#F5F5F0",
    verb: "read",
    kind: "upload",
    accept: ".csv,text/csv",
    uploadHint: "Goodreads library export or Substack CSV",
  },
};
