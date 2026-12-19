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
  const keys = header.map((h) => h.trim());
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
export function parseMapsTimeline(text: string): PlatformDataMap["maps"] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ParseError("That file is not valid JSON.");
  }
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
    topPlace: topPlace.length > 40 ? "Your most-visited place" : topPlace,
    travelHours: Math.round(travelMs / 3_600_000),
  };
}
