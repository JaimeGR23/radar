/**
 * Radar's engine: serves the window (src/web, put together in web/page.ts) on 127.0.0.1 and a small JSON API over plain files in the
 * data folder (see root.ts): job_search_tracker.csv, job_scraper/seen_jobs.json and radar/*.json.
 * Binds to loopback only; every write needs the X-Radar header (a cross-site page cannot send it without a
 * CORS preflight, which this server never answers). AI features run Claude Code headless if it is installed.
 * The work itself is in the modules it imports: store (the files), apps, jobs, triage, claude, assistant, application-docs...
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import PDFJS from "pdfjs-dist/legacy/build/pdf.min.mjs" with { type: "file" };
import PDFJS_WORKER from "pdfjs-dist/legacy/build/pdf.worker.min.mjs" with { type: "file" };
import ICON from "../assets/radar.ico" with { type: "file" };
import { INDEX_HTML, SCRIPT_HASHES } from "./web/page";
import { spanish } from "./say.js";
import { chatMeeting, discardChat, newChat, importMessages, markChat, pasteChat, restoreChat, think } from "./chats";
import { copyOldFiles, findOldData, officeText, oldData } from "./profile";
import { type Doc, docHtml, letterText, setText } from "./docs";
import {
  addMailbox,
  adoptMail,
  brief,
  checkMailboxes,
  composeDraft,
  conversation,
  forgetWords,
  keepMail,
  loadMail,
  mailState,
  markMail,
  progress,
  removeMailbox,
  reply,
  saveDraft,
  searchMail,
  undoMail,
  webMail,
} from "./mail";
import { answerMock, deleteMock, profileAdvice, readPractice, review, startMock, topic } from "./practice";
import { readReminders, syncReminders } from "./reminders";
import { backupIfDue, backupState, makeBackup, setBackup } from "./backup";
import { ROOT } from "./root";
import { VERSION, checkUpdate, update } from "./update";
import { newsSince } from "./changes";
import {
  CONTACTS,
  DATA_DIR,
  EVENTS,
  FIRST_RUN,
  HttpError,
  PROFILE_MD,
  type Row,
  SETTINGS,
  TRACKER,
  inLang,
  mtime,
  normStatus,
  profileName,
  readEvents,
  readJson,
  readTable,
  readTracker,
  rowKeys,
  today,
  writeJson,
  writeTracker,
} from "./store";
import {
  DOCS,
  PHOTO,
  REJECTED,
  SALARIES,
  contactLine,
  docFile,
  docKey,
  docKeys,
  docPdf,
  documentPath,
  estimateSalary,
  keepPosting,
  makeDoc,
  photoUri,
  rejectedFiles,
  savePdf,
  tidyDocuments,
  writeDoc,
} from "./application-docs";
import {
  chatFacts,
  chatRules,
  currentProfile,
  features,
  readCriteria,
  saveProfile,
  saveSettings,
  tidyProfile,
  topics,
  VIEW,
  viewOf,
} from "./settings";
import { asking, checkClaude, claudeUsage, connect, connectClaude, quiet } from "./claude";
import {
  addCompany,
  auditSites,
  importContacts,
  jobDetail,
  jobHistory,
  listJobs,
  locateMissing,
  myCompanies,
  openPosting,
  readContacts,
  readSites,
  removeCompany,
  retrySites,
  runScrape,
  saveJob,
  saveScrapeCfg,
  scrape,
  scrapeTasks,
  scrapeWindowDays,
  searchJobs,
  updateJob,
  queryAudit,
  pauseSearches,
} from "./jobs";
import { SCRAPE_PORTALS, SEEN, readScrapeCfg, readSeen, slugify, writeSeen } from "./seen";
import {
  addApp,
  deleteApp,
  deleteEvent,
  deleteNote,
  eventsIcs,
  markApplied,
  readNotes,
  updateApp,
  upsertEvent,
  upsertNote,
  folderName,
} from "./apps";
import { alerting, readAlerts, runAlerts, saveAlerts, tell } from "./job-alerts";
import { newLanguage, runTriage, triage } from "./triage";
import { applyCriteria, removeCriterion, rescue, thinkCriteria, unrescue } from "./criteria";
import { answerQuestion, openQuestions } from "./questions";
import { enoughToLearn, outcomes, thinkOutcomes } from "./outcomes";
import { costSummary, recentRuns } from "./costs";
import { checkConfirmations, formKeyOk, loginCode } from "./mail-checks";
import { streamChat } from "./assistant";
import { logError } from "./safety";
import { writeFollowUps } from "./follow-ups";
import { clearPrepChat, deletePrep, prepChat, readPreps, startPrep, tickPrep } from "./interview-prep";

/* ---------------- data snapshot ---------------- */
/** The posting as it was when they applied, kept with the application's documents. */
const keptPosting = (company: string, role: string) => {
  const f = `documents/applications/${folderName(company || "", role || "")}/job_posting.md`;
  return existsSync(join(ROOT, f)) ? f : null;
};
/** What the window shows changed: everything but the postings, which have their own mark (a search or a triage rewrites
 *  them every few seconds, and the window then only needs the postings again, not all the rest). */
