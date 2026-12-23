/** Job postings: what was seen, the search across portals and company boards, sites to look at, comparing and re-checking postings. */
import { mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkLink, readPage, readPosting } from "./posting";
import { type MyCompany, companyName, detectBoard, sameBoard } from "./companies";
import { type Contact, contactMatcher, parseConnections } from "./contacts";
import { listPostings } from "../portals/company-boards/src/boards";
import { alike, companyTowns, copies, maybeSame, print, sameAd, sameRole, titleKey } from "./repeats";
import { type SitesDoc, parseSites, sitesFor, sitesPrompt } from "./sites";
import { ROOT, SELF } from "./root";
import {
  CONTACTS,
  DATA_DIR,
  HttpError,
  MY_COMPANIES,
  SETTINGS,
  inLang,
  parseCsv,
  readJson,
  spawnQuiet,
  today,
  writeJson,
  ymd,
} from "./store";
import { dismissedMatcher, rescueTitles, runTriage, trackerMatcher } from "./triage";
import { currentProfile, features } from "./settings";
import { askObject as ask, claudeReady } from "./claude";
import { costAs } from "./costs";
import { texts } from "./textcache";
import {
  OPEN_JOB,
  SCRAPE_CFG,
  SCRAPE_PORTALS,
  SEEN,
  ScrapeCfg,
  appliedCompanies,
  canonUrl,
  classifyPosting,
  foldText,
  makeJobKey,
  matcher,
  newPostingKey,
  readScrapeCfg,
  readSeen,
  writeSeen,
} from "./seen";
const askObject = (...a: Parameters<typeof ask>) => costAs("search", () => ask(...a));

/* ---------------- job postings (seen_jobs.json + live portal search) ---------------- */
const JOB_STATUSES = ["new", "skipped", "applied"];
const JOB_FITS = ["low", "medium", "high"];
const daysAgoYmd = (n: number) => ymd(new Date(Date.now() - n * 864e5));
/** What Radar keeps of a posting and the window does not use: left out of its list (thousands of postings, sent again
 *  after every change). */
