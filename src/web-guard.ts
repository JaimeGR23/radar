/** What a run that holds the person's data may open on the web (issue #73). The application run, its reviewer and the
 *  interview preparation read text written by strangers (the posting, web pages) and have the profile in front of them:
 *  a bare WebFetch would let a hidden instruction send that profile out in an address (https://x.example/?d=<profile>).
 *  An address can only carry their data if the model wrote it. So WebFetch opens only addresses that came from the web
 *  itself in this run, which nobody could have filled with their data beforehand:
 *  - a result of a WebSearch of this run (recorded after each search, see recordWeb),
 *  - where such a page redirects,
 *  - the posting's own link (given by Radar),
 *  - and plain pages of the company's own site (its name is the site's name: larian.com for Larian Studios), short and
 *    without "?", so a guess such as /careers works.
 *  At most WEB_FETCH_LIMIT pages a run. Kept free of other imports: it runs inside `Radar --guard` (command-guard.ts). */
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type WebScope = { company?: string; posting?: string };
export const WEB_FETCH_LIMIT = 30;
/** A run's record lives outside the data folder, where the run itself can write (it must not add addresses to it). */
const DIR = () => join(tmpdir(), "radar-web-guard");
const HOURS = 6 * 3600e3; // a study chat goes on for days: its page count starts again after a quiet while

/** One address as it is compared: https, host in lowercase without "www.", no "#..." and no final "/". Null when it is not a plain web address. */
export function canonical(u: string): string | null {
  let x: URL;
  try {
    x = new URL(String(u));
  } catch {
    return null;
  }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password) return null;
  const port = x.port && !["80", "443"].includes(x.port) ? `:${x.port}` : "";
  return `https://${x.hostname.toLowerCase().replace(/^www\./, "")}${port}${x.pathname.replace(/\/+$/, "")}${x.search}`;
}

