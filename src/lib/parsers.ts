import { WRAP_YEAR, type PlatformDataMap } from "./types";

/** RFC 4180 CSV parser (quoted fields, escaped quotes, CRLF). Returns rows of objects keyed by header. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim() !== ""));
  if (!header) return [];
  const seen = new Map<string, number>();
  const keys = header.map((h) => {
    const k = h.trim();
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n === 1 ? k : `${k}__${n}`;
  });
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

const inYear = (date: string | undefined) => !!date && date.slice(0, 4) === String(WRAP_YEAR);
const num = (v: string | undefined) => {
  const n = Number.parseFloat((v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
function mode(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
}

export class ParseError extends Error {}

/** Letterboxd diary.csv / watched.csv / ratings.csv. Runtime is not exported, so ~115 min per film. */
export function parseLetterboxd(text: string): PlatformDataMap["letterboxd"] {
  const rows = parseCsv(text);
  if (!rows.length || !("Name" in rows[0])) throw new ParseError("Expected a Letterboxd CSV with a Name column.");
  const year = rows.filter((r) => inYear(r["Watched Date"] || r["Date"]));
  if (!year.length) throw new ParseError(`No films logged in ${WRAP_YEAR}.`);
  const rated = year.filter((r) => num(r.Rating) > 0);
  const top = [...rated].sort((a, b) => num(b.Rating) - num(a.Rating))[0] ?? year[0];
  const sorted = [...year].sort((a, b) => (b["Watched Date"] || b.Date).localeCompare(a["Watched Date"] || a.Date));
  return {
    films: year.length,
    hours: Math.round((year.length * 115) / 60),
    avgRating: rated.length ? Math.round((rated.reduce((s, r) => s + num(r.Rating), 0) / rated.length) * 10) / 10 : 0,
    topFilm: top.Name,
    recent: [...new Set(sorted.map((r) => r.Name))].slice(0, 5),
  };
}