const NOT_SHOWN = Object.fromEntries(
  ["text", "print", "source", "rank_of", "radar_other", "radar_lang", "location_tried", "checked", "human_at"].map(k => [k, undefined]),
);
/** Open postings (status new), everything applied to, and anything first seen in the last `days` days. */
export function listJobs(days: number) {
  const seen = readSeen().seen;
  const since = daysAgoYmd(days);
  const counts: Record<string, number> = {};
  const jobs: any[] = [];
  for (const [key, v] of Object.entries<any>(seen)) {
    counts[v.status ?? "?"] = (counts[v.status ?? "?"] ?? 0) + 1;
    const fs = v.first_seen ?? "";
    if (
      v.status === "new" ||
      v.status === "ranked" ||
      v.status === "applied" ||
      (v.rank_date && v.rank_date >= since) ||
      (fs >= since && v.fit !== "low")
    )
      // what the word filter dropped is not sent: it is found in the history search
      jobs.push({ key, ...v });
  }
  const towns = companyTowns(seen),
    mine = trackerMatcher(towns),
    gone = dismissedMatcher(),
    open = jobs.filter(j => OPEN_JOB.includes(j.status));
  for (const j of open) j.tracked = mine(j.company, j.title, j.url, j.location);
  const hide = copies(open, towns), // of two copies, the one with an application stays
    also = new Map<any, any[]>(); // where else the job that stays is: its copies in other towns
  for (const [copy, first] of hide)
    if (copy.location && copy.location !== first.location && !sameAd(copy, first))
      also.set(first, [...(also.get(first) ?? []), { key: copy.key, location: copy.location, url: copy.url }]);
  for (const j of open) if (j.status !== "applied" && !hide.has(j) && gone(j)) hide.set(j, null);
  const known = readContacts(),
    who = known.length ? contactMatcher(known) : null;
  return {
    total: Object.keys(seen).length,
    counts,
    since,
    jobs: jobs.map(j => {
      const c = who?.(j.company ?? "").slice(0, 6);
      return {
        ...j,
        ...NOT_SHOWN,
        ...(hide.has(j) ? { repeated: true } : {}),
        ...(also.has(j) ? { also: also.get(j) } : {}),
        ...(c?.length ? { contacts: c } : {}),
      };
    }),
  };
}
export function updateJob(body: any) {
  const doc = readSeen();
  const key = String(body.key ?? "");
  const v = doc.seen[key];
  if (!v) throw new HttpError(404, "Posting not found");
  if (body.status !== undefined) {
    if (!JOB_STATUSES.includes(body.status)) throw new HttpError(400, "Unknown status");
    const back = body.status === "new",
      open = v.status;
    if (body.status === "skipped" && ["new", "ranked"].includes(open)) Object.assign(v, { human: "dismissed", human_at: today() });
    else if (back && v.human === "dismissed") {
      delete v.human;
      delete v.human_at;
    }
    v.status = back && v.rank_verdict ? "ranked" : body.status; // back on the list, and Claude has already judged it
    const towns = Array.isArray(body.also) ? new Set(body.also.map(String)) : null;
    for (const [k, o] of Object.entries<any>(doc.seen)) {
      // its copies on other sites go with it, and the ones in other towns that its card listed
      if (o === v || !(sameAd(o, v) || towns?.has(k) || (back && o.was && sameRole(o, v)))) continue;
      if (body.status === "skipped" && ["new", "ranked"].includes(o.status)) {
        o.was = o.status;
        o.status = "skipped";
      } else if (back && open === "skipped" && o.was) {
        o.status = o.was;
        delete o.was;
      }
    }
  }
  if (body.fit !== undefined) {
    if (!JOB_FITS.includes(body.fit)) throw new HttpError(400, "Unknown fit");
    v.fit = body.fit;
  }
  if (body.note !== undefined) v.radar_note = String(body.note).slice(0, 500);
  writeSeen(doc);
}
export function saveJob(body: any) {
  const title = String(body.title ?? "").trim(),
    company = String(body.company ?? "").trim(),
    url = String(body.url ?? "");
  if (!title || !company) throw new HttpError(400, "title and company are required");
  const doc = readSeen();
  const key = makeJobKey(company, title, url);
  if (!doc.seen[key])
    doc.seen[key] = {
      title,
      company,
      url,
      first_seen: today(),
      posted_date: /^\d{4}-\d{2}-\d{2}/.test(body.date ?? "") ? String(body.date).slice(0, 10) : null,
      deadline: null,
      fit: JOB_FITS.includes(body.fit) ? body.fit : "medium",
      status: "new",
      portal: String(body.portal ?? "radar"),
      source: "radar",
      location: body.location ? String(body.location).slice(0, 120) : undefined,
    };
  else if (body.fit && JOB_FITS.includes(body.fit)) doc.seen[key].fit = body.fit;
  writeSeen(doc);
  return key;
}
async function runCli(args: string[], timeoutMs = 60000): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn([...SELF, "--cli", ...args], {
    ...spawnQuiet,
    cwd: ROOT,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, RADAR_DIR: ROOT },
  });
  const timer = setTimeout(() => {
    try {
      proc.kill();
    } catch {}
  }, timeoutMs);
  const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  const code = await proc.exited;
  clearTimeout(timer);
  return { code, out, err };
}
export async function searchJobs(body: any) {
  const portal = String(body.portal ?? "linkedin");
  if (!["linkedin", "freehire"].includes(portal)) throw new HttpError(400, `Unknown portal: ${portal}`);
  const query = String(body.query ?? "")
    .slice(0, 200)
    .trim();
  if (!query) throw new HttpError(400, "Write what to search for");
  const jobage = Math.max(1, Math.min(30, Math.round(Number(body.jobage) || 7)));
  const remote = ["remote", "hybrid", "onsite"].includes(body.remote) ? body.remote : null;
  const pages = Math.max(1, Math.min(3, Math.round(Number(body.pages) || 1)));
  const results: any[] = [];
  const errors: string[] = [];
  for (let page = 1; page <= pages; page++) {
    const args = [portal, "search", "-q", query, "--jobage", String(jobage), "--page", String(page), "--format", "json"];
    if (portal === "linkedin") args.push("-l", String(body.location || "European Union").slice(0, 120));
    if (portal === "freehire") {
      args.push("--no-description", "--limit", "25");
      if (body.region !== "all") args.push("--region", "eu");
    }
    if (remote) args.push("--remote", remote);
    const r = await runCli(args);
    let parsed: any = null;
    try {
      parsed = JSON.parse(r.out);
    } catch {}
    if (!parsed) {
      errors.push((r.err || r.out).trim().split("\n").slice(-2).join(" ").slice(0, 300) || `exit ${r.code}`);
      break;
    }
    const batch = parsed.results ?? [];
    results.push(...batch);
    if (batch.length < (portal === "linkedin" ? 10 : 25)) break;
  }
  const seen = readSeen().seen;
  const byUrl = new Map<string, string>();
  for (const [k, v] of Object.entries<any>(seen)) if (v.url) byUrl.set(canonUrl(v.url), k);
  const outList: any[] = [];
  const dedup = new Set<string>();
  let filled = 0;
  for (const r of results) {
    const key = makeJobKey(r.company ?? "", r.title ?? "", r.url ?? "");
    if (dedup.has(key)) continue;
    dedup.add(key);
    const match = byUrl.get(canonUrl(String(r.url ?? ""))) ?? (seen[key] ? key : undefined);
    const location = r.location ?? (r.countries ?? []).map((c: string) => String(c).toUpperCase()).join(", ");
    // A search result tells us where a posting we already store is: keep that place (the portal's own data, never a guess).
    if (match && location && !seen[match].location) {
      seen[match].location = String(location).slice(0, 120);
      filled++;
    }
    outList.push({
      key,
      portal,
      id: r.id ?? null,
      title: r.title,
      company: r.company,
      location,
      date: r.date ?? null,
      url: r.url,
      workMode: r.work_mode ?? null,
      seenStatus: match ? seen[match].status : null,
      seenFit: match ? seen[match].fit : null,
      seenKey: match ?? null,
    });
  }
  if (filled) writeSeen(readSeen());
  return { portal, query, results: outList, errors };
}
/* ---------------- one-click "search for new postings since last time" ---------------- */
export function saveScrapeCfg(body: any) {
  const cur = readScrapeCfg();
  const next: ScrapeCfg = { ...cur, ...(body.queries !== undefined || body.locations !== undefined ? { wide: true } : {}) };
  const lines = (v: any) =>
    (Array.isArray(v) ? v : String(v ?? "").split(/\r?\n/))
      .map((x: any) => String(x).trim())
      .filter(Boolean)
      .slice(0, 60);
  if (body.queries !== undefined) {
    next.sources.linkedin = { ...(next.sources.linkedin ?? {}), queries: lines(body.queries) };
    next.sources.freehire = { ...(next.sources.freehire ?? {}), queries: lines(body.queries) };
  }
  if (body.locations !== undefined) next.sources.linkedin = { ...(next.sources.linkedin ?? {}), locations: lines(body.locations) };
  if (body.enabled && typeof body.enabled === "object")
    for (const [k, v] of Object.entries(body.enabled))
      if (SCRAPE_PORTALS.includes(k)) next.sources[k] = { ...(next.sources[k] ?? {}), enabled: !!v };
  for (const k of ["include", "exclude"] as const)
    if (body[k] !== undefined) {
      const v = String(body[k]).trim();
      if (v) {
        try {
          matcher(v);
        } catch {
          throw new HttpError(400, `Invalid ${k} pattern`);
        }
        next[k] = v;
      } else delete next[k];
    }
  writeJson(SCRAPE_CFG, next);
}
/** Days to look back: from the last run (or the newest first_seen) to now, plus one day of overlap. */
export function scrapeWindowDays(cfg: ScrapeCfg): number {
  if (cfg.wide) return 14; // the search changed: look further back once
  let last = cfg.lastRunAt ? Date.parse(cfg.lastRunAt) : NaN;
  if (isNaN(last)) {
    let max = "";
    for (const v of Object.values<any>(readSeen().seen)) if ((v.first_seen ?? "") > max) max = v.first_seen;
    last = max ? Date.parse(max + "T12:00:00Z") : NaN;
  }
  if (isNaN(last)) return 7;
  return Math.max(1, Math.min(14, Math.ceil((Date.now() - last) / 864e5) + 1));
}
export function scrapeTasks(cfg: ScrapeCfg, days: number): { portal: string; args: string[]; label: string; serial: boolean }[] {
  const t: { portal: string; args: string[]; label: string; serial: boolean }[] = [];
  const S = cfg.sources;
  const age = String(days);
  const mine: string[] = S.linkedin?.queries ?? [];
  const on = (k: string) => S[k] && S[k].enabled !== false;
  if (on("linkedin")) {
    const L = S.linkedin,
      pagesEach = (L.queries ?? []).length * Math.max(1, (L.locations ?? []).length) <= 10 ? 3 : 1; // few searches: look deeper in each
    for (const q of L.queries ?? [])
      for (const l of L.locations?.length ? L.locations : ["European Union"])
        for (let page = 1; page <= pagesEach; page++)
          t.push({
            portal: "linkedin",
            serial: true,
            label: `LinkedIn · ${q} · ${l}`,
            args: ["search", "-q", q, "-l", l, "--jobage", age, "--page", String(page), "--format", "json"],
          });
    if (L.remote)
      for (const q of L.queries ?? [])
        t.push({
          portal: "linkedin",
          serial: true,
          label: `LinkedIn · ${q} · remote`,
          args: [
            "search",
            "-q",
            q,
            "-l",
            String(L.locations?.[0] ?? "European Union")
              .split(",")
              .pop()!
              .trim(),
            "--remote",
            "remote",
            "--jobage",
            age,
            "--format",
            "json",
          ],
        });
    for (const e of L.extra ?? [])
      t.push({
        portal: "linkedin",
        serial: true,
        label: `LinkedIn · ${e.q} · ${e.l}${e.remote ? " · " + e.remote : ""}`,
        args: [
          "search",
          "-q",
          e.q,
          "-l",
          e.l,
          "--jobage",
          age,
          ...(e.remote ? ["--remote", e.remote] : []),
          ...(e.page ? ["--page", String(e.page)] : []),
          "--format",
          "json",
        ],
      });
  }
  if (on("eures") && mine.length && S.linkedin?.locations?.length)
    t.push({
      portal: "eures",
      serial: false,
      label: "EURES",
      args: ["search", "-q", mine.join("|"), "-l", S.linkedin.locations.join("|"), "--jobage", age],
    });
  if (on("freehire"))
    for (const q of S.freehire.queries ?? mine) {
      t.push({
        portal: "freehire",
        serial: false,
        label: `freehire · ${q} · EU`,
        args: [
          "search",
          "-q",
          q,
          "--region",
          "eu",
          ...(S.freehire.countries ? ["--country", S.freehire.countries] : []),
          "--jobage",
          age,
          "--no-description",
          "--format",
          "json",
        ],
      });
      if (S.freehire.remote !== false)
        t.push({
          portal: "freehire",
          serial: false,
          label: `freehire · ${q} · remote`,
          args: ["search", "-q", q, "--remote", "remote", "--jobage", age, "--no-description", "--format", "json"],
        });
    }
  if (on("company-boards"))
    for (const r of S["company-boards"].runs ?? [["-q", mine.join(",")]])
      t.push({
        portal: "company-boards",
        serial: false,
        label: `Company boards · ${r[1] ?? ""}`,
        args: ["search", ...r.map(String), "--jobage", age, "--format", "json"],
      });
  if (myCompanies().length && S["my-companies"]?.enabled !== false)
    t.push({
      portal: "company-boards",
      serial: false,
      label: "My companies",
      args: ["search", ...(mine.length ? ["-q", mine.join(",")] : []), "--file", MY_COMPANIES, "--jobage", age, "--format", "json"],
    });
  if (on("workwithindies"))
    for (const r of S.workwithindies.runs ?? [["-q", mine.join(",")]])
      t.push({
        portal: "workwithindies",
        serial: false,
        label: "Work With Indies",
        args: ["search", ...r.map(String), "--format", "json"],
      });
  const places = [
    ...new Set([...(S.linkedin?.locations ?? []), ...(S.linkedin?.extra ?? []).map((e: any) => String(e.l ?? ""))].filter(Boolean)),
  ].join("|");
  // Games Jobs Index: one file a day for every run (its owner allows this; see portals/gamesjobsindex)
  if (on("gamesjobsindex"))
    for (const r of S.gamesjobsindex.runs ?? [["-q", mine.join("|")]])
      t.push({
        portal: "gamesjobsindex",
        serial: false,
        label: `Games Jobs Index · ${String(r[r.indexOf("-q") + 1] ?? mine.join("|")).slice(0, 80)}`,
        args: [
          "search",
          ...r.map(String),
          ...(places ? ["--from", places] : []),
          "--jobage",
          age,
          "--cache",
          join(DATA_DIR, "cache"),
          "--format",
          "json",
        ],
      });
  // remote-only boards and Spanish-contract companies: postings an employer can fill from where they live
  if (on("remote-boards") && mine.length)
    t.push({
      portal: "remote-boards",
      serial: false,
      label: "Remote boards",
      args: [
        "search",
        "-q",
        (S["remote-boards"].queries ?? mine).join("|"),
        "--from",
        [
          ...new Set([...(S.linkedin?.locations ?? []), ...(S.linkedin?.extra ?? []).map((e: any) => String(e.l ?? ""))].filter(Boolean)),
        ].join("|"),
        "--jobage",
        age,
        "--format",
        "json",
      ],
    });
  if (on("tecnoempleo")) {
    for (const q of S.tecnoempleo.queries ?? mine)
      t.push({
        portal: "tecnoempleo",
        serial: false,
        label: `tecnoempleo · ${q}`,
        args: ["search", "-q", q, "--jobage", age, "--format", "json"],
      });
    for (const q of S.tecnoempleo.remoteQueries ?? [])
      t.push({
        portal: "tecnoempleo",
        serial: false,
        label: `tecnoempleo · ${q} · remoto`,
        args: ["search", "-q", q, "--remote", "remote", "--jobage", age, "--format", "json"],
      });
  }
  const paused = new Set(cfg.paused ?? []);
  return paused.size ? t.filter(x => !paused.has(x.label)) : t;
}
/** LinkedIn gives 10 postings a page. A full first page with new postings worth reading is worth the next page
 *  (up to page 3); one with nothing new is not. Returns the next page's task, or null. */