const version = () =>
  `${mtime(TRACKER)}:${mtime(EVENTS)}:${mtime(SETTINGS)}:${mtime(join(DATA_DIR, "notes.json"))}:${mtime(join(DATA_DIR, "practice.json"))}:${mtime(join(DATA_DIR, "prep.json"))}:${mtime(join(DATA_DIR, "mail.json"))}:${mtime(DOCS)}:${mtime(SALARIES)}:${mtime(VIEW)}:${mtime(PHOTO)}:${update.state}:${connect.state}`;
/** The postings list changed: the stored postings, the applications (a posting with an application shows as tracked), the
 *  contacts named on them, or the day (what is recent). */
const jobsVersion = () => `${mtime(SEEN)}:${mtime(TRACKER)}:${mtime(CONTACTS)}:${today()}`;
/** A CV or similar document the person picked in the window. */
async function saveDocument(req: Request, name: string): Promise<{ path: string }> {
  const ext = /\.(pdf|docx|odt|txt|md|png|jpe?g)$/i.exec(name)?.[0].toLowerCase();
  if (!ext) throw new HttpError(400, "Use a PDF, a Word document (.docx), a photo or a text file.");
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > 20e6) throw new HttpError(400, "That file is empty or too big (20 MB at most).");
  const stem = slugify(name.slice(0, -ext.length)).slice(0, 60) || "document",
    dir = join(ROOT, "documents", "cv");
  mkdirSync(dir, { recursive: true });
  let file = stem + ext;
  for (let n = 2; existsSync(join(dir, file)); n++) file = `${stem}-${n}${ext}`;
  let text = "";
  if (ext === ".docx" || ext === ".odt")
    try {
      text = officeText(data);
    } catch {
      throw new HttpError(400, "That document could not be read. Save it as PDF and try again.");
    }
  writeFileSync(join(dir, file), data);
  if (text) {
    file += ".txt";
    writeFileSync(join(dir, file), text, "utf8");
  } // Claude cannot open Word files
  return { path: `documents/cv/${file}` };
}
/** The system's own "choose a folder" window. */
async function pickFolder(): Promise<string> {
  const r = await quiet(
    process.platform === "win32"
      ? [
          "powershell.exe",
          "-NoProfile",
          "-STA",
          "-Command",
          "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form -Property @{TopMost=$true;ShowInTaskbar=$false;Opacity=0}; $f.Show(); $d=New-Object Windows.Forms.FolderBrowserDialog; if($d.ShowDialog($f) -eq 'OK'){$d.SelectedPath}",
        ]
      : ["osascript", "-e", "POSIX path of (choose folder)"],
    5 * 60000,
  );
  return r.code === 0 ? r.out.trim() : "";
}
/** Brings over what they had in the original ai-job-search folder. Nothing already here is overwritten or lost. */
function importOld(dir: string) {
  if (!oldData(dir) || resolve(dir) === ROOT) throw new HttpError(400, "There is no ai-job-search data in that folder.");
  const files = copyOldFiles(dir, ROOT);
  const csv = join(dir, "job_search_tracker.csv");
  let apps = 0;
  if (existsSync(csv)) {
    const [head = [], ...body] = readTable(readFileSync(csv)),
      mine = readTracker(),
      have = new Set(rowKeys(mine.rows));
    const rows = body.map(c => Object.fromEntries(head.map((x, i) => [x, c[i] ?? ""]))) as Row[],
      keys = rowKeys(rows),
      add = rows.filter((_, i) => !have.has(keys[i]));
    apps = add.length;
    if (apps) writeTracker([...new Set([...mine.header, ...head])], [...mine.rows, ...add]);
  }
  const old = readJson<any>(join(dir, "job_scraper", "seen_jobs.json"), {}).seen;
  if (old) {
    const doc = readSeen();
    doc.seen = { ...old, ...doc.seen };
    writeSeen(doc);
  }
  for (const f of ["events.json", "notes.json"]) {
    const a = join(dir, "radar", f),
      z = join(DATA_DIR, f);
    if (existsSync(a) && !existsSync(z)) writeJson(z, readJson(a, {}));
  }
  return { apps, files };
}
function snapshot() {
  const { rows } = readTracker();
  const keys = rowKeys(rows);
  return {
    version: version(),
    jobsVersion: jobsVersion(),
    trackerFound: existsSync(TRACKER),
    trackerUpdatedAt: mtime(TRACKER) || null,
    profile: { name: profileName() },
    features: features(),
    apps: rows.map((r, i) => ({
      key: keys[i],
      date: r.date,
      company: r.company,
      sector: r.sector,
      role: r.role,
      roleType: r.role_type,
      channel: r.channel,
      status: normStatus(r.status || ""),
      contact: r.contact_person,
      fit: r.fit_rating === "" || r.fit_rating == null ? null : Number(r.fit_rating),
      notes: r.notes,
      cvFile: r.cv_file,
      coverFile: r.cover_letter_file,
      source: r.source,
      deadline: r.deadline,
      cvPdf: docPdf(r.cv_file, "cv"),
      coverPdf: docPdf(r.cover_letter_file, "cover"),
      posting: keptPosting(r.company, r.role),
      docKey: docKey({ company: r.company, title: r.role, url: r.source }),
    })),
    events: readEvents(),
    mail: mailState(),
    notes: readNotes(),
    settings: readJson<any>(SETTINGS, {}),
    search: currentProfile(),
    topics: topics(),
    sites: readSites(),
    myCompanies: myCompanies(),
    contacts: readContacts().length,
    portals: (S => Object.fromEntries(SCRAPE_PORTALS.map(k => [k, !!S[k] && S[k].enabled !== false])))(readScrapeCfg().sources),
    folder: ROOT,
    photo: mtime(PHOTO) || null,
    untidy: !features().ownProfile && readJson<any>(VIEW, {}).of !== viewOf(readFileSync(PROFILE_MD, "utf8")),
    cvEmail: /[^\s·|<>()]+@[^\s·|<>()]+\.\w+/.exec(contactLine())?.[0]?.toLowerCase() ?? null,
    docs: docKeys(),
    salaries: readJson<any>(SALARIES, {}),
    alerts: readAlerts(),
    reminders: readReminders(),
    practice: readPractice(),
    preps: readPreps().preps,
    app: { version: VERSION, update, restarts: process.platform === "win32" },
    news: news(),
    oldFiles: existsSync(REJECTED) ? rejectedFiles(true).flatMap(x => x.files).length : 0,
  };
}
/* ---------------- what is new: shown once after an update ---------------- */
// Before this existed nobody had a "seen" version: those who already used Radar see what came after 1.14.1.
function news() {
  if (FIRST_RUN && !readJson<any>(SETTINGS, {}).seenVersion) newsSeen();
  const seen = readJson<any>(SETTINGS, {}).seenVersion || "1.14.1";
  return newsSince(seen, VERSION).map(c => ({ version: c.version, lines: inLang("es", "en") === "en" ? c.en : c.es }));
}
export function newsSeen() {
  writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), seenVersion: VERSION });
}
const json = (v: unknown, status = 200) =>
  new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
