/** The stored postings (job_scraper/seen_jobs.json): their keys and links, reading and writing the file, and the search
 *  settings (radar/scrape.json) with their word filters. Imports nothing of Radar's but the data folder: every part of
 *  Radar can use it without pulling in the search itself. */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root";
import { DATA_DIR, mtime, readJson, replaceFile } from "./store";

export const SEEN = join(ROOT, "job_scraper", "seen_jobs.json");

/** Port of tools/job_key.py make_key(): the canonical seen_jobs.json key. Must stay byte-identical. */
export const sha6 = (s: string) => new Bun.CryptoHasher("sha1").update(s).digest("hex").slice(0, 6);
export function slugify(text: string): string {
  if (!text) return "";
  return String(text).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function lostLetters(text: string): boolean {
  if (!text) return false;
  for (const ch of String(text).normalize("NFKD")) {
    if (ch.charCodeAt(0) < 128 || !/\p{L}/u.test(ch)) continue;
    if (!/\p{Script=Latin}/u.test(ch)) return true;
  }
  return false;
}
const capSlug = (slug: string, limit: number) => slug.length <= limit ? slug : `${slug.slice(0, limit).replace(/-+$/, "")}-${sha6(slug)}`;
/** Link parameters that only track the visit. The window has the same list (canonLink in web/02-core.js; a test keeps them equal). */
export const LINK_NOISE = /^(utm_.*|ref|refid|referrer|trk.*|tracking.*|src|source|origin|position|pagenum|page|lang|locale|gclid|fbclid|msclkid|mc_[a-z]+|_ga|si|from|campaign.*|sort|start|geoid|f_[a-z]+|keywords|location)$/i;
/** A posting's address without what only tracks the visit: parameters that say which posting it is (?jobId=, ?gh_jid=) are kept. */
export function canonUrl(raw: string): string {
  let u: URL; try { u = new URL(String(raw).trim()); } catch { return String(raw ?? "").split("#")[0]; }
  const kept = [...u.searchParams].filter(([k]) => !LINK_NOISE.test(k)).sort(([a], [b]) => a.localeCompare(b));
  const q = new URLSearchParams(kept).toString();
  return `${u.origin.toLowerCase()}${u.pathname.replace(/\/+$/, "")}${q ? "?" + q : ""}`;
}
const town = (loc: any) => String(loc ?? "").split(/[,(]/)[0].trim().toLowerCase();
/** The key for a posting found now: the usual company_title one, unless that key already holds the same job somewhere else
 *  (another town): then it gets its own key. Keys already stored never change. Null when it is already stored. */
export function newPostingKey(seen: Record<string, any>, company: string, title: string, url: string, location: any): string | null {
  const base = makeJobKey(company, title, url), had = seen[base];
  if (!had) return base;
  if (url && had.url && canonUrl(had.url) === canonUrl(url)) return null;
  if (!town(location) || !town(had.location) || town(location) === town(had.location)) return null; // same job, maybe from another site
  const key = `${base}-${sha6(canonUrl(url) || town(location))}`;
  return seen[key] ? null : key;
}
export function makeJobKey(company: string, title: string, url = ""): string {
  let companySlug = capSlug(slugify(company), 40);
  if (!companySlug || lostLetters(company)) {
    const name = String(company ?? "").trim().normalize("NFC").toLowerCase().replace(/ß/g, "ss");
    const digest = sha6(name);
    companySlug = !name ? "unknown-company" : companySlug ? `${companySlug}-${digest}` : `company-${digest}`;
  }
  let titleSlug = capSlug(slugify(title), 60);
  if (!titleSlug || lostLetters(title)) {
    const fragment = titleSlug; const m = /(\d{6,})/.exec(url || "");
    if (m) titleSlug = fragment ? `${fragment}-${m[1]}` : m[1];
    else {
      const basis = slugify(String(title || url || "").normalize("NFKD"));
      const digest = sha6(url ? String(url) : String(title));
      titleSlug = fragment ? `${fragment}-${digest}` : (basis || `untitled-${digest}`);
    }
  }
  return `${companySlug}_${titleSlug}`;
}

let seenCache: { mtime: number; doc: any } | null = null;
export function readSeen(): any {
  const mt = mtime(SEEN);
  if (seenCache && seenCache.mtime === mt) return seenCache.doc;
  const doc = readJson<any>(SEEN, { seen: {} }); if (!doc.seen) doc.seen = {};
  seenCache = { mtime: mt, doc }; return doc;
}
export function writeSeen(doc: any) {
  mkdirSync(join(ROOT, "job_scraper"), { recursive: true });
  const tmp = SEEN + ".radar-tmp"; writeFileSync(tmp, JSON.stringify(doc, null, 2), "utf8"); replaceFile(tmp, SEEN); seenCache = null;
}
export const OPEN_JOB = ["new", "ranked", "applied"];

export const SCRAPE_CFG = join(DATA_DIR, "scrape.json");
export const SCRAPE_PORTALS = ["linkedin", "freehire", "company-boards", "workwithindies", "tecnoempleo", "eures", "remote-boards", "gamesjobsindex"];
export const foldText = (x: string) => String(x ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** A filter typed in the app: either plain words ("senior, becario") or, with | ( ) or a backslash, a regular expression. */
export function matcher(filter: string): (text: string) => boolean {
  if (/[|()\\]/.test(filter)) { const re = new RegExp(filter, "i"); return t => re.test(t); }
  const words = filter.split(/[,;\n]/).map(w => foldText(w).trim()).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return () => false;
  const re = new RegExp(`(^|[^a-z0-9])(${words.join("|")})(?![a-z0-9])`); return t => re.test(foldText(t));
}
/** A game company: its programming roles count even when the title does not say "game" (opt-in: companyInclude). */
const GAME_COMPANY = /\b(games?|gaming|game studios?|studios?|interactive|entertainment|videojuegos)\b/i;
const PROGRAMMING_TITLE = /\b(programmers?|engineers?|developers?|desarrollador(a|es)?|programador(a|es)?|coders?)\b/i;
export function classifyPosting(title: string, location: string | null, cfg: { include?: string; exclude?: string; excludePlaces?: string; companyInclude?: boolean } = {}, company = ""): boolean {
  if (cfg.exclude && matcher(cfg.exclude)(title)) return false;
  // With no filter of their own, everything the portals answer is shown (the list puts the closest titles first).
  if (cfg.include && !matcher(cfg.include)(title) && !(cfg.companyInclude && GAME_COMPANY.test(company) && PROGRAMMING_TITLE.test(title))) return false;
  const loc = String(location ?? "");
  if (loc && cfg.excludePlaces && matcher(cfg.excludePlaces)(loc) && !/remote|remoto|anywhere|europe|eu\b/i.test(loc)) return false;
  return true;
}
export type ScrapeCfg = { paused?: string[]; wide?: boolean; autoTriage?: boolean; firstLook?: boolean; titleNet?: boolean; lastRunAt?: string | null; lastRun?: any; include?: string; exclude?: string; sources: Record<string, any> };
export function readScrapeCfg(): ScrapeCfg {
  const c = readJson<ScrapeCfg>(SCRAPE_CFG, { sources: {} }); if (!c.sources) c.sources = {}; return c;
}