/** Goodreads library export or a Substack CSV (posts/reads). */
export function parseReading(text: string): PlatformDataMap["reading"] {
  const rows = parseCsv(text);
  if (!rows.length) throw new ParseError("The CSV is empty.");
  const cols = Object.keys(rows[0]);

  if (cols.includes("Date Read") || cols.includes("Exclusive Shelf")) {
    const read = rows.filter((r) => inYear((r["Date Read"] || "").replace(/\//g, "-")));
    if (!read.length) throw new ParseError(`No books marked read in ${WRAP_YEAR}.`);
    const pages = read.reduce((s, r) => s + num(r["Number of Pages"]), 0) || read.length * 320;
    const top = [...read].sort((a, b) => num(b["My Rating"]) - num(a["My Rating"]))[0];
    return {
      books: read.length,
      pages,
      articles: 0,
      hours: Math.round(pages / 40),
      topBook: top.Title,
      topAuthor: mode(read.map((r) => r.Author)),
      source: "goodreads",
    };
  }

  const dateCol = cols.find((c) => /date|created|published/i.test(c));
  const titleCol = cols.find((c) => /title|subject|name/i.test(c));
  if (!titleCol) throw new ParseError("Expected a Goodreads export or a Substack CSV with a title column.");
  const posts = rows.filter((r) => r[titleCol] && (!dateCol || inYear(r[dateCol])));
  if (!posts.length) throw new ParseError(`No Substack rows dated ${WRAP_YEAR}.`);
  const authorCol = cols.find((c) => /author|publication|newsletter/i.test(c));
  return {
    books: 0,
    pages: 0,
    articles: posts.length,
    hours: Math.round((posts.length * 9) / 60),
    topBook: posts[0][titleCol],
    topAuthor: authorCol ? mode(posts.map((r) => r[authorCol])) : "Substack",
    source: "substack",
  };
}

/* ----------------------------- Google Maps Timeline ----------------------------- */

interface LatLng { lat: number; lng: number }
const toRad = (d: number) => (d * Math.PI) / 180;
function haversineKm(a: LatLng, b: LatLng) {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
function parseLatLng(v: unknown): LatLng | null {
  if (typeof v === "string") {
    const m = v.match(/(-?\d+(?:\.\d+)?)°?,\s*(-?\d+(?:\.\d+)?)/);
    return m ? { lat: Number(m[1]), lng: Number(m[2]) } : null;
  }
  if (v && typeof v === "object") {
    const o = v as Record<string, number>;
    if (typeof o.latitudeE7 === "number") return { lat: o.latitudeE7 / 1e7, lng: o.longitudeE7 / 1e7 };
  }
  return null;
}

type Obj = Record<string, unknown>;
const get = (o: unknown, ...keys: string[]): unknown =>
  keys.reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Obj)[k] : undefined), o);

/**
 * Handles both the on-device export ({ semanticSegments: [...] }) and legacy Takeout monthly files
 * ({ timelineObjects: [...] }). Cities come from addresses when present, otherwise ~25 km grid cells.
 */
export function parseMapsTimeline(input: string | string[]): PlatformDataMap["maps"] {
  const texts = Array.isArray(input) ? input : [input];
  const merged: { semanticSegments: Obj[]; timelineObjects: Obj[] } = { semanticSegments: [], timelineObjects: [] };
  for (const text of texts) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new ParseError("One of those files is not valid JSON.");
    }
    merged.semanticSegments.push(...(((get(parsed, "semanticSegments") as Obj[] | undefined) ?? [])));
    merged.timelineObjects.push(...(((get(parsed, "timelineObjects") as Obj[] | undefined) ?? [])));
  }
  const json: unknown = merged;
  const places = new Map<string, number>();
  const cities = new Set<string>();
  const countries = new Set<string>();
  let distanceKm = 0;
  let travelMs = 0;
  const cell = (p: LatLng) => `${Math.round(p.lat * 4) / 4},${Math.round(p.lng * 4) / 4}`;

  const segments = (get(json, "semanticSegments") as Obj[] | undefined) ?? [];
  for (const s of segments) {
    if (!inYear(String(s.startTime ?? ""))) continue;
    const visit = s.visit as Obj | undefined;
    const act = s.activity as Obj | undefined;
    if (visit) {
      const id = String(get(visit, "topCandidate", "placeId") ?? "");
      const loc = parseLatLng(get(visit, "topCandidate", "placeLocation", "latLng"));
      if (id) places.set(id, (places.get(id) ?? 0) + 1);
      if (loc) cities.add(cell(loc));
    }
    if (act) {
      const m = Number(act.distanceMeters ?? 0);
      const a = parseLatLng(get(act, "start", "latLng"));
      const b = parseLatLng(get(act, "end", "latLng"));
      distanceKm += m > 0 ? m / 1000 : a && b ? haversineKm(a, b) : 0;
      const t0 = Date.parse(String(s.startTime));
      const t1 = Date.parse(String(s.endTime));
      if (t1 > t0) travelMs += t1 - t0;
    }
  }

  const objects = (get(json, "timelineObjects") as Obj[] | undefined) ?? [];
  for (const o of objects) {
    const pv = o.placeVisit as Obj | undefined;
    const as = o.activitySegment as Obj | undefined;
    if (pv) {
      const start = String(get(pv, "duration", "startTimestamp") ?? "");
      if (start && !inYear(start)) continue;
      const name = String(get(pv, "location", "name") ?? get(pv, "location", "placeId") ?? "");
      const address = String(get(pv, "location", "address") ?? "");
      if (name) places.set(name, (places.get(name) ?? 0) + 1);
      const parts = address.split(",").map((x) => x.trim()).filter(Boolean);
      if (parts.length >= 2) {
        cities.add(parts[parts.length - 2].replace(/\d+/g, "").trim());
        countries.add(parts[parts.length - 1]);
      } else {
        const loc = parseLatLng(get(pv, "location"));
        if (loc) cities.add(cell(loc));
      }
    }
    if (as) {
      const start = String(get(as, "duration", "startTimestamp") ?? "");
      if (start && !inYear(start)) continue;
      distanceKm += Number(as.distance ?? 0) / 1000;
      const t0 = Date.parse(start);
      const t1 = Date.parse(String(get(as, "duration", "endTimestamp") ?? ""));
      if (t1 > t0) travelMs += t1 - t0;
    }
  }

  if (!places.size && distanceKm === 0) throw new ParseError(`No ${WRAP_YEAR} timeline entries found.`);
  const topPlace = [...places.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Unknown";
  return {
    places: places.size,
    cities: cities.size,
    countries: countries.size || Math.max(1, Math.round(cities.size / 6)),
    distanceKm: Math.round(distanceKm),
    // On-device exports carry Google place IDs (e.g. "ChIJN1t_…"), not names.
    topPlace: topPlace.length > 40 || /^[A-Za-z0-9_-]{16,}$/.test(topPlace) ? "Your most-visited place" : topPlace,
    travelHours: Math.round(travelMs / 3_600_000),
  };
}

/* ------------------------------- Spotify export ------------------------------- */

interface Play { ts: string; artist: string; track: string; ms: number }