function checkHost(req: Request) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) throw new HttpError(403, "Forbidden host");
}
function checkWrite(req: Request) {
  if (req.headers.get("x-radar") !== "1") throw new HttpError(403, "Missing X-Radar header");
}
/* The API answers only its own window and other Radars of this person: a secret per run, given to the window in its
   first address (then kept in a cookie of this port) and to other Radars in a file of the data folder. */
const SESSION = randomBytes(24).toString("hex"),
  SESSION_FILE = join(DATA_DIR, "session.token");
export const sessionToken = () => SESSION;
/** The secret of the Radar already running on this data folder ("" if none). */
export const runningToken = () => {
  try {
    return readFileSync(SESSION_FILE, "utf8").trim();
  } catch {
    return "";
  }
};
const sameSecret = (a: string | null | undefined, b: string) =>
  !!a && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cookieName = (port: number) => `radar${port}`;
/** A page of Radar opened in the person's normal browser (the Mac app does it for a CV or a calendar): it goes there with a
 *  code that works once, for a minute, never with the secret itself, which would stay in that browser's history (#77). */
const handoffs = new Map<string, { next: string; until: number }>();
const apiPath = (next: unknown) => {
  const n = String(next ?? "");
  return /^\/api\/[^\\\s]*$/.test(n) ? n : null;
};
export function handoff(next: unknown): string {
  const to = apiPath(next);
  if (!to) throw new HttpError(400, "Not a page of Radar");
  const now = Date.now();
  for (const [k, v] of handoffs) if (v.until < now) handoffs.delete(k);
  if (handoffs.size > 50) throw new HttpError(429, "Too many pages at once");
  const code = randomBytes(18).toString("hex");
  handoffs.set(code, { next: to, until: now + 60_000 });
  return code;
}
/** The page a code opens, once; null when it was used, is too old or never existed. */
function handedOff(code: string | null): string | null {
  const h = code ? handoffs.get(code) : undefined;
  if (code) handoffs.delete(code);
  return h && h.until >= Date.now() ? h.next : null;
}
export function authorized(req: Request, port: number, token = SESSION): boolean {
  if (sameSecret(req.headers.get("x-radar-token"), token)) return true;
  const cookie = (req.headers.get("cookie") ?? "").split(/;\s*/).find(c => c.startsWith(cookieName(port) + "="));
  return sameSecret(cookie?.slice(cookieName(port).length + 1), token);
}