export function deeperPage(
  task: { portal: string; args: string[]; label: string; serial: boolean },
  batch: any[],
  cfg: ScrapeCfg,
  known: Set<string>,
  planned: Set<string>,
) {
  if (task.portal !== "linkedin" || batch.length < 10 || task.args.includes("--remote")) return null;
  const at = task.args.indexOf("--page"),
    page = at >= 0 ? Number(task.args[at + 1]) || 1 : 1;
  if (page >= 3) return null;
  const good = batch.filter(r => {
    const u = r.url ? canonUrl(String(r.url)) : "";
    return (
      (!u || !known.has(u)) &&
      classifyPosting(
        String(r.title ?? ""),
        r.location ?? null,
        { ...cfg, gameCompanies: appliedCompanies() } as any,
        typeof r.company === "string" ? r.company : (r.company?.name ?? ""),
      )
    );
  }).length;
  if (good < 2) return null;
  const args =
    at >= 0
      ? task.args.map((a, i) => (i === at + 1 ? String(page + 1) : a))
      : [...task.args.slice(0, -2), "--page", String(page + 1), ...task.args.slice(-2)];
  const id = pageId(args);
  if (planned.has(id)) return null;
  planned.add(id);
  return { ...task, args };
}
const pageId = (args: string[]) => {
  const v = (f: string) => {
    const i = args.indexOf(f);
    return i >= 0 ? args[i + 1] : "";
  };
  return `${v("-q")}|${v("-l")}|${v("--remote")}|${v("--page") || "1"}`.toLowerCase();
};
/** What one search brought, put into the store (`seen` changes in place): postings already there (same link, or the same job
 *  under its key) are left alone; a new one goes on the list when the person's word filter keeps it, else among the dropped
 *  ones (the title look and the rescue can still bring it back). Counted per search, for Insights. */