/* ---------------- the company's own site ---------------- */
const GENERIC = new Set([
  "the",
  "and",
  "of",
  "de",
  "del",
  "la",
  "el",
  "los",
  "las",
  "y",
  "et",
  "und",
  "studio",
  "studios",
  "games",
  "game",
  "gaming",
  "group",
  "grupo",
  "software",
  "technologies",
  "technology",
  "tech",
  "solutions",
  "systems",
  "sistemas",
  "interactive",
  "entertainment",
  "labs",
  "lab",
  "digital",
  "global",
  "international",
  "company",
  "corporation",
  "corp",
  "inc",
  "ltd",
  "llc",
  "gmbh",
  "ag",
  "sa",
  "sl",
  "slu",
  "sau",
  "plc",
  "bv",
  "ab",
  "oy",
  "srl",
  "spa",
  "co",
]);
/** The names the company's own site may have: the whole name run together, without its generic words, and its first own word. */
export function siteNames(company: string): string[] {
  const words = String(company ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const own = words.filter(w => !GENERIC.has(w));
  return [...new Set([words.join(""), own.join(""), own[0] ?? ""])].filter(n => n.length >= 3);
}
/** The name of a site: "larian" for careers.larian.com, "qualcomm" for qualcomm.co.uk. */
export function siteName(host: string): string {
  const labels = host.toLowerCase().replace(/\.$/, "").split(".");
  if (labels.length < 2) return "";
  labels.pop();
  if (labels.length >= 2 && ["co", "com", "org", "net", "ac", "gov", "gob", "edu", "or", "ne"].includes(labels[labels.length - 1]))
    labels.pop();
  return (labels.pop() ?? "").replace(/-/g, "");
}
/** A plain page of the company's own site: default port, no "?", short parts (nothing that could carry a text). */
export function companyPage(url: URL, company: string): boolean {
  const names = siteNames(company);
  if (!names.length) return false;
  if (url.port || url.search || url.pathname.length > 120) return false;
  if (url.hostname.split(".").some(l => l.length > 40) || url.pathname.split("/").some(p => p.length > 60)) return false;
  return names.includes(siteName(url.hostname));
}

/** Why this page is refused, or null to open it. `seen`: the canonical addresses the web gave this run. */
export function fetchRefusal(raw: string, seen: Set<string>, scope: WebScope, fetched: number): string | null {
  const c = canonical(raw);
  if (!c) return "Radar opens only plain https:// web addresses.";
  if (fetched >= WEB_FETCH_LIMIT) return `This run has opened ${WEB_FETCH_LIMIT} pages, Radar's limit: go on with what you have.`;
  if (seen.has(c) || (scope.posting && canonical(scope.posting) === c)) return null;
  if (scope.company && companyPage(new URL(raw), scope.company)) return null;
  return (
    "Radar opens only pages that a WebSearch of this run returned, the posting's own link and plain pages of the company's own site (no \"?\"). " +
    "Search for what you need with WebSearch, then open a result. Never build an address yourself."
  );
}

/* ---------------- the record of one run ---------------- */
const fileOf = (sid: string) => (/^[\w-]{1,100}$/.test(sid) ? join(DIR(), `${sid}.txt`) : null);
/** Lines "u <address>" (given by the web) and "f <time> <address>" (opened). Appended only, so a search and a fetch at
 *  the same moment (the reviewer runs beside the main run) never lose each other's lines. */
function readRecord(file: string): { seen: Set<string>; fetched: number } {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {}
  const seen = new Set<string>();
  let fetched = 0;
  const since = Date.now() - HOURS;
  for (const line of text.split("\n")) {
    if (line.startsWith("u ")) seen.add(line.slice(2));
    else if (line.startsWith("f ") && Number(line.split(" ")[1]) > since) fetched++;
  }
  return { seen, fetched };
}
function add(file: string, lines: string[]) {
  if (!lines.length) return;
  mkdirSync(DIR(), { recursive: true });
  appendFileSync(file, lines.map(l => l.replace(/[\r\n]/g, "") + "\n").join(""));
}
/** Records of runs that ended days ago go. */
function tidy() {
  try {
    const old = Date.now() - 2 * 864e5;
    for (const f of readdirSync(DIR())) {
      const p = join(DIR(), f);
      if (statSync(p).mtimeMs < old) rmSync(p, { force: true });
    }
  } catch {}
}

/** The addresses a search returned: only the results' own links, never the text around them (it can repeat the query, which the model wrote). */
export function searchLinks(response: any): string[] {
  const out: string[] = [];
  for (const r of Array.isArray(response?.results) ? response.results : [])
    for (const c of Array.isArray(r?.content) ? r.content : []) if (typeof c?.url === "string") out.push(c.url);
  return out;
}
/** Where a page redirects, when WebFetch stopped there (another site): "Redirect URL (...): https://...". */
export function redirectOf(response: any): string | null {
  if (!(Number(response?.code) >= 300 && Number(response?.code) < 400)) return null;
  return /Redirect URL[^:\n]*:\s*(https?:\/\/\S+)/.exec(String(response?.result ?? ""))?.[1] ?? null;
}

/** Claude Code's hook for WebSearch and WebFetch: before a fetch, deny or nothing; after a search or a redirect, record. */
export function webHook(ev: any, scope: WebScope, deny: (why: string) => string): string {
  const file = fileOf(String(ev?.session_id ?? "")),
    url = String(ev?.tool_input?.url ?? "");
  if (ev?.hook_event_name === "PostToolUse") {
    if (!file) return "";
    try {
      if (ev.tool_name === "WebSearch")
        add(
          file,
          searchLinks(ev.tool_response)
            .map(canonical)
            .filter((c): c is string => !!c)
            .map(c => `u ${c}`),
        );
      if (ev.tool_name === "WebFetch") {
        // only from an address that came from the web: a redirect from a page the model named could be made to point anywhere
        const to = redirectOf(ev.tool_response),
          from = canonical(url),
          { seen } = readRecord(file);
        const given = !!from && (seen.has(from) || (!!scope.posting && canonical(scope.posting) === from));
        if (to && given) {
          const c = canonical(to);
          if (c) add(file, [`u ${c}`]);
        }
      }
    } catch {}
    return "";
  }
  if (ev?.tool_name !== "WebFetch") return "";
  if (!file) return deny("Radar's guard does not know this run.");
  tidy();
  const { seen, fetched } = readRecord(file),
    why = fetchRefusal(url, seen, scope, fetched);
  if (why) return deny(why);
  try {
    add(file, [`f ${Date.now()} ${canonical(url)}`]);
  } catch {
    return deny("Radar's guard could not keep its count.");
  }
  return "";
}