export let serverPort = 0,
  pages = 0,
  showWindow = () => {};
export const onWindow = (fn: () => void) => {
  showWindow = fn;
};
let quit = async () => {},
  again = () => {};
/** How this program ends itself, and how it starts the version that was downloaded. */
export const onQuit = (end: () => Promise<void>, restart: () => void) => {
  quit = end;
  again = restart;
};
const notBusy = () => {
  if (busy())
    throw new HttpError(
      409,
      inLang("Radar está terminando algo. Prueba en un momento.", "Radar is finishing something. Try again in a moment."),
    );
};
/** Windows currently open, and work that should finish even if the window is closed. */
export const openPages = () => pages > 0;
export const busy = () =>
  !!scrape.running ||
  !!triage.running ||
  connect.state === "installing" ||
  alerting ||
  asking > 0 ||
  progress.running ||
  update.state === "downloading";
/** Each open window holds this stream; when the last one ends, the program can quit. */
function alive(signal: AbortSignal): Response {
  let beat: ReturnType<typeof setInterval>,
    open = true;
  pages++;
  const end = () => {
    if (open) {
      open = false;
      pages--;
      clearInterval(beat);
    }
  };
  signal.addEventListener("abort", end);
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(": hi\n\n");
        beat = setInterval(() => {
          try {
            c.enqueue(": on\n\n");
          } catch {
            end();
          }
        }, 20000);
      },
      cancel: end,
    }),
    { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } },
  );
}
/** Links go to the person's normal browser, where they are signed in. */
function openExternal(raw: string) {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new HttpError(400, "Bad link");
  }
  if (u.protocol !== "https:") throw new HttpError(400, "Bad link");
  Bun.spawn(
    process.platform === "win32"
      ? ["rundll32", "url.dll,FileProtocolHandler", u.href]
      : [process.platform === "darwin" ? "open" : "xdg-open", u.href],
    { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
  );
}

/* ---------------- the API: one line per address ---------------- */
/** The window itself. */
const page = () =>
  new Response(INDEX_HTML as unknown as string, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": `default-src 'self'; script-src 'self' ${SCRIPT_HASHES.join(" ")}; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'`,
    },
  });