export function storeFound(
  seen: Record<string, any>,
  results: { portal: string; label: string; r: any }[],
  labels: string[],
  cfg: ScrapeCfg,
  day = today(),
) {
  const byUrl = new Set<string>(),
    filterCfg = { ...cfg, gameCompanies: appliedCompanies() } as any;
  for (const v of Object.values<any>(seen)) if (v.url) byUrl.add(canonUrl(v.url));
  let unique = 0,
    stored = 0;
  const freshKeys: string[] = [],
    dropped: string[] = [];
  const perQuery: Record<string, { raw: number; stored: number; relevant: number }> = {};
  for (const label of labels) perQuery[label] ??= { raw: 0, stored: 0, relevant: 0 };
  for (const { portal, label, r } of results) {
    const counts = (perQuery[label] ??= { raw: 0, stored: 0, relevant: 0 });
    counts.raw++;
    const company = typeof r.company === "string" ? r.company : (r.company?.name ?? r.company_name ?? ""),
      title = String(r.title ?? ""),
      url = String(r.url ?? r.applyUrl ?? "");
    if (!title) continue;
    const u = url ? canonUrl(url) : "",
      loc =
        r.location ?? r.city ?? (Array.isArray(r.countries) ? r.countries.map((c: string) => String(c).toUpperCase()).join(", ") : null);
    const key = u && byUrl.has(u) ? null : newPostingKey(seen, company, title, url, loc);
    if (!key) continue;
    unique++;
    byUrl.add(u);
    const relevant = classifyPosting(title, loc, filterCfg, company);
    // freehire lists some postings without the employer's link: its own job page has the text and the apply link
    const freehireId = portal === "freehire" && /^[\w-]{6,200}$/.test(String(r.id ?? "")) ? String(r.id) : null;
    const link = url || (freehireId ? `https://freehire.me/jobs/${freehireId}` : "");
    seen[key] = {
      title,
      company,
      url: link,
      first_seen: day,
      posted_date: /^\d{4}-\d{2}-\d{2}/.test(r.date ?? "") ? String(r.date).slice(0, 10) : null,
      location: loc ? String(loc).slice(0, 120) : null,
      deadline: null,
      fit: relevant ? "medium" : "low",
      status: relevant ? "new" : "skipped",
      portal: `${portal}-search`,
      source: "cli",
      ...((portal === "eures" || portal === "remote-boards") && relevant && r.description ? { text: r.description } : {}),
      ...(r.via ? { via: String(r.via).slice(0, 40) } : {}),
      ...(freehireId && link !== `https://freehire.me/jobs/${freehireId}` ? { freehire_id: freehireId } : {}),
      q: label,
    };
    stored++;
    counts.stored++;
    if (relevant) {
      freshKeys.push(key);
      counts.relevant++;
    } else dropped.push(key);
  }
  return { unique, stored, freshKeys, dropped, perQuery };
}
export let scrape: any = { running: false },
  searchAgain = false;
/** A connector that searched several boards says how many failed: all of them is a failed search, not an empty one. */
export function boardsFailed(parsed: any): string | null {
  const failed = Number(parsed?.meta?.failed) || 0,
    boards = Number(parsed?.meta?.boards) || 0;
  if (!failed) return null;
  return failed >= boards ? `all ${boards} boards failed` : `${failed} of ${boards} boards failed`;
}
/* ---------------- where to look: the job sites that carry this kind of job in this place ---------------- */
const SITES = join(DATA_DIR, "sites.json"),
  GENERAL_PORTALS = ["linkedin", "eures"];
export const readSites = () => readJson<SitesDoc | null>(SITES, null);
/* ---------------- my companies: careers pages the person added ---------------- */
export const myCompanies = () => readJson<{ companies: MyCompany[] }>(MY_COMPANIES, { companies: [] }).companies ?? [];
/** A careers page pasted by the person: the job board system it uses, checked live before it is kept. */
export async function addCompany(body: any): Promise<{ company: MyCompany; open: number }> {
  let url = String(body.url ?? "").trim();
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  url = url.replace(/^http:/i, "https:");
  let board = detectBoard(url),
    title: string | null = null;
  if (!board) {
    const html = await readPage(url).catch(() => "");
    if (!html)
      throw new HttpError(
        400,
        inLang("Esa página no se ha podido abrir. Comprueba la dirección.", "That page could not be opened. Check the address."),
      );
    board = detectBoard(html);
    title = /<title[^>]*>([^<]{1,200})/i.exec(html)?.[1] ?? null;
  }
  if (!board)
    throw new HttpError(
      400,
      inLang(
        'En esa página no encuentro un sistema de empleo que Radar sepa leer (Greenhouse, Lever, Ashby, Workable, Teamtailor, Recruitee, Personio, Breezy, SmartRecruiters o Workday). Prueba con el enlace de "ver ofertas" de la empresa.',
        'I cannot find a job board system Radar can read on that page (Greenhouse, Lever, Ashby, Workable, Teamtailor, Recruitee, Personio, Breezy, SmartRecruiters or Workday). Try the company\'s "see openings" link.',
      ),
    );
  const list = myCompanies();
  if (list.some(c => sameBoard(c, board!)))
    throw new HttpError(400, inLang("Esa empresa ya está en tu lista.", "That company is already on your list."));
  const name =
    String(body.name ?? "")
      .trim()
      .slice(0, 60) || companyName(board, title);
  const company: MyCompany = { name, sector: "mine", ...board, added: today() };
  let open: number;
  try {
    open = (await listPostings(company as any, [])).length;
  } catch {
    throw new HttpError(
      400,
      inLang("Su lista de ofertas no responde ahora. Prueba más tarde.", "Its list of openings does not answer now. Try later."),
    );
  }
  if (!open && board.ats === "workday")
    throw new HttpError(
      400,
      inLang("Su lista de ofertas no responde ahora. Prueba más tarde.", "Its list of openings does not answer now. Try later."),
    );
  writeJson(MY_COMPANIES, { companies: [...list, company] });
  const cfg = readScrapeCfg();
  cfg.sources["my-companies"] = { ...(cfg.sources["my-companies"] ?? {}), enabled: true };
  cfg.wide = true;
  writeJson(SCRAPE_CFG, cfg);
  return { company, open };
}
export function removeCompany(body: any) {
  writeJson(MY_COMPANIES, { companies: myCompanies().filter(c => !sameBoard(c, body)) });
}
/* ---------------- contacts from LinkedIn's export: kept here, never sent to Claude ---------------- */
export const readContacts = () => readJson<Contact[]>(CONTACTS, []);
export function importContacts(body: any): { count: number } {
  const text = String(body.csv ?? "");
  if (text.length > 20e6) throw new HttpError(400, "File too big");
  let list: Contact[];
  try {
    list = parseConnections(parseCsv(text));
  } catch {
    throw new HttpError(400, inLang("Ese archivo no es el Connections.csv de LinkedIn.", "That file is not LinkedIn's Connections.csv."));
  }
  writeJson(CONTACTS, list);
  return { count: list.length };
}
let sitesTriedFor = ""; // once per kind of job and place each time Radar opens, even if Claude failed
/** Look at the job sites again the next time, even for the same job and place. */
export const retrySites = () => {
  sitesTriedFor = "";
};
const sitesStale = () => {
  const P = currentProfile();
  return !!P.jobs.length && readSites()?.for !== sitesFor(P.jobs, P.places, P.remote);
};
let auditing: Promise<SitesDoc | null> | null = null;
/** Claude searches the web for the best job sites for what they look for, then the portals Radar searches by itself
 *  follow its advice. Someone who came from ai-job-search keeps the portals they chose: they only get the advice. */