/**
 * Spotify "Download your data". Accepts any mix of:
 *  - Account data: StreamingHistory_music_*.json  [{ endTime, artistName, trackName, msPlayed }]
 *  - Extended history: Streaming_History_Audio_*.json  [{ ts, master_metadata_album_artist_name, master_metadata_track_name, ms_played }]
 * Genre is not in either export, so it stays editable.
 */
export function parseSpotifyHistory(input: string | string[]): PlatformDataMap["spotify"] {
  const texts = Array.isArray(input) ? input : [input];
  const plays: Play[] = [];
  for (const text of texts) {
    let rows: unknown;
    try {
      rows = JSON.parse(text);
    } catch {
      throw new ParseError("One of those files is not valid JSON.");
    }
    if (!Array.isArray(rows)) continue;
    for (const r of rows as Obj[]) {
      const ts = String(r.ts ?? r.endTime ?? "");
      const artist = String(r.master_metadata_album_artist_name ?? r.artistName ?? "");
      const track = String(r.master_metadata_track_name ?? r.trackName ?? "");
      const ms = Number(r.ms_played ?? r.msPlayed ?? 0);
      if (ts && artist && track && ms > 0) plays.push({ ts, artist, track, ms });
    }
  }
  if (!plays.length) throw new ParseError("No plays found. Upload StreamingHistory_music_*.json or Streaming_History_Audio_*.json files.");
  const year = plays.filter((p) => inYear(p.ts));
  if (!year.length) throw new ParseError(`Those files have no plays from ${WRAP_YEAR}.`);
  const byArtist = new Map<string, number>();
  const byTrack = new Map<string, number>();
  for (const p of year) {
    byArtist.set(p.artist, (byArtist.get(p.artist) ?? 0) + p.ms);
    const key = `${p.track}\u0000${p.artist}`;
    byTrack.set(key, (byTrack.get(key) ?? 0) + p.ms);
  }
  const artists = [...byArtist.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a);
  const tracks = [...byTrack.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k.split("\u0000")[0]);
  return {
    minutes: Math.round(year.reduce((s, p) => s + p.ms, 0) / 60_000),
    topArtist: artists[0],
    topTrack: tracks[0],
    topGenre: "Unlisted (edit me)",
    artists: artists.slice(0, 5),
    tracks: tracks.slice(0, 5),
    estimated: false,
  };
}

/* -------------------------------- Strava export -------------------------------- */

/**
 * Strava bulk export activities.csv. The file repeats some headers: the first "Distance" is in the
 * athlete's display unit (km or mi), the second is metres; "Elevation Gain" is metres.
 */
export function parseStravaActivities(text: string): PlatformDataMap["strava"] {
  const rows = parseCsv(text);
  if (!rows.length || !("Activity Date" in rows[0])) throw new ParseError("Expected Strava's activities.csv (it has an Activity Date column).");
  const year = rows.filter((r) => new RegExp(`\\b${WRAP_YEAR}\\b`).test(r["Activity Date"]));
  if (!year.length) throw new ParseError(`No activities dated ${WRAP_YEAR}.`);
  const metres = (r: Record<string, string>) => ("Distance__2" in r && num(r["Distance__2"]) > 0 ? num(r["Distance__2"]) : num(r["Distance"]) * 1000);
  const seconds = (r: Record<string, string>) => num(r["Moving Time"]) || num(r["Elapsed Time__2"]) || num(r["Elapsed Time"]);
  const sports = new Map<string, number>();
  for (const r of year) sports.set(r["Activity Type"] || "Workout", (sports.get(r["Activity Type"] || "Workout") ?? 0) + seconds(r));
  return {
    activities: year.length,
    distanceKm: Math.round(year.reduce((s, r) => s + metres(r), 0) / 100) / 10,
    hours: Math.round(year.reduce((s, r) => s + seconds(r), 0) / 3600),
    elevationM: Math.round(year.reduce((s, r) => s + num(r["Elevation Gain"]), 0)),
    longestKm: Math.round(Math.max(0, ...year.map(metres)) / 100) / 10,
    topSport: [...sports.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Workout",
  };
}

/** Client-side entry point: parse the chosen files for a platform. Raw files never leave the browser. */
export async function parseExport(platform: string, files: File[]) {
  const texts = await Promise.all(files.map((f) => f.text()));
  switch (platform) {
    case "spotify":
      return parseSpotifyHistory(texts);
    case "strava":
      return parseStravaActivities(texts[0]);
    case "maps":
      return parseMapsTimeline(texts);
    case "letterboxd":
      return parseLetterboxd(texts[0]);
    case "reading":
      return parseReading(texts[0]);
    default:
      throw new ParseError("This platform does not take uploads.");
  }
}