/** What a route gets: the request, its address, and the JSON it sent (empty for GET, and for the routes in RAW, which read the request themselves). */
type Ctx = { req: Request; url: URL; body: any };
/** Routes whose request is not JSON (a picture, a file) or that read it themselves. */
const RAW = new Set(["POST /api/photo", "POST /api/upload", "POST /api/jobs/search"]);
/** "METHOD /path" -> what it answers. Every route but GET needs the X-Radar header (checked before it runs). */
const ROUTES: Record<string, (c: Ctx) => Promise<Response>> = {
  "GET /": async () => page(),
  "GET /index.html": async () => page(),
  "GET /icon.ico": async () => new Response(Bun.file(ICON as unknown as string), { headers: { "content-type": "image/x-icon" } }),
  "GET /api/ping": async () => json({ app: "radar", dir: ROOT, version: VERSION }),
  "GET /api/alive": async ({ req }) => alive(req.signal),
  "GET /api/data": async () => json(snapshot()),
  "GET /api/version": async () => json({ version: version(), jobs: jobsVersion() }),
  "GET /api/file": async ({ url }) => {
    // Application documents only (CV / cover-letter PDFs, archived postings): never anything else in the repo.
    const full = documentPath(String(url.searchParams.get("path") ?? ""));
    if (!full) return json({ error: "Not found" }, 404);
    const type = /\.pdf$/i.test(full) ? "application/pdf" : "text/plain; charset=utf-8";
    return new Response(Bun.file(full), {
      headers: {
        "content-type": type,
        "content-disposition": `inline; filename="${full.split(/[\\/]/).pop()}"`,
        "cache-control": "no-store",
      },
    });
  },
  "GET /pdf.mjs": async () =>
    new Response(Bun.file(PDFJS as unknown as string), { headers: { "content-type": "text/javascript; charset=utf-8" } }),
  "GET /pdf.worker.mjs": async () =>
    new Response(Bun.file(PDFJS_WORKER as unknown as string), { headers: { "content-type": "text/javascript; charset=utf-8" } }),
  "GET /api/photo": async () =>
    existsSync(PHOTO)
      ? new Response(Bun.file(PHOTO), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } })
      : json({ error: "Not found" }, 404),
  "GET /api/doc/html": async ({ url }) => {
    const d = readJson<Doc | null>(docFile(Object.fromEntries(url.searchParams)), null),
      kind = url.searchParams.get("kind") === "letter" ? "letter" : "cv";
    if (!d?.[kind]) return json({ error: "Not found" }, 404);
    return new Response(docHtml(d, kind, photoUri()), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'",
      },
    });
  },
  "GET /api/events.ics": async () =>
    new Response(eventsIcs(), {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": 'attachment; filename="radar.ics"',
        "cache-control": "no-store",
      },
    }),
  "GET /api/jobs": async ({ url }) =>
    json({ version: jobsVersion(), ...listJobs(Math.max(1, Math.min(90, Number(url.searchParams.get("days")) || 21))) }),
  "GET /api/jobs/history": async ({ url }) =>
    json(
      jobHistory(
        String(url.searchParams.get("q") ?? "").slice(0, 200),
        String(url.searchParams.get("status") ?? ""),
        Math.max(1, Math.min(500, Number(url.searchParams.get("limit")) || 200)),
      ),
    ),
  "GET /api/scrape": async () => {
    const c = readScrapeCfg();
    return json({
      status: scrape,
      triage,
      config: c,
      windowDays: scrapeWindowDays(c),
      tasks: scrapeTasks(c, 1).length,
      criteria: readCriteria(),
      questions: openQuestions(),
      pending: Object.values<any>(readSeen().seen).filter(v => v.status === "new" && !v.rank_date).length,
    });
  },
  "GET /api/costs": async ({ url }) =>
    json({ ...costSummary(Math.max(1, Math.min(120, Number(url.searchParams.get("days")) || 30))), runs: recentRuns(8) }),
  "GET /api/scrape/audit": async () => json(queryAudit()),
  "GET /api/jobs/detail": async ({ url }) =>
    json(await jobDetail(String(url.searchParams.get("portal") ?? ""), String(url.searchParams.get("id") ?? "").slice(0, 400))),
  "GET /api/claude/usage": async () => json({ usage: await claudeUsage() }),
  "GET /api/mail/progress": async () => json({ progress, keep: mailState().keep }),
  "POST /api/photo": async ({ req }) => {
    const d = Buffer.from(await req.arrayBuffer());
    if (d.length < 4 || d.length > 2e6 || d.readUInt16BE(0) !== 0xffd8) throw new HttpError(400, "That picture could not be used.");
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(PHOTO, d);
    return json({ ok: true });
  },
  "POST /api/upload": async ({ req, url }) => json(await saveDocument(req, String(url.searchParams.get("name") ?? ""))),
  "POST /api/jobs/search": async ({ req }) => json(await searchJobs(await req.json().catch(() => ({})))),
  "POST /api/scrape/pause": async ({ body }) => json(pauseSearches(body.labels, body.on !== false)),
  "POST /api/open": async ({ body }) => {
    // a posting whose link no longer leads to it opens where it is now; "anyway" opens the link as it is
    const o = body.anyway ? { url: String(body.url) } : await openPosting(String(body.url));
    if (o.url) openExternal(o.url);
    return json({ ok: true, ...o });
  },
  "POST /api/profile": async ({ body }) => {
    saveProfile(body);
    return json({ ok: true });
  },
  "POST /api/doc": async ({ body }) => {
    const d = readJson<Doc | null>(docFile(body), null);
    return json({ doc: d, letter: d ? letterText(d) : "", contact: contactLine() });
  },
  "POST /api/doc/make": async ({ body }) => {
    const d = await makeDoc(body);
    return json({ doc: d, letter: letterText(d) });
  },
  "POST /api/doc/text": async ({ body }) => {
    const f = docFile(body),
      d = readJson<Doc | null>(f, null);
    if (!d) throw new HttpError(404, "Not found");
    if (typeof body.photo === "boolean") d.photo = body.photo;
    else if (body.path === "contact" || body.path === "name") d[body.path as "name"] = String(body.value).trim().slice(0, 300);
    else setText(d, String(body.path), String(body.value ?? ""));
    writeDoc(f, d);
    return json({ doc: d, letter: letterText(d) });
  },
  "POST /api/doc/pdf": async ({ body }) => json(await savePdf(body)),
  "POST /api/salary": async ({ body }) => json(await estimateSalary(body)),
  "POST /api/profile/tidy": async ({ body }) => {
    await tidyProfile(String(body.lang));
    return json({ ok: true });
  },
  "POST /api/alerts": async ({ body }) => {
    await saveAlerts(body);
    return json({ ok: true });
  },
  "POST /api/alerts/test": async () => {
    const en = readJson<any>(SETTINGS, {}).language === "en";
    await tell(
      en ? "Radar test" : "Prueba de Radar",
      [{ title: en ? "This is how alerts will look" : "Así te llegarán los avisos", company: "Radar" }],
      readAlerts(),
    );
    return json({ ok: true });
  },
  "POST /api/alerts/run": async ({ body }) => {
    runAlerts(!!body.force).catch(() => {});
    return json({ ok: true });
  },
  "POST /api/tidy": async () => json({ deleted: tidyDocuments(true) }),
  "POST /api/update": async () => {
    await checkUpdate();
    return json({ update });
  },
  "POST /api/import/find": async () => json({ found: await findOldData(ROOT) }),
  "POST /api/import/pick": async () => {
    const dir = await pickFolder();
    return json({ dir, found: dir ? oldData(dir) : null });
  },
  "POST /api/import": async ({ body }) => json(importOld(String(body.dir ?? ""))),
  "GET /api/backup": async () => json(backupState()),
  "POST /api/backup": async ({ body }) => {
    const b = setBackup(body);
    return json(b.on && !b.last ? makeBackup() : b);
  },
  "POST /api/backup/now": async () => json(makeBackup()),
  "POST /api/backup/open": async () => {
    const d = backupState().dir;
    if (!d || !existsSync(d)) throw new HttpError(404, "There is no copy yet.");
    Bun.spawn([process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open", d], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    });
    return json({ ok: true });
  },
  "POST /api/folder": async () => {
    mkdirSync(ROOT, { recursive: true });
    Bun.spawn([process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open", ROOT], {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
    });
    return json({ ok: true });
  },
  "POST /api/claude/connect": async ({ body }) => {
    connectClaude(body);
    return json({ connect });
  },
  "POST /api/claude/check": async () => {
    await checkClaude();
    return json({ connect });
  },
  "POST /api/apps": async ({ body }) => {
    const key = addApp(body);
    keepPosting({ company: body.company, title: body.role, url: body.source }).catch(() => {});
    return json({ key });
  },
  "POST /api/apps/applied": async ({ body }) => {
    const { rows } = readTracker(),
      r = rows[rowKeys(rows).indexOf(String(body.key))];
    if (r) keepPosting({ company: r.company, title: r.role, url: r.source }).catch(() => {});
    return json(markApplied(String(body.key)));
  },
  "POST /api/quit": async () => {
    notBusy();
    setTimeout(quit, 100);
    return json({ ok: true });
  },
  "POST /api/restart": async () => {
    notBusy();
    again();
    return json({ ok: true });
  }, // the new version asks this one to quit
  "POST /api/window": async () => {
    showWindow();
    return json({ ok: true });
  },
  "POST /api/handoff": async ({ body }) => json({ code: handoff(body.next) }),
  "POST /api/mail/add": async ({ body }) => {
    await addMailbox(body);
    return json({ ok: true });
  },
  "POST /api/mail/remove": async ({ body }) => {
    await removeMailbox(String(body.email));
    return json({ ok: true });
  },
  "POST /api/mail/check": async () => {
    checkMailboxes();
    return json({ progress });
  },
  "POST /api/mail/load": async () => {
    await loadMail();
    return json(mailState());
  },
  "POST /api/mail/brief": async () => {
    await brief();
    return json(mailState());
  },
  "POST /api/mail/mark": async ({ body }) => {
    markMail(body);
    return json({ ok: true });
  },
  "POST /api/mail/keep": async ({ body }) => {
    await keepMail(body.on === true);
    return json(mailState());
  },
  "POST /api/mail/search": async ({ body }) => json({ ids: await searchMail(String(body.q ?? "").slice(0, 200)) }),
  "POST /api/mail/undo": async ({ body }) => json({ ok: true, ...undoMail(String(body.id)) }),
  "POST /api/mail/adopt": async ({ body }) => json(adoptMail(body)),
  "POST /api/mail/talk": async ({ body }) => {
    const t = await conversation(String(body.id)),
      z = mailState().items.find(x => x.id === body.id);
    return json({
      url: z ? webMail(z.box, z.thread) : null,
      msgs: t.map(x => ({
        url: x.gm ? webMail(x.box, x.thread, x.gm) : null,
        at: x.at,
        from: x.from,
        mine: x.mine,
        subject: x.subject,
        text: x.text,
      })),
    });
  },
  "POST /api/mail/reply": async ({ body }) => json(await reply(body)),
  "POST /api/mail/compose": async ({ body }) => {
    const d = await composeDraft(body);
    if (d.url && body.open !== false) openExternal(d.url);
    return json(d);
  },
  "POST /api/followups/write": async ({ body }) => json(await writeFollowUps(body)),
  "POST /api/mail/draft": async ({ body }) => {
    const d = await saveDraft(body);
    if (d.url) openExternal(d.url);
    return json(d);
  },
  "POST /api/mail/confirmations": async ({ body }) => json(await checkConfirmations(!!body.force)),
  "POST /api/mail/code": async () => json(await loginCode()),
  "POST /api/apps/update": async ({ body }) => json({ key: updateApp(String(body.key), body.patch ?? {}) }),
  "POST /api/apps/delete": async ({ body }) => {
    deleteApp(String(body.key));
    return json({ ok: true });
  },
  "POST /api/apps/bulk": async ({ body }) => {
    const keys: string[] = Array.isArray(body.keys) ? body.keys.map(String).slice(0, 500) : [];
    for (const k of keys) updateApp(k, body.patch ?? {});
    return json({ ok: true, count: keys.length });
  },
  "POST /api/scrape/run": async ({ body }) => json(await runScrape(!!body.rejudge)),
  "POST /api/sites": async () => {
    retrySites();
    return json(await auditSites());
  },
  "POST /api/triage": async ({ body }) =>
    json(
      await runTriage(
        body.scope === "pending" || body.scope === "all" ? body.scope : Array.isArray(body.keys) ? "keys" : "fresh",
        Array.isArray(body.keys) ? body.keys.map(String).slice(0, 80) : [],
      ),
    ),
  "POST /api/scrape/config": async ({ body }) => {
    saveScrapeCfg(body);
    return json({ ok: true });
  },
  "POST /api/companies/add": async ({ body }) => json(await addCompany(body)),
  "POST /api/companies/remove": async ({ body }) => {
    removeCompany(body);
    return json({ ok: true });
  },
  "POST /api/contacts/import": async ({ body }) => json(importContacts(body)),
  "POST /api/linkedin/paste": async ({ body }) => json(await pasteChat(body)),
  "POST /api/linkedin/mark": async ({ body }) => json(markChat(body)),
  "POST /api/linkedin/import": async ({ body }) => json(importMessages(body)),
  "POST /api/news/seen": async () => {
    newsSeen();
    return json({ ok: true });
  },
  "POST /api/linkedin/new": async ({ body }) => json(await newChat(body)),
  "POST /api/linkedin/meeting": async ({ body }) => {
    const r = chatMeeting(body);
    syncReminders();
    return json(r);
  },
  "POST /api/linkedin/think": async ({ body }) => json(await think(body)),
  "POST /api/linkedin/discard": async ({ body }) => {
    discardChat(body);
    return json({ ok: true });
  },
  "POST /api/linkedin/restore": async ({ body }) => {
    restoreChat(body);
    return json({ ok: true });
  },
  "POST /api/contacts/clear": async () => {
    writeJson(CONTACTS, []);
    return json({ ok: true });
  },
  "POST /api/jobs/update": async ({ body }) => {
    updateJob(body);
    return json({ ok: true });
  },
  "POST /api/jobs/rescue": async ({ body }) => json({ was: rescue(String(body.key ?? "")) }),
  "POST /api/jobs/unrescue": async ({ body }) => {
    unrescue(String(body.key ?? ""));
    return json({ ok: true });
  },
  "POST /api/criteria/think": async ({ body }) => json(await thinkCriteria(String(body.key ?? ""), String(body.note ?? ""))),
  "GET /api/outcomes/learn": async () => json(enoughToLearn(outcomes())),
  "POST /api/outcomes/learn": async ({ body }) => json(await thinkOutcomes(String(body.note ?? ""))),
  "POST /api/criteria/apply": async ({ body }) => json(applyCriteria(body.changes, String(body.from ?? "").slice(0, 200))),
  "POST /api/criteria/remove": async ({ body }) => {
    removeCriterion(Number(body.i), body.text);
    return json({ ok: true });
  },
  "POST /api/questions/answer": async ({ body }) =>
    json(await answerQuestion(String(body.id ?? ""), String(body.answer ?? ""), String(body.note ?? ""))),
  "POST /api/chat/rules": async ({ body }) => json(chatRules(body)),
  "POST /api/chat/facts": async ({ body }) => json(chatFacts(body)),
  "POST /api/jobs/locate": async ({ body }) => json(await locateMissing(Math.max(1, Math.min(200, Number(body.max) || 80)))),
  "POST /api/jobs/save": async ({ body }) => json({ key: saveJob(body) }),
  "POST /api/notes": async ({ body }) => json({ id: upsertNote(body) }),
  "POST /api/events": async ({ body }) => {
    const id = upsertEvent(body);
    syncReminders();
    return json({ id });
  },
  "POST /api/settings": async ({ body }) => {
    const was = inLang("es", "en");
    saveSettings(body);
    syncReminders();
    if (inLang("es", "en") !== was) {
      forgetWords();
      newLanguage(was);
    }
    return json({ ok: true });
  },
  "POST /api/practice/review": async ({ body }) => json(await review(body)),
  "POST /api/practice/profile": async ({ body }) => json(await profileAdvice(body)),
  "POST /api/practice/topic": async ({ body }) => {
    topic(body);
    return json({ ok: true });
  },
  "POST /api/practice/mock": async ({ body }) => json(await startMock(body)),
  "POST /api/practice/answer": async ({ body }) => {
    await answerMock(body);
    return json({ ok: true });
  },
  "POST /api/chat": async ({ req, body }) => await streamChat(body, req.signal),
  "POST /api/prep/start": async ({ body }) => json(await startPrep(body)),
  "POST /api/prep/tick": async ({ body }) => json(tickPrep(body)),
  "POST /api/prep/chat": async ({ req, body }) => prepChat(body, req.signal),
  "POST /api/prep/chat/clear": async ({ body }) => {
    clearPrepChat(String(body.appKey));
    return json({ ok: true });
  },
};
/** Routes that end in an id: DELETE /api/notes/<id> and the like. */
const BY_ID: [string, string, (id: string) => Response][] = [
  [
    "DELETE",
    "/api/notes/",
    id => {
      deleteNote(id);
      return json({ ok: true });
    },
  ],
  [
    "DELETE",
    "/api/events/",
    id => {
      deleteEvent(id);
      syncReminders();
      return json({ ok: true });
    },
  ],
  [
    "DELETE",
    "/api/practice/mock/",
    id => {
      deleteMock(id);
      return json({ ok: true });
    },
  ],
  [
    "DELETE",
    "/api/prep/",
    id => {
      deletePrep(id);
      return json({ ok: true });
    },
  ],
];

const DEBUG = !!process.env.RADAR_DEBUG;
export function startServer(port: number) {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port,
    idleTimeout: 255,
    async fetch(req, srv) {
      const t0 = performance.now(),
        res = await route(req, srv),
        ms = performance.now() - t0;
      // How long the engine took, for the browser's DevTools (Network → Timing); slow answers are logged with RADAR_DEBUG=1.
      try {
        res.headers.set("server-timing", `radar;dur=${ms.toFixed(1)}`);
      } catch {}
      if (DEBUG && ms > 300 && !res.headers.get("content-type")?.includes("event-stream"))
        console.log(`slow: ${req.method} ${new URL(req.url).pathname} ${Math.round(ms)} ms`);
      return res;
    },
  });
  // the daily copy of the data, if the person turned it on (never keeps Radar from closing)
  setTimeout(() => backupIfDue(), 60_000).unref();
  setInterval(() => backupIfDue(), 3_600_000).unref();
  async function route(req: Request, srv: { port?: number }): Promise<Response> {
    try {
      checkHost(req);
      const url = new URL(req.url);
      const p = url.pathname;
      const m = req.method;
      // the window's first address carries the secret, and a page handed to the normal browser a code (handoff):
      // keep the secret in a cookie and show the page without it
      if (m === "GET" && p === "/" && (url.searchParams.has("t") || url.searchParams.has("c"))) {
        const key = url.searchParams.has("t"),
          to = key ? (sameSecret(url.searchParams.get("t"), SESSION) ? "/" : null) : handedOff(url.searchParams.get("c"));
        if (!to)
          throw new HttpError(
            403,
            key
              ? "This window belongs to an older Radar: open Radar again."
              : "This link is old or was already used: open it again from Radar.",
          );
        return new Response(null, {
          status: 303,
          headers: {
            location: to,
            "cache-control": "no-store",
            "set-cookie": `${cookieName(srv.port)}=${SESSION}; Path=/; HttpOnly; SameSite=Strict`,
          },
        });
      }
      if (
        p.startsWith("/api/") &&
        p !== "/api/ping" &&
        !authorized(req, srv.port) &&
        !(p === "/api/mail/code" && formKeyOk(req.headers.get("x-radar-form")))
      )
        throw new HttpError(401, "Open Radar from its icon.");
      const key = `${m} ${p}`,
        go = ROUTES[key];
      if (go) {
        if (m !== "GET") checkWrite(req);
        const body = !RAW.has(key) && (m === "POST" || m === "PUT") ? await req.json().catch(() => ({})) : {};
        return await go({ req, url, body });
      }
      const byId = BY_ID.find(([method, prefix]) => m === method && p.startsWith(prefix));
      if (byId) {
        checkWrite(req);
        return byId[2](decodeURIComponent(p.slice(byId[1].length)));
      }
      return json({ error: "Not found" }, 404);
    } catch (e: any) {
      if (!(e instanceof HttpError)) logError(`${req.method} ${new URL(req.url).pathname}`, e); // a bug, not a "no": kept for whoever looks into it
      const said = e?.message ? String(e.message) : "Server error";
      return json({ error: inLang(spanish(said), said) }, e instanceof HttpError ? e.status : 500);
    }
  }
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(SESSION_FILE, SESSION, { mode: 0o600 }); // only for this person: their own folder
  serverPort = server.port ?? port;
  return server;
}