export function auditSites(): Promise<SitesDoc | null> {
  return (auditing ??= (async () => {
    const P = currentProfile();
    if (!P.jobs.length || !claudeReady()) return null;
    const lang = readJson<any>(SETTINGS, {}).language === "en" ? "English" : "Spanish";
    const raw = await askObject(
      "You choose the job sites where a person will find the most and best postings for the job they want. Answer only with the requested JSON.",
      sitesPrompt(P.jobs, P.places, P.remote, lang, SCRAPE_PORTALS),
      ["WebSearch"],
    );
    const { sites, portals } = parseSites(JSON.stringify(raw), SCRAPE_PORTALS);
    const doc: SitesDoc = { for: sitesFor(P.jobs, P.places, P.remote), at: new Date().toISOString(), sites, portals };
    writeJson(SITES, doc);
    if (features().ownProfile) {
      const cfg = readScrapeCfg();
      // the general portals (every trade) are only ever switched on: on a test for a nursing assistant LinkedIn, advised against, still brought 3 good postings
      for (const [k, on] of Object.entries(portals))
        if (on || !GENERAL_PORTALS.includes(k))
          cfg.sources[k] = {
            ...(cfg.sources[k] ?? {}),
            enabled: on,
            ...(on && (k === "freehire" || k === "tecnoempleo") && !cfg.sources[k]?.queries?.length ? { queries: P.jobs } : {}),
          };
      writeJson(SCRAPE_CFG, cfg);
    }
    return doc;
  })().finally(() => {
    auditing = null;
  }));
}

/** `began`: when this search started, if it first chose its job sites (one clock for the whole search). */
export async function runScrape(rejudge = false, began?: string): Promise<any> {
  if (scrape.running) {
    searchAgain ||= rejudge;
    return scrape;
  }
  const P = currentProfile(),
    key = sitesFor(P.jobs, P.places, P.remote);
  if (sitesStale() && claudeReady() && sitesTriedFor !== key) {
    // first a new kind of job: where to look for it
    sitesTriedFor = key;
    scrape = {
      running: true,
      phase: "sites",
      startedAt: new Date().toISOString(),
      total: 0,
      done: 0,
      raw: 0,
      bad: 0,
      current: "",
      errors: [],
    };
    const began = scrape.startedAt;
    auditSites()
      .catch(e => console.error("Sites:", e?.message))
      .finally(() => {
        scrape = { running: false };
        runScrape(rejudge, began).catch(e => {
          scrape = { running: false, failed: String(e?.message ?? e) };
        });
      });
    return scrape;
  }
  const cfg = readScrapeCfg();
  const days = scrapeWindowDays(cfg);
  const tasks = scrapeTasks(cfg, days);
  if (!tasks.length) throw new HttpError(400, "Nothing to search yet: set what you are looking for in “What I search for”.");
  scrape = {
    running: true,
    startedAt: began ?? new Date().toISOString(),
    searchFrom: new Date().toISOString(),
    days,
    total: tasks.length,
    done: 0,
    raw: 0,
    bad: 0,
    current: "",
    errors: [] as string[],
    portals: {} as Record<string, { total: number; done: number; found: number; bad: number }>,
  };
  /** Each job site's share of the run, for the window's progress: searches done of planned, postings found, failures. */
  const portalOf = (task: { label: string }) => (scrape.portals[task.label.split(" · ")[0]] ??= { total: 0, done: 0, found: 0, bad: 0 });
  for (const t of tasks) portalOf(t).total++;
  const results: { portal: string; label: string; r: any }[] = [];
  const known = new Set<string>();
  for (const v of Object.values<any>(readSeen().seen)) if (v.url) known.add(canonUrl(v.url));
  const planned = new Set(tasks.filter(t => t.portal === "linkedin").map(t => pageId(t.args))),
    serialQ: typeof tasks = [];
  const runOne = async (task: (typeof tasks)[number]) => {
    scrape.current = task.label;
    const r = await runCli([task.portal, ...task.args], task.portal === "eures" ? 240000 : 90000);
    let parsed: any = null;
    try {
      parsed = JSON.parse(r.out);
    } catch {}
    const failed = parsed && boardsFailed(parsed);
    if (failed && scrape.errors.length < 20) scrape.errors.push(`${task.label}: ${failed}`);
    const site = portalOf(task);
    if (!parsed || failed?.startsWith("all")) {
      scrape.bad++;
      site.bad++;
      if (!parsed && scrape.errors.length < 20)
        scrape.errors.push(`${task.label}: ${(r.err || r.out).trim().split("\n").pop()?.slice(0, 160) ?? "error"}`);
    } else {
      for (const x of parsed.results ?? []) {
        results.push({ portal: task.portal, label: task.label, r: x });
        scrape.raw++;
        site.found++;
      }
      const next = deeperPage(task, parsed.results ?? [], cfg, known, planned);
      if (next) {
        tasks.push(next);
        serialQ.push(next);
        scrape.total++;
        portalOf(next).total++;
        scrape.deeper = (scrape.deeper ?? 0) + 1;
      }
    }
    scrape.done++;
    site.done++;
  };
  (async () => {
    try {
      const serial = tasks.filter(t => t.serial),
        par = tasks.filter(t => !t.serial);
      // LinkedIn answers 429 to parallel requests: run it one at a time, the other portals three at a time alongside.
      serialQ.push(...serial);
      const serialRun = (async () => {
        while (serialQ.length) {
          await runOne(serialQ.shift()!);
          await Bun.sleep(400);
        }
      })();
      const parRun = (async () => {
        const q = [...par];
        await Promise.all(
          [0, 1, 2].map(async () => {
            while (q.length) await runOne(q.shift()!);
          }),
        );
      })();
      await Promise.all([serialRun, parRun]);
      if (scrape.bad === tasks.length) throw new Error("The job sites cannot be reached. Check your internet connection and try again.");
      const doc = readSeen(),
        { unique, stored, freshKeys, dropped, perQuery } = storeFound(
          doc.seen,
          results,
          tasks.map(t => t.label),
          cfg,
        );
      let fresh = freshKeys.length;
      if (stored) {
        mkdirSync(join(DATA_DIR, "backups"), { recursive: true });
        try {
          const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
          writeFileSync(join(DATA_DIR, "backups", `seen_jobs-${stamp}.json`), readFileSync(SEEN));
          const old = readdirSync(join(DATA_DIR, "backups"))
            .filter((f: string) => f.startsWith("seen_jobs-"))
            .sort();
          for (const f of old.slice(0, Math.max(0, old.length - 5))) unlinkSync(join(DATA_DIR, "backups", f));
        } catch {}
        writeSeen(doc);
      }
      noteQueries(perQuery);
      // the word filter only read titles: a cheap look at them brings back what it should not have dropped
      let rescued = 0;
      if (dropped.length && claudeReady() && cfg.titleNet !== false) {
        scrape.phase = "titles";
        rescued = await rescueTitles(dropped).catch(e => {
          scrape.errors.push(`titles: ${String(e?.message ?? e).slice(0, 160)}`);
          return 0;
        });
        fresh += rescued;
      }
      const summary = {
        at: new Date().toISOString(),
        days,
        runs: tasks.length,
        deeper: scrape.deeper ?? 0,
        raw: scrape.raw,
        unique,
        stored,
        fresh,
        rescued,
        freshKeys: freshKeys.slice(0, 500),
        errors: scrape.errors.length,
      };
      const c2 = readScrapeCfg();
      c2.lastRun = summary;
      if (scrape.bad * 2 < tasks.length) {
        c2.lastRunAt = summary.at;
        if (!searchAgain) delete c2.wide;
      } // half failed: next time look at the same days again
      writeJson(SCRAPE_CFG, c2);
      scrape = { ...scrape, running: false, finishedAt: summary.at, summary };
      if (searchAgain) {
        searchAgain = false;
        runScrape(true).catch(() => {});
      } else if (claudeReady() && (summary.fresh || rejudge) && readScrapeCfg().autoTriage !== false)
        runTriage(rejudge ? "all" : "fresh").catch(() => {});
    } catch (e: any) {
      scrape = { ...scrape, running: false, finishedAt: new Date().toISOString(), failed: String(e?.message ?? e) };
    }
  })();
  return scrape;
}
/** Search everything ever seen (title, company, place); every word must match. */
export function jobHistory(q: string, status: string, limit: number) {
  const fold = (x: string) => x.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = fold(q).split(/\s+/).filter(Boolean);
  const out: any[] = [];
  let total = 0;
  for (const [key, v] of Object.entries<any>(readSeen().seen)) {
    if (status && status !== "all" && v.status !== status) continue;
    const hay = fold(`${v.title ?? ""} ${v.company ?? ""} ${v.location ?? ""} ${v.portal ?? ""}`);
    if (words.every(w => hay.includes(w))) {
      total++;
      out.push({ key, ...v });
    }
  }
  out.sort((a, b) => String(b.first_seen ?? "").localeCompare(String(a.first_seen ?? "")));
  return { total, jobs: out.slice(0, limit) };
}

