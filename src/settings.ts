/** What this person is looking for and how Radar is set up: the profile, the search, the topics Claude knows about, settings. */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TOPICS, topicsFromRepo } from "./profile";
import { ROOT } from "./root";
import { askObject, claudeReady, connect } from "./claude";
import { DATA_DIR, HttpError, LEADS, PROFILE_MD, SETTINGS, TRACKER, profileName, readJson, today, writeJson, writeText } from "./store";
import { SCRAPE_CFG, SCRAPE_PORTALS, type ScrapeCfg, readScrapeCfg, sha6 } from "./seen";

/** Whether this folder prepares applications Radar's own way (src/apply-flow.ts): LaTeX CVs and letters in cv/ and
 *  cover_letters/, and both compilers installed. A template of its own (an ACTIVE-TEMPLATE block written by the old repo's
 *  /add-template) needs commands Radar does not know: such a folder makes its documents in the window ("Make CV and letter").
 *  Looked at once a minute at most, with agent-browser (each look through PATH takes ~2 ms, and the window asks often). */
let kit = { at: 0, ok: false, browser: false };
export function latexKit(): boolean {
  lookKit();
  return kit.ok;
}
function lookKit() {
  if (Date.now() - kit.at < 60000) return;
  const has = (dir: string, re: RegExp) => {
    try {
      return readdirSync(join(ROOT, dir)).some(f => re.test(f));
    } catch {
      return false;
    }
  };
  const custom = () =>
    ["05-cv-templates.md", "06-cover-letter-templates.md"].some(f => {
      try {
        return readFileSync(join(ROOT, ".claude/skills/job-application-assistant", f), "utf8").includes("ACTIVE-TEMPLATE");
      } catch {
        return false;
      }
    });
  kit = {
    at: Date.now(),
    ok: has("cv", /\.tex$/i) && has("cover_letters", /\.(tex|cls)$/i) && !!Bun.which("lualatex") && !!Bun.which("xelatex") && !custom(),
    browser: !!Bun.which("agent-browser"),
  };
}
/** Claude Code, LaTeX and agent-browser are optional: the window hides what this computer cannot do. */
export function features() {
  return {
    claude: claudeReady(),
    connect,
    apply: claudeReady() && latexKit(),
    fill: claudeReady() && latexKit() && kit.browser,
    setup:
      !existsSync(TRACKER) &&
      !readScrapeCfg().sources.linkedin?.queries?.length &&
      !Object.keys(readJson<any>(SETTINGS, {}).profile?.facts ?? {}).length,
    ownProfile: !existsSync(PROFILE_MD) || readFileSync(PROFILE_MD, "utf8").startsWith(PROFILE_MARK),
  };
}
const PROFILE_MARK = "<!-- written by Radar: edit it from the app -->";
type Profile = {
  name: string;
  jobs: string[];
  places: string[];
  remote: boolean;
  tech: boolean;
  avoid: string;
  about: string;
  facts: Record<string, string>;
};
/** What this person is looking for right now: what the form and the chat show and change. */
export function currentProfile(): Profile {
  const cfg = readScrapeCfg(),
    li = cfg.sources.linkedin ?? {},
    own = features().ownProfile;
  return {
    name: profileName(),
    about: "",
    facts: {},
    ...readJson<any>(SETTINGS, {}).profile,
    jobs: li.queries ?? [],
    places: li.locations ?? [],
    remote: !!li.remote,
    tech: cfg.sources.freehire?.enabled === true,
    avoid: own ? (cfg.exclude ?? "") : String(readJson<any>(SETTINGS, {}).profile?.avoid ?? ""),
  };
}
/** Only the fields given change. The previous search settings are kept in radar/backups. */
export function saveProfile(b: any) {
  const list = (v: any) =>
    (Array.isArray(v) ? v : String(v ?? "").split(/\r?\n/))
      .map((x: any) => String(x).trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 30);
  const cur = currentProfile(),
    cfg = readScrapeCfg(),
    own = features().ownProfile;
  const next: Profile = { ...cur };
  if (b.jobs !== undefined) next.jobs = list(b.jobs);
  if (b.places !== undefined) next.places = list(b.places);
  for (const k of ["remote", "tech"] as const) if (b[k] !== undefined) next[k] = !!b[k];
  if (b.name !== undefined) next.name = String(b.name).replace(/\s+/g, " ").trim().slice(0, 80);
  if (b.avoid !== undefined) next.avoid = (Array.isArray(b.avoid) ? b.avoid.join(", ") : String(b.avoid)).trim().slice(0, 600);
  if (b.about !== undefined) next.about = String(b.about).trim().slice(0, 6000);
  if (b.facts && typeof b.facts === "object") {
    next.facts = { ...cur.facts };
    for (const [k, v] of Object.entries(b.facts))
      if (k in TOPICS) {
        const t = (Array.isArray(v) ? v.join("\n") : String(v ?? "")).trim().slice(0, 6000);
        if (k === "about") next.about = t;
        else next.facts[k] = t;
      }
  }
  if (b.jobs !== undefined && !next.jobs.length) throw new HttpError(400, "Write at least one job");
  if (existsSync(SETTINGS)) {
    mkdirSync(join(DATA_DIR, "backups"), { recursive: true });
    writeFileSync(join(DATA_DIR, "backups", "settings-previous.json"), readFileSync(SETTINGS));
  }
  if (["jobs", "places", "remote", "tech", "avoid", "portals"].some(k => b[k] !== undefined)) saveSearch(b, cur, next, cfg, own);
  writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), profile: next });
  if (own)
    writeText(
      PROFILE_MD,
      [
        PROFILE_MARK,
        "# Candidate profile",
        "",
        `**Name:** ${next.name}`,
        "",
        "## Looking for",
        ...next.jobs.map(j => `- ${j}`),
        "",
        "## Where",
        ...next.places.map(x => `- ${x}`),
        next.remote ? "- Remote also works" : "",
        "",
        "## Not interested in",
        next.avoid || "(nothing said)",
        ...Object.entries(TOPICS).flatMap(([k, what]) => {
          const t = k === "about" ? next.about : next.facts[k];
          return t ? ["", `## ${k[0].toUpperCase() + k.slice(1)} (${what})`, t] : [];
        }),
        "",
      ].join("\n"),
    );
}
function saveSearch(b: any, cur: Profile, next: Profile, cfg: ScrapeCfg, own: boolean) {
  const S = cfg.sources;
  if (existsSync(SCRAPE_CFG)) {
    mkdirSync(join(DATA_DIR, "backups"), { recursive: true });
    writeFileSync(join(DATA_DIR, "backups", "scrape-previous.json"), readFileSync(SCRAPE_CFG));
  }
  const same = (a: any, c: any) => JSON.stringify(a) === JSON.stringify(c);
  if (!same(next.jobs, cur.jobs)) {
    // a title filter written for the old jobs must not hide the new ones
    // (a pattern matches inside words, so a shortened word also lets plurals in; a list matches whole words only, so it gets them whole)
    const full = [
      ...new Set(
        next.jobs
          .filter(j => !cur.jobs.includes(j))
          .flatMap(j => j.split(/[\s,/]+/))
          .filter(w => w.length > 3),
      ),
    ];
    if (cfg.include && full.length) {
      if (/[|()\\]/.test(cfg.include))
        cfg.include += "|" + full.map(w => (w.length > 5 ? w.slice(0, -1) : w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
      else {
        const has = new Set(cfg.include.split(/[,;\n]/).map(w => w.trim().toLowerCase())),
          add = full.filter(w => !has.has(w.toLowerCase()));
        if (add.length) cfg.include += ", " + add.join(", ");
      }
    }
    for (const k of ["freehire", "tecnoempleo"]) S[k] = { enabled: false, ...S[k], queries: next.jobs };
  }
  if (!same([next.jobs, next.places, next.remote], [cur.jobs, cur.places, cur.remote])) cfg.wide = true;
  S.linkedin = { ...S.linkedin, enabled: S.linkedin?.enabled !== false, queries: next.jobs, locations: next.places, remote: next.remote };
  if (b.tech !== undefined) for (const k of ["freehire", "tecnoempleo"]) S[k] = { ...S[k], enabled: next.tech };
  if (own && !S.eures) S.eures = { enabled: true }; // public employment services: every trade
  if (next.remote && !cur.remote && !S["remote-boards"]) S["remote-boards"] = { enabled: true }; // remote work just switched on: the remote-only boards too
  if (b.portals && typeof b.portals === "object")
    for (const [k, v] of Object.entries(b.portals)) if (SCRAPE_PORTALS.includes(k)) S[k] = { ...S[k], enabled: !!v };
  if (own) {
    if (next.avoid) cfg.exclude = next.avoid;
    else delete cfg.exclude;
  }
  writeJson(SCRAPE_CFG, cfg);
}
export const VIEW = join(DATA_DIR, "profile-view.json"),
  viewOf = (md: string) => sha6(md.slice(0, md.indexOf("## Repo Structure")));
/** Everything known about the person, by topic: what they told Radar, else what the original repo's profile says. */
export function topics() {
  const P = currentProfile();
  let repo: Record<string, string> = {};
  if (!features().ownProfile) {
    const md = readFileSync(PROFILE_MD, "utf8"),
      v = readJson<any>(VIEW, {});
    repo = v.of === viewOf(md) ? v.topics : topicsFromRepo(md);
  }
  return Object.keys(TOPICS).map(id => ({ id, text: (id === "about" ? P.about : P.facts[id]) || (repo as any)[id] || "" }));
}
/** Criteria they accepted after a rescue or from their results (criteria.ts): they travel with every triage. */
export type Criterion = { at: string; text: string; from?: string };
export const readCriteria = (): Criterion[] => readJson<any>(SETTINGS, {}).criteria ?? [];
/** For the triage prompt: what they decided later, newest last. */
export function criteriaText(): string {
  const c = readCriteria();
  if (!c.length) return "";
  return `\n\n## Criteria they changed later (these win over everything above)\n${c.map(x => `- ${x.text}`).join("\n")}`;
}
/** What they changed in Radar after writing the original repo's profile. */
export function latest(): string {
  if (features().ownProfile) return "";
  const P = currentProfile(),
    t = [
      ...Object.entries(P.facts)
        .filter(([, v]) => v)
        .map(([k, v]) => `${k}: ${v}`),
      P.about,
      P.avoid ? `Not interested in: ${P.avoid}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  return t && `\n\n## Latest preferences they gave (these win over the profile above)\n${t}`;
}
export function saveSettings(body: any) {
  const cur = readJson<any>(SETTINGS, {});
  const next = { ...cur };
  if (body.timezone !== undefined) {
    try {
      new Intl.DateTimeFormat("en", { timeZone: body.timezone });
      next.timezone = body.timezone || undefined;
    } catch {
      throw new HttpError(400, "Unknown time zone");
    }
  }
  if (body.language !== undefined) next.language = ["en", "es"].includes(body.language) ? body.language : undefined;
  if (body.availability !== undefined) next.availability = body.availability;
  if (typeof body.cvPhoto === "boolean") next.cvPhoto = body.cvPhoto;
  if (body.reminders) next.reminders = { on: !!body.reminders.on, leads: LEADS.filter(l => body.reminders.leads?.includes(l)) };
  writeJson(SETTINGS, next);
}
/** The original repo's profile is long and in English: Claude rewrites it once, for the profile page only. */
export async function tidyProfile(lang: string) {
  if (features().ownProfile) return;
  const md = readFileSync(PROFILE_MD, "utf8"),
    raw = topicsFromRepo(md);
  const a = await askObject(
    `Rewrite this profile for a profile page, in ${lang === "en" ? "English" : "Spanish"}. Short and easy to scan. Keep only facts that are there. Answer with ONLY a JSON object {"<topic>":["line",...]}. Topics and the exact format of their lines: ${Object.entries(
      TOPICS,
    )
      .map(([k, v]) => `${k} (${v})`)
      .join(
        "; ",
      )}. At most 7 experience lines (what they did: 20 words at most), 16 skills, and 7 lines in the others. Put every fact in the topic where it belongs.`,
    JSON.stringify(raw),
  );
  writeJson(VIEW, {
    of: viewOf(md),
    topics: Object.fromEntries(Object.keys(TOPICS).map(k => [k, (Array.isArray(a[k]) ? a[k] : []).map(String).join("\n")])),
  });
}
/** What they asked the chat to keep doing ("ask me before changing the search"): kept across sessions and updates,
 *  read by the chat's instructions. Changed by the chat's remember/forget actions and the list in "Qué busco". */
export const readChatRules = (): string[] => {
  const r = readJson<any>(SETTINGS, {}).chatRules;
  return Array.isArray(r) ? r.map(String) : [];
};
/** What they told the chat that a later conversation, on another day, will need ("el lunes 21 no trabajo"): kept
 *  across conversations, days and updates until the last day it matters, and given with every chat message. Before
 *  this the chat forgot a day off told two days earlier once its conversation had started again (2026-12). Changed by
 *  the chat's keep_fact/forget_fact actions and its "What the chat remembers" list. */
export type ChatFact = { text: string; at: string; until?: string };
const isYmd = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
const storedFacts = (): any[] => {
  const r = readJson<any>(SETTINGS, {}).chatFacts;
  return Array.isArray(r) ? r : [];
};
/** The facts still true today: one whose last day is past is left out (and dropped at the next change). */
export const readChatFacts = (day = today()): ChatFact[] =>
  storedFacts()
    .filter(f => f && typeof f.text === "string" && f.text.trim() && !(isYmd(f.until) && f.until < day))
    .map(f => ({ text: String(f.text), at: isYmd(f.at) ? f.at : "", ...(isYmd(f.until) ? { until: f.until } : {}) }));
export function chatFacts(b: any): { facts: ChatFact[] } {
  let f = readChatFacts();
  const add = String(b?.add ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240),
    del = String(b?.remove ?? "")
      .replace(/\s+/g, " ")
      .trim();
  const low = (s: string) => s.toLowerCase();
  if (add)
    f = [...f.filter(x => low(x.text) !== low(add)), { text: add, at: today(), ...(isYmd(b?.until) ? { until: b.until } : {}) }].slice(-40);
  if (del) f = f.filter(x => x.text !== del && !(del.length >= 8 && low(x.text).includes(low(del))));
  if (add || del || f.length !== storedFacts().length) writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), chatFacts: f });
  return { facts: f };
}
export function chatRules(b: any): { rules: string[] } {
  let r = readChatRules();
  const add = String(b?.add ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240),
    del = String(b?.remove ?? "")
      .replace(/\s+/g, " ")
      .trim();
  const low = (s: string) => s.toLowerCase();
  if (add && !r.some(x => low(x) === low(add))) r = [...r, add].slice(-20);
  if (del) r = r.filter(x => x !== del && !(del.length >= 8 && low(x).includes(low(del))));
  if (add || del) writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), chatRules: r });
  return { rules: r };
}
