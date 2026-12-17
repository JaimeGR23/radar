// Games Jobs Index (gamesjobsindex.com): game studio listings, read from the board's own data file with the
// owner's permission (2026-12-09), on these terms: personal job search only, nothing republished, no training,
// no rebuilding the index, credit with a link. The file changes once a day (about 07:30 UK time): Radar asks at
// most once per board day, sends a User-Agent naming the app, and downloads only when the file has changed.

import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pkg from "../../../package.json";

export const FEED = "https://gamesjobsindex.com/jobs.json";
export const CREDIT = "Game studio listings from Games Jobs Index";
export const USER_AGENT = `Radar/${pkg.version} (+https://github.com/JaimeGR23/radar)`;
const SCHEMA = 1;

export type Listing = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  country: string | null;
  remote: boolean;
  url: string;
  date: string | null;
};

/** The board's day: it changes at 08:00 UK time, when the morning's list is surely out. */
export function boardDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(now.getTime() - 8 * 3600e3),
  );
}

/** Only the fields Radar needs, read loosely: the file is the board's own and its fields change now and then. */
export function readListings(doc: any): { rows: Listing[]; warning?: string } {
  const records = Array.isArray(doc?.records) ? doc.records : null;
  if (!records) throw new Error("Games Jobs Index: the file has no list of jobs (its format may have changed)");
  const v = Number(doc?._meta?.schema_version);
  const rows: Listing[] = [];
  for (const r of records) {
    const title = String(r?.title ?? "").trim(),
      url = String(r?.source_url ?? r?.url ?? "").trim();
    if (!title || !/^https?:\/\//.test(url)) continue;
    const date = [r?.first_seen, r?.posted_at].map(d => String(d ?? "")).find(d => /^\d{4}-\d{2}-\d{2}/.test(d));
    rows.push({
      id: String(r?.id ?? url),
      title,
      company: String(r?.company ?? "").trim(),
      location: String(r?.location ?? "").trim() || null,
      country: /^[A-Z]{2}$/i.test(String(r?.country ?? "")) ? String(r.country).toUpperCase() : null,
      remote: r?.remote === true || /remote/i.test(String(r?.workplace ?? "")),
      url,
      date: date ? date.slice(0, 10) : null,
    });
  }
  return {
    rows,
    ...(v !== SCHEMA
      ? { warning: `Games Jobs Index schema_version is ${doc?._meta?.schema_version ?? "missing"}, Radar knows ${SCHEMA}` }
      : {}),
  };
}

type Meta = { etag?: string; modified?: string; day?: string; failed?: { day: string; at: string; why: string } };
/** The list, from the copy on this computer when it is from this board day, else asked again (only sent when it changed). */
export async function loadBoard(
  dir: string,
  now = new Date(),
  get: typeof fetch = fetch,
): Promise<{ doc: any; from: "cache" | "fresh" | "unchanged" | "stale"; warning?: string }> {
  mkdirSync(dir, { recursive: true });
  // two searches at once ask only once: the second waits for the first and then reads its copy
  const lock = join(dir, "gamesjobsindex.lock");
  for (let i = 0; ; i++) {
    try {
      mkdirSync(lock);
      break;
    } catch {
      try {
        if (Date.now() - statSync(lock).mtimeMs > 120000) {
          rmSync(lock, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      } // left behind by a search that crashed
      if (i > 240) throw new Error("Games Jobs Index: another search is still reading it");
      await Bun.sleep(500);
    }
  }
  try {
    return await loadOnce(dir, now, get);
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}
async function loadOnce(
  dir: string,
  now: Date,
  get: typeof fetch,
): Promise<{ doc: any; from: "cache" | "fresh" | "unchanged" | "stale"; warning?: string }> {
  const file = join(dir, "gamesjobsindex.json"),
    metaFile = join(dir, "gamesjobsindex.meta.json");
  const meta: Meta = existsSync(metaFile) ? JSON.parse(readFileSync(metaFile, "utf8")) : {};
  const have = existsSync(file),
    day = boardDay(now);
  const cached = () => JSON.parse(readFileSync(file, "utf8"));
  if (have && meta.day === day) return { doc: cached(), from: "cache" };
  // it failed earlier today (down, or a file Radar cannot read): the copy it has serves until the next board day. With
  // no copy at all, it tries again after an hour. Either way the site is not asked again at every search.
  const failedAt = meta.failed?.day === day ? Date.parse(meta.failed.at) : NaN;
  if (Number.isFinite(failedAt) && (have || now.getTime() - failedAt < 3600000)) {
    if (have)
      return {
        doc: cached(),
        from: "stale",
        warning: `Games Jobs Index could not be read earlier today (${meta.failed!.why}): using the copy from ${meta.day ?? "before"} until tomorrow`,
      };
    throw new Error(`Games Jobs Index could not be read earlier today (${meta.failed!.why}); it is tried again an hour later`);
  }
  const headers: Record<string, string> = { "User-Agent": USER_AGENT, Accept: "application/json" };
  if (have && meta.etag) headers["If-None-Match"] = meta.etag;
  if (have && meta.modified) headers["If-Modified-Since"] = meta.modified;
  try {
    const r = await get(FEED, { headers, signal: AbortSignal.timeout(60000) });
    if (r.status === 304 && have) {
      writeFileSync(metaFile, JSON.stringify({ ...meta, day }));
      return { doc: cached(), from: "unchanged" };
    }
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text(),
      doc = JSON.parse(text);
    readListings(doc); // a file Radar cannot read does not replace a good copy
    writeFileSync(file, text);
    writeFileSync(
      metaFile,
      JSON.stringify({ etag: r.headers.get("etag") ?? undefined, modified: r.headers.get("last-modified") ?? undefined, day }),
    );
    return { doc, from: "fresh" };
  } catch (e: any) {
    try {
      writeFileSync(
        metaFile,
        JSON.stringify({ ...meta, failed: { day, at: now.toISOString(), why: String(e?.message ?? e).slice(0, 120) } }),
      );
    } catch {}
    if (have)
      return {
        doc: cached(),
        from: "stale",
        warning: `Games Jobs Index could not be reached (${e?.message ?? e}): using the copy from ${meta.day ?? "before"}`,
      };
    throw e;
  }
}

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean);
const EU = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE".split(" ");
const EEA = [...EU, "NO", "IS", "LI", "CH"];
let names: Map<string, string> | null = null;
/** Country name (English or Spanish, also the country part of "Town, Country") to its two-letter code. */
function countryCode(place: string): string[] {
  if (!names) {
    names = new Map();
    for (const lang of ["en", "es"]) {
      const d = new Intl.DisplayNames(lang, { type: "region", fallback: "none" });
      for (let a = 65; a < 91; a++)
        for (let b = 65; b < 91; b++) {
          const c = String.fromCharCode(a, b),
            n = d.of(c);
          if (n && n !== c) names.set(fold(n), c);
        }
    }
  }
  const last = fold(place.split(",").pop() ?? place).trim();
  if (/^(european union|union europea|eu|ue)$/.test(last)) return EU;
  if (/^(europe|europa|eea|emea)$/.test(last)) return EEA;
  const c = names.get(last) ?? (/^[a-z]{2}$/.test(last) ? last.toUpperCase() : undefined);
  return c ? [c] : [];
}

/** Where the person can work: the countries of their places. Empty means anywhere. */
export const countriesOf = (places: string[]) => new Set(places.flatMap(countryCode));

/** A query ("engine programmer") matches a title holding all its words, in any order; one query is enough. No queries: all. */
export function titleMatches(title: string, queries: string[]): boolean {
  if (!queries.length) return true;
  const have = new Set(words(title));
  return queries.some(q => {
    const w = words(q);
    return w.length > 0 && w.every(x => have.has(x));
  });
}

/** In one of their countries, or remote without a country outside them; no country known: kept, Claude reads the posting. */
export function placeFits(l: Listing, countries: Set<string>): boolean {
  if (!countries.size) return true;
  if (l.country) return countries.has(l.country);
  return true;
}