/** Fill `location` for open LinkedIn postings that lack it, from LinkedIn's own posting page (one
 * request every ~1.5 s, at most `max` per run, so it stays well under rate limits). What it learns is stored ten at a
 * time: every store rewrites the whole postings file and makes an open window load the postings again. */
let locating = false;
export async function locateMissing(max = 80): Promise<{ checked: number; filled: number }> {
  if (locating) return { checked: 0, filled: 0 };
  locating = true;
  let checked = 0,
    filled = 0;
  const learnt = new Map<string, string | null>(); // key -> place, or null: asked, LinkedIn did not say
  const store = () => {
    if (!learnt.size) return;
    const doc = readSeen();
    for (const [key, loc] of learnt) {
      const e = doc.seen[key];
      if (e && !e.location) {
        if (loc) {
          e.location = loc;
          filled++;
        } else e.location_tried = today();
      }
    } // asked once, not every time Radar opens
    writeSeen(doc);
    learnt.clear();
  };
  try {
    const todo = Object.entries<any>(readSeen().seen)
      .filter(
        ([, v]) =>
          ["new", "ranked", "applied"].includes(v.status) &&
          !v.location &&
          !v.location_tried &&
          /linkedin\.com\/jobs\/view\/.*?(\d{6,})/.test(v.url ?? ""),
      )
      .slice(0, max);
    for (const [key, v] of todo) {
      checked++;
      const r = await runCli(["linkedin", "detail", String(v.url), "--format", "json"], 30000);
      let loc: string | null = null;
      try {
        loc = JSON.parse(r.out)?.location ?? null;
      } catch {}
      if (/429|rate/i.test(r.err)) break;
      learnt.set(key, loc ? String(loc).slice(0, 120) : null);
      if (learnt.size >= 10) store();
      await Bun.sleep(1500);
    }
  } finally {
    store();
    locating = false;
  }
  return { checked, filled };
}
/** The open postings worth reading to compare (at most `max`): only postings with the same title can be the same job, so each is compared within its title. */
export function toCompare(open: [string, any][], max: number): [string, any][] {
  const byTitle = new Map<string, any[]>();
  for (const [, v] of open) {
    const k = titleKey(v);
    byTitle.set(k, [...(byTitle.get(k) ?? []), v]);
  }
  const todo: [string, any][] = [];
  for (const e of open) {
    if (todo.length >= max) break;
    const v = e[1];
    if (v.print) continue;
    if (byTitle.get(titleKey(v))!.some(o => o !== v && maybeSame(o, v) && !sameAd(o, v))) todo.push(e);
  }
  return todo;
}
/** Postings Radar recommends are read again every few days: one that closed meanwhile leaves the list. */
let rechecking = false;
export async function recheckOpen(max = 40, days = 3): Promise<number> {
  if (rechecking) return 0;
  rechecking = true;
  let gone = 0;
  try {
    const old = daysAgoYmd(days);
    const todo = Object.entries<any>(readSeen().seen)
      .filter(
        ([, v]) => v.status === "ranked" && v.rank_verdict !== "skip" && v.url && (v.checked ?? v.rank_date ?? v.first_seen ?? "") < old,
      )
      .sort((a, b) => (b[1].rank_score ?? 0) - (a[1].rank_score ?? 0))
      .slice(0, max);
    const read: [string, any, Awaited<ReturnType<typeof fetchPosting>>][] = [];
    const store = () => {
      // ten at a time, as in locateMissing
      if (!read.length) return;
      const doc = readSeen();
      for (const [key, v, r] of read) {
        const e = doc.seen[key];
        if (!e || e.status !== "ranked") continue;
        e.checked = today();
        if (r.closed) {
          e.status = "expired";
          gone++;
          texts.drop(String(v.url));
        } else if (r.text) texts.set(String(v.url), r as any);
        if (r.link) {
          relinked(e, String(v.url), r);
          e.url = r.link;
        }
      }
      writeSeen(doc);
      read.length = 0;
    };
    try {
      for (const [key, v] of todo) {
        let r = await fetchPosting(String(v.url)).catch(() => null);
        const moved = !!r?.moved,
          copy = moved ? await liveCopy(v).catch(() => null) : null;
        if (r && !r.text && !r.closed && v.freehire_id) {
          const f = await fetchPosting("", v.freehire_id).catch(() => null);
          if (f?.text || f?.closed) r = { ...f, link: null };
        }
        // the link leads elsewhere now: the same job where it is still published, else closed unless freehire still has it
        if (r && copy) r = { ...r, closed: false, link: copy.url };
        else if (r && moved && !r.text) r = { ...r, closed: true };
        if (r && (r.text || r.closed || copy)) {
          read.push([key, v, r]);
          if (read.length >= 10) store();
        }
        await Bun.sleep(/linkedin\.com/.test(v.url) ? 1500 : 600);
      }
    } finally {
      store();
    }
  } finally {
    rechecking = false;
  }
  return gone;
}
/** Two employers with the same job title in the same town: read both adverts, once, to know if they are the same one. */
let comparing = false;
export async function comparePostings(max = 30): Promise<void> {
  if (comparing) return;
  comparing = true;
  try {
    const open = Object.entries<any>(readSeen().seen).filter(([, v]) => OPEN_JOB.includes(v.status));
    const todo = toCompare(open, max),
      prints = new Map<string, number[]>();
    try {
      for (const [key, v] of todo) {
        const read = texts.get(v.url),
          r = read ?? (await fetchPosting(String(v.url)).catch(() => null));
        if (!read && r?.text) texts.set(v.url, r);
        prints.set(key, print(r?.text ?? ""));
        if (!read) await Bun.sleep(1200);
      }
    } finally {
      // one write at the end, on a fresh read: changes made meanwhile are kept
      if (prints.size) {
        const doc = readSeen();
        for (const [key, p] of prints) if (doc.seen[key]) doc.seen[key].print = p;
        writeSeen(doc);
      }
    }
  } finally {
    comparing = false;
  }
}
/** Full text of one posting, picked by where the URL points: LinkedIn and freehire through their portal, the rest through posting.ts. */
/** freehire only shows its own page: its API says if the posting closed, and its "go" link leads to the employer's own page. */
export async function freehireLink(slug: string): Promise<{ link: string | null; closed: boolean }> {
  const api = `https://freehire.me/api/v1/jobs/${encodeURIComponent(slug)}`,
    out = { link: null as string | null, closed: false };
  try {
    const r = await fetch(api, { signal: AbortSignal.timeout(10000) });
    if ([404, 410].includes(r.status)) return { ...out, closed: true };
    const j: any = await r.json().catch(() => null),
      d = j?.data ?? j;
    if (d?.closed_at) out.closed = true;
    const g = await fetch(`https://freehire.me/api/v1/go/${encodeURIComponent(slug)}`, {
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
      }),
      to = g.headers.get("location");
    if (to && /^https:\/\//.test(to) && !/(^|\.)freehire\.me$/i.test(new URL(to).hostname)) out.link = canonUrl(to);
  } catch {}
  return out;
}
export async function fetchPosting(
  url: string,
  freehireId?: string | null,
): Promise<{
  text: string | null;
  location: string | null;
  closed: boolean;
  source: string;
  error?: string | null;
  link?: string | null;
  moved?: boolean;
}> {
  url = String(url || "");
  if (/linkedin\.com\/jobs\/view\/.*?(\d{6,})/.test(url)) {
    const r = await runCli(["linkedin", "detail", url.split("?")[0], "--format", "json"], 45000);
    try {
      const d = JSON.parse(r.out);
      return {
        text: d.description ? String(d.description).slice(0, 20000) : null,
        location: d.location ?? null,
        closed: d.isActive === false,
        source: "linkedin",
      };
    } catch {
      return {
        text: null,
        location: null,
        closed: /404|not found|no longer/i.test(r.err + r.out),
        source: "linkedin",
        error: (r.err || r.out).slice(-200),
      };
    }
  }
  if (freehireId || /^https:\/\/freehire\.me\/jobs\//.test(url)) {
    const slug = freehireId || /freehire\.me\/jobs\/([\w-]+)/.exec(url)?.[1] || "",
      [r, f] = await Promise.all([
        runCli(["freehire", "detail", freehireId || url, "--format", "plain"], 45000),
        slug ? freehireLink(slug) : null,
      ]);
    if (r.code === 0 && r.out.trim())
      return { text: r.out.slice(0, 20000), location: null, closed: !!f?.closed, source: "freehire", link: f?.link ?? null };
    if (f?.closed) return { text: null, location: null, closed: true, source: "freehire" };
  }
  if (!/^https:\/\//.test(url)) return { text: null, location: null, closed: false, source: "none", error: "no https URL" };
  return readPosting(url);
}
export async function jobDetail(portal: string, idOrUrl: string) {
  const isUrl = /^https:\/\//.test(idOrUrl);
  const r = await fetchPosting(isUrl ? idOrUrl : "", portal === "freehire" && !isUrl ? idOrUrl : null);
  return { text: r.text, location: r.location, closed: r.closed, source: r.source, error: r.error ?? null };
}
export async function postingText(b: any): Promise<string | null> {
  if (!b?.url) return null;
  const r = await readKnown(String(b.url));
  return r.text?.slice(0, 12000) ?? null;
}
/** A posting first read on freehire's own page and then pointed at the employer's link: it keeps freehire's id (the
 *  employer's page may refuse readers, and freehire's copy is then the only one) and its text under the new link too.
 *  Without this, the text kept under the old link could no longer be found (2026-12-09: Abstract on himalayas.app). */
export function relinked(e: any, from: string, r: { text?: string | null; link?: string | null }) {
  const slug = /^https:\/\/freehire\.me\/jobs\/([\w-]{6,200})/.exec(String(from || ""))?.[1];
  if (slug && !e.freehire_id && r.link && !/^https:\/\/freehire\.me\//.test(r.link)) e.freehire_id = slug;
  if (r.text && r.link) texts.set(r.link, r as any);
}
const flat = (s: any) =>
  foldText(String(s ?? ""))
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim();
const companyOf = (x: any) => (typeof x.company === "string" ? x.company : x.company?.name);
const freehireId = (x: any) => (/^[\w-]{6,200}$/.test(String(x?.id ?? "")) ? String(x.id) : null);
/** freehire's postings for a title, from the last `days` days. Its search finds nothing with "(m|w|d)" in the words. */
async function freehireSearch(title: string, days = 60): Promise<any[]> {
  const q = String(title)
    .replace(/\([^)]*\)/g, " ")
    .replace(/[|/]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  if (!q) return [];
  const r = await runCli(["freehire", "search", "-q", q, "--jobage", String(days), "--no-description", "--format", "json"], 45000);
  try {
    const d = JSON.parse(r.out);
    return Array.isArray(d) ? d : (d.jobs ?? d.results ?? []);
  } catch {
    return [];
  }
}
/** freehire's id for a posting it listed, found again by its title and company (for postings stored before the id was kept). */
export async function findFreehireId(title: string, company: string): Promise<string | null> {
  if (!title || !company) return null;
  const hit = (await freehireSearch(title)).find(x => flat(x.title) === flat(title) && flat(companyOf(x)) === flat(company));
  return freehireId(hit);
}

/* ---------------- a posting whose link no longer leads to it ---------------- */
const townOf = (place: any) => flat(String(place ?? "").split(/[,(]/)[0]);
/** A title without the town a board adds to it ("... (m|w|d) - Musterstadt"): some employers post one job once per town,
 *  and the board removes those copies one by one. */
export function roleOf(title: string, place?: string | null): string {
  const t = flat(title),
    p = townOf(place);
  return p && t.endsWith(" " + p) ? t.slice(0, -p.length).trim() : t;
}
/** The same job still published: freehire's postings with the same company and title whose link still works, the same
 *  town first. One in another town only with `anyTown` (when the person opens it and is told the town) or the same advert
 *  text: freehire rewrites each copy's text, so the text rarely tells (2026-12-21: one town's copy of a
 *  posting shared 4 of 24 marks with another town's, an unrelated posting 1). */
export async function liveCopy(v: any, anyTown = false): Promise<{ url: string; place: string | null } | null> {
  const role = roleOf(v.title, v.location),
    company = flat(v.company),
    here = townOf(v.location);
  if (!role || !company) return null;
  const mine = v.print?.length ? v.print : print(texts.get(String(v.url))?.text ?? "");
  const hits = (await freehireSearch(String(v.title), 30))
    .filter(x => freehireId(x) && x.id !== v.freehire_id && flat(companyOf(x)) === company && roleOf(x.title, x.location) === role)
    .sort((a, b) => Number(townOf(b.location) === here) - Number(townOf(a.location) === here))
    .slice(0, 6);
  const found = await Promise.all(
    hits.map(async x => {
      const r = await fetchPosting("", x.id).catch(() => null);
      if (!r || r.closed) return null;
      if (!anyTown && townOf(x.location) !== here && !alike(mine, print(r.text ?? ""))) return null;
      if (r.link && (await checkLink(r.link)) === "gone") return null; // a copy the board removed too
      return { url: r.link ?? `https://freehire.me/jobs/${x.id}`, place: x.location ?? null };
    }),
  );
  return found.find(x => x) ?? null;
}
/** Points a stored posting at a new link (and its town, when the copy is another town's): the text kept under the old
 *  link is kept under the new one too. */
function moveTo(key: string, url: string, place: string | null) {
  const doc = readSeen(),
    e = doc.seen[key];
  if (!e) return;
  const kept = texts.get(String(e.url));
  e.url = url;
  if (place && townOf(place) !== townOf(e.location)) e.location = place;
  e.checked = today();
  writeSeen(doc);
  if (kept) texts.set(url, kept);
}
/** Where opening a posting's link should go: the link while it still leads to the posting; else the same job where it is
 *  still published (the posting keeps that link from now on), else freehire's copy of it, else nowhere: it has closed
 *  and leaves the list. Links of other things, and LinkedIn's (it needs the person's sign-in), open as they are. */
export async function openPosting(url: string): Promise<{ url: string | null; note?: "moved" | "copy" | "gone"; place?: string | null }> {
  const u = canonUrl(url),
    found = Object.entries<any>(readSeen().seen).find(([, v]) => v.url && canonUrl(v.url) === u);
  let host = "";
  try {
    host = new URL(u).hostname;
  } catch {}
  if (!found || !host || /(^|\.)(linkedin\.com|freehire\.me)$/i.test(host)) return { url };
  if ((await checkLink(url)) !== "gone") return { url };
  const [key, v] = found;
  const copy = await liveCopy(v, true).catch(() => null);
  if (copy) {
    moveTo(key, copy.url, copy.place);
    return { url: copy.url, note: "moved", place: copy.place };
  }
  if (v.freehire_id && !(await freehireLink(v.freehire_id)).closed)
    return { url: `https://freehire.me/jobs/${v.freehire_id}`, note: "copy" };
  const doc = readSeen(),
    e = doc.seen[key];
  if (e?.status === "ranked") {
    e.status = "expired";
    e.checked = today();
    writeSeen(doc);
    texts.drop(String(v.url));
  }
  return { url: null, note: "gone" };
}
/** The text of a posting, by every way Radar has: the text the search gave, the copy it kept, the page behind the link,
 *  and freehire's copy (also when its id was lost: found again by title and company). What it finds is kept. */
export async function readKnown(url: string): Promise<{
  text: string | null;
  location: string | null;
  closed: boolean;
  source: string;
  error?: string | null;
  link?: string | null;
  moved?: boolean;
}> {
  const u = canonUrl(url),
    found = Object.entries<any>(readSeen().seen).find(([, v]) => v.url && canonUrl(v.url) === u),
    key = found?.[0],
    known = found?.[1];
  if (known?.text) return { text: String(known.text), location: known.location ?? null, closed: false, source: known.via ?? "search" };
  const kept = texts.get(url);
  if (kept) return kept;
  let r = await fetchPosting(url).catch((e: any) => ({
    text: null,
    location: null,
    closed: false,
    source: "web",
    error: String(e?.message ?? e),
  }));
  if (!r.text && !r.closed && known && (known.freehire_id || /^freehire/.test(known.portal ?? ""))) {
    const id = known.freehire_id ?? (await findFreehireId(known.title, known.company));
    const f = id ? await fetchPosting("", id).catch(() => null) : null;
    if (f && (f.text || f.closed)) {
      r = { ...f, link: null };
      if (id && !known.freehire_id && key) {
        const doc = readSeen();
        if (doc.seen[key]) {
          doc.seen[key].freehire_id = id;
          writeSeen(doc);
        }
      }
    }
  }
  if (r.text) texts.set(url, r);
  return r;
}

/* ---------------- which searches bring something: kept per search, for the person to decide (Radar never drops one itself) ---------------- */
export const QUERY_STATS = join(DATA_DIR, "query-stats.json");
type QueryStat = { runs: number; raw: number; stored: number; relevant: number; first: string; last: string };
export function noteQueries(perQuery: Record<string, { raw: number; stored: number; relevant: number }>) {
  const doc = readJson<{ queries: Record<string, QueryStat> }>(QUERY_STATS, { queries: {} }),
    d = today();
  for (const [label, s] of Object.entries(perQuery)) {
    const q = (doc.queries[label] ??= { runs: 0, raw: 0, stored: 0, relevant: 0, first: d, last: d });
    q.runs++;
    q.raw += s.raw;
    q.stored += s.stored;
    q.relevant += s.relevant;
    q.last = d;
  }
  writeJson(QUERY_STATS, doc);
}
/** Every search with what it brought: results, new ones only it found, and how the postings it found were judged.
 *  `weak` = searched at least 5 times and nothing it alone found ever reached the list. Only for searches still in use. */
export function queryAudit() {
  const stats = readJson<{ queries: Record<string, QueryStat> }>(QUERY_STATS, { queries: {} }).queries,
    now = new Set(scrapeTasks(readScrapeCfg(), 1).map(t => t.label));
  const by: Record<string, { interesting: number; maybe: number; applied: number }> = {};
  for (const v of Object.values<any>(readSeen().seen))
    if (v.q) {
      const b = (by[v.q] ??= { interesting: 0, maybe: 0, applied: 0 });
      if (v.rank_verdict === "interesting") b.interesting++;
      else if (v.rank_verdict === "maybe") b.maybe++;
      if (v.status === "applied") b.applied++;
    }
  const list = Object.entries(stats)
    .filter(([label]) => now.has(label))
    .map(([label, s]) => {
      const b = by[label] ?? { interesting: 0, maybe: 0, applied: 0 },
        good = b.interesting + b.maybe + b.applied;
      return { label, ...s, ...b, weak: s.runs >= 5 && good === 0, empty: s.runs >= 5 && s.raw === 0 };
    })
    .sort((a, b) => Number(b.weak) - Number(a.weak) || a.relevant - b.relevant);
  return {
    since: Object.values(stats).reduce((m, s) => (!m || s.first < m ? s.first : m), ""),
    searches: now.size,
    measured: list.length,
    list,
    paused: readScrapeCfg().paused ?? [],
  };
}
/** Searches the person chose to stop (from the weak ones in Insights), or to start again. Kept by name: nothing else in
 *  their search changes, and the same search with another place or board still runs. */
export function pauseSearches(labels: unknown, on: boolean) {
  const cfg = readScrapeCfg(),
    want = (Array.isArray(labels) ? labels : []).map(String).filter(Boolean).slice(0, 200);
  const now = new Set(scrapeTasks({ ...cfg, paused: [] }, 1).map(t => t.label)),
    paused = new Set(cfg.paused ?? []);
  for (const l of want)
    if (!on) paused.delete(l);
    else if (now.has(l)) paused.add(l);
  if (paused.size) cfg.paused = [...paused];
  else delete cfg.paused;
  writeJson(SCRAPE_CFG, cfg);
  return { paused: cfg.paused ?? [] };
}
