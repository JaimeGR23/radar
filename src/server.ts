/**
 * Radar's engine: serves the window (src/web, put together in web/page.ts) on 127.0.0.1 and a small JSON API over plain files in the
 * data folder (see root.ts): job_search_tracker.csv, job_scraper/seen_jobs.json and radar/*.json.
 * Binds to loopback only; every write needs the X-Radar header (a cross-site page cannot send it without a
 * CORS preflight, which this server never answers). AI features run Claude Code headless if it is installed.
 * The work itself is in the modules it imports: store (the files), apps, jobs, triage, claude, assistant, application-docs...
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import PDFJS from "pdfjs-dist/legacy/build/pdf.min.mjs" with { type: "file" };
import PDFJS_WORKER from "pdfjs-dist/legacy/build/pdf.worker.min.mjs" with { type: "file" };
import ICON from "../assets/radar.ico" with { type: "file" };
import { INDEX_HTML } from "./web/page";
import { chatMeeting, discardChat, newChat, importMessages, markChat, pasteChat, restoreChat, think } from "./chats";
import { copyOldFiles, findOldData, officeText, oldData } from "./profile";
import { type Doc, docHtml, letterText, setText } from "./docs";
import { addMailbox, adoptMail, brief, checkMailboxes, composeDraft, conversation, keepMail, loadMail, mailState, markMail, progress, removeMailbox, reply, saveDraft, searchMail, undoMail, webMail } from "./mail";
import { answerMock, deleteMock, profileAdvice, readPractice, review, startMock, topic } from "./practice";
import { readReminders, syncReminders } from "./reminders";
import { backupIfDue, backupState, makeBackup, setBackup } from "./backup";
import { ROOT } from "./root";
import { VERSION, checkUpdate, update } from "./update";
import { newsSince } from "./changes";
import { CONTACTS, DATA_DIR, EVENTS, FIRST_RUN, HttpError, PROFILE_MD, type Row, SETTINGS, TRACKER, inLang, normStatus, profileName, readEvents, readJson, readTable, readTracker, rowKeys, writeJson, writeTracker } from "./store";
import { DOCS, PHOTO, REJECTED, SALARIES, contactLine, docFile, docKey, docKeys, docPdf, documentPath, estimateSalary, keepPosting, makeDoc, photoUri, rejectedFiles, savePdf, tidyDocuments, writeDoc } from "./application-docs";
import { VIEW, currentProfile, features, saveProfile, saveSettings, tidyProfile, topics, viewOf } from "./settings";
import { asking, checkClaude, claudeUsage, connect, connectClaude, quiet } from "./claude";
import { SCRAPE_PORTALS, SEEN, addCompany, auditSites, importContacts, jobDetail, jobHistory, listJobs, locateMissing, myCompanies, readContacts, readScrapeCfg, readSeen, readSites, removeCompany, retrySites, runScrape, saveJob, saveScrapeCfg, scrape, scrapeTasks, scrapeWindowDays, searchJobs, slugify, updateJob, writeSeen, queryAudit, pauseSearches } from "./jobs";
import { addApp, deleteApp, deleteEvent, deleteNote, eventsIcs, markApplied, readNotes, updateApp, upsertEvent, upsertNote, folderName } from "./apps";
import { alerting, readAlerts, runAlerts, saveAlerts, tell } from "./job-alerts";
import { newLanguage, runTriage, triage } from "./triage";
import { applyCriteria, readCriteria, removeCriterion, rescue, thinkCriteria, unrescue } from "./criteria";
import { enoughToLearn, outcomes, thinkOutcomes } from "./outcomes";
import { costSummary, recentRuns } from "./costs";
import { checkConfirmations, loginCode } from "./gmail";
import { streamChat } from "./assistant";
import { logError } from "./safety";
import { writeFollowUps } from "./follow-ups";
import { clearPrepChat, deletePrep, prepChat, readPreps, startPrep, tickPrep } from "./interview-prep";

/* ---------------- data snapshot ---------------- */
/** The posting as it was when they applied, kept with the application's documents. */
const keptPosting = (company: string, role: string) => { const f = `documents/applications/${folderName(company || "", role || "")}/job_posting.md`; return existsSync(join(ROOT, f)) ? f : null; };
export const mtime = (f: string) => { try { return statSync(f).mtimeMs; } catch { return 0; } };
/** What the window shows changed: everything but the postings, which have their own mark (a search or a triage rewrites
 *  them every few seconds, and the window then only needs the postings again, not all the rest). */
const version = () => `${mtime(TRACKER)}:${mtime(EVENTS)}:${mtime(SETTINGS)}:${mtime(join(DATA_DIR, "notes.json"))}:${mtime(join(DATA_DIR, "practice.json"))}:${mtime(join(DATA_DIR, "prep.json"))}:${mtime(join(DATA_DIR, "mail.json"))}:${mtime(DOCS)}:${mtime(SALARIES)}:${mtime(VIEW)}:${mtime(PHOTO)}:${update.state}:${connect.state}`;
/** The postings list changed: the stored postings, or the applications (a posting with an application shows as tracked). */
const jobsVersion = () => `${mtime(SEEN)}:${mtime(TRACKER)}`;
/** A CV or similar document the person picked in the window. */
async function saveDocument(req: Request, name: string): Promise<{ path: string }> {
  const ext = /\.(pdf|docx|odt|txt|md|png|jpe?g)$/i.exec(name)?.[0].toLowerCase();
  if (!ext) throw new HttpError(400, "Use a PDF, a Word document (.docx), a photo or a text file.");
  const data = Buffer.from(await req.arrayBuffer());
  if (!data.length || data.length > 20e6) throw new HttpError(400, "That file is empty or too big (20 MB at most).");
  const stem = slugify(name.slice(0, -ext.length)).slice(0, 60) || "document", dir = join(ROOT, "documents", "cv"); mkdirSync(dir, { recursive: true });
  let file = stem + ext; for (let n = 2; existsSync(join(dir, file)); n++) file = `${stem}-${n}${ext}`;
  let text = ""; if (ext === ".docx" || ext === ".odt") try { text = officeText(data); } catch { throw new HttpError(400, "That document could not be read. Save it as PDF and try again."); }
  writeFileSync(join(dir, file), data);
  if (text) { file += ".txt"; writeFileSync(join(dir, file), text, "utf8"); } // Claude cannot open Word files
  return { path: `documents/cv/${file}` };
}
/** The system's own "choose a folder" window. */
async function pickFolder(): Promise<string> {
  const r = await quiet(process.platform === "win32"
    ? ["powershell.exe", "-NoProfile", "-STA", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $f=New-Object Windows.Forms.Form -Property @{TopMost=$true;ShowInTaskbar=$false;Opacity=0}; $f.Show(); $d=New-Object Windows.Forms.FolderBrowserDialog; if($d.ShowDialog($f) -eq 'OK'){$d.SelectedPath}"]
    : ["osascript", "-e", "POSIX path of (choose folder)"], 5 * 60000);
  return r.code === 0 ? r.out.trim() : "";
}
/** Brings over what they had in the original ai-job-search folder. Nothing already here is overwritten or lost. */
function importOld(dir: string) {
  if (!oldData(dir) || resolve(dir) === ROOT) throw new HttpError(400, "There is no ai-job-search data in that folder.");
  const files = copyOldFiles(dir, ROOT);
  const csv = join(dir, "job_search_tracker.csv"); let apps = 0;
  if (existsSync(csv)) {
    const [head = [], ...body] = readTable(readFileSync(csv)), mine = readTracker(), have = new Set(rowKeys(mine.rows));
    const rows = body.map(c => Object.fromEntries(head.map((x, i) => [x, c[i] ?? ""]))) as Row[], keys = rowKeys(rows), add = rows.filter((_, i) => !have.has(keys[i]));
    apps = add.length; if (apps) writeTracker([...new Set([...mine.header, ...head])], [...mine.rows, ...add]);
  }
  const old = readJson<any>(join(dir, "job_scraper", "seen_jobs.json"), {}).seen;
  if (old) { const doc = readSeen(); doc.seen = { ...old, ...doc.seen }; writeSeen(doc); }
  for (const f of ["events.json", "notes.json"]) { const a = join(dir, "radar", f), z = join(DATA_DIR, f); if (existsSync(a) && !existsSync(z)) writeJson(z, readJson(a, {})); }
  return { apps, files };
}
function snapshot() {
  const { rows } = readTracker(); const keys = rowKeys(rows);
  return {
    version: version(), jobsVersion: jobsVersion(),
    trackerFound: existsSync(TRACKER),
    trackerUpdatedAt: mtime(TRACKER) || null,
    profile: { name: profileName() },
    features: features(),
    apps: rows.map((r, i) => ({
      key: keys[i], date: r.date, company: r.company, sector: r.sector, role: r.role, roleType: r.role_type,
      channel: r.channel, status: normStatus(r.status || ""), contact: r.contact_person,
      fit: r.fit_rating === "" || r.fit_rating == null ? null : Number(r.fit_rating),
      notes: r.notes, cvFile: r.cv_file, coverFile: r.cover_letter_file, source: r.source, deadline: r.deadline,
      cvPdf: docPdf(r.cv_file, "cv"), coverPdf: docPdf(r.cover_letter_file, "cover"), posting: keptPosting(r.company, r.role), docKey: docKey({ company: r.company, title: r.role, url: r.source }),
    })),
    events: readEvents(), mail: mailState(),
    notes: readNotes(),
    settings: readJson<any>(SETTINGS, {}),
    search: currentProfile(),
    topics: topics(), sites: readSites(), myCompanies: myCompanies(), contacts: readContacts().length, portals: Object.fromEntries(SCRAPE_PORTALS.map(k => { const s = readScrapeCfg().sources[k]; return [k, !!s && s.enabled !== false]; })), folder: ROOT,
    photo: mtime(PHOTO) || null, untidy: !features().ownProfile && readJson<any>(VIEW, {}).of !== viewOf(readFileSync(PROFILE_MD, "utf8")),
    cvEmail: /[^\s·|<>()]+@[^\s·|<>()]+\.\w+/.exec(contactLine())?.[0]?.toLowerCase() ?? null, docs: docKeys(), salaries: readJson<any>(SALARIES, {}), alerts: readAlerts(), reminders: readReminders(), practice: readPractice(), preps: readPreps().preps, app: { version: VERSION, update, restarts: process.platform === "win32" }, news: news(), oldFiles: existsSync(REJECTED) ? rejectedFiles(true).flatMap(x => x.files).length : 0,
  };
}
/* ---------------- what is new: shown once after an update ---------------- */
// Before this existed nobody had a "seen" version: those who already used Radar see what came after 1.14.1.
function news() { if (FIRST_RUN && !readJson<any>(SETTINGS, {}).seenVersion) newsSeen(); const seen = readJson<any>(SETTINGS, {}).seenVersion || "1.14.1"; return newsSince(seen, VERSION).map(c => ({ version: c.version, lines: inLang("es", "en") === "en" ? c.en : c.es })); }
export function newsSeen() { writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), seenVersion: VERSION }); }
/** What people may read when something does not work. */
const SPANISH: Record<string, string> = {
  "Your applications file is open in another program, such as Excel. Close it and try again.": "El archivo de candidaturas está abierto en otro programa, como Excel. Ciérralo y prueba otra vez.",
  "Write at least one job": "Escribe al menos un puesto",
  "Use a PDF, a Word document (.docx), a photo or a text file.": "Usa un PDF, un documento de Word (.docx), una foto o un archivo de texto.",
  "That file is empty or too big (20 MB at most).": "Ese archivo está vacío o es demasiado grande (20 MB como máximo).",
  "That document could not be read. Save it as PDF and try again.": "No se ha podido leer ese documento. Guárdalo como PDF y prueba otra vez.",
  "There is no ai-job-search data in that folder.": "En esa carpeta no hay datos de ai-job-search.",
  "Application not found (the tracker may have changed; reload).": "No encuentro esa candidatura. Puede que haya cambiado: vuelve a abrir Radar.",
  "company and role are required": "Faltan la empresa y el puesto",
  "title and company are required": "Faltan el puesto y la empresa",
  "Write something first": "Escribe algo primero",
  "Write what to search for": "Escribe qué quieres buscar",
  "Posting not found": "No encuentro esa oferta",
  "Posting without a title": "La oferta no tiene título",
  "Not found": "No lo encuentro",
  "Nothing to search yet: set what you are looking for in “What I search for”.": "Aún no hay nada que buscar: di qué trabajo quieres en «Qué busco».",
  "Claude is not connected": "Claude no está conectado",
  "Claude's answer was not complete. Try again.": "La respuesta de Claude ha llegado incompleta. Prueba otra vez.",
  "No form is being filled right now": "Ahora mismo no se está rellenando ningún formulario",
  "Empty message": "El mensaje está vacío",
  "That picture could not be used.": "No se ha podido usar esa imagen.",
};
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
function checkHost(req: Request) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) throw new HttpError(403, "Forbidden host");
}
function checkWrite(req: Request) {
  if (req.headers.get("x-radar") !== "1") throw new HttpError(403, "Missing X-Radar header");
}
/* The API answers only its own window and other Radars of this person: a secret per run, given to the window in its
   first address (then kept in a cookie of this port) and to other Radars in a file of the data folder. */
const SESSION = randomBytes(24).toString("hex"), SESSION_FILE = join(DATA_DIR, "session.token");
export const sessionToken = () => SESSION;
/** The secret of the Radar already running on this data folder ("" if none). */
export const runningToken = () => { try { return readFileSync(SESSION_FILE, "utf8").trim(); } catch { return ""; } };
const sameSecret = (a: string | null | undefined, b: string) => !!a && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const cookieName = (port: number) => `radar${port}`;
export function authorized(req: Request, port: number, token = SESSION): boolean {
  if (sameSecret(req.headers.get("x-radar-token"), token)) return true;
  const cookie = (req.headers.get("cookie") ?? "").split(/;\s*/).find(c => c.startsWith(cookieName(port) + "="));
  return sameSecret(cookie?.slice(cookieName(port).length + 1), token);
}

export let serverPort = 0, pages = 0, showWindow = () => {};
export const onWindow = (fn: () => void) => { showWindow = fn; };
let quit = async () => {}, again = () => {};
/** How this program ends itself, and how it starts the version that was downloaded. */
export const onQuit = (end: () => Promise<void>, restart: () => void) => { quit = end; again = restart; };
const notBusy = () => { if (busy()) throw new HttpError(409, inLang("Radar está terminando algo. Prueba en un momento.", "Radar is finishing something. Try again in a moment.")); };
/** Windows currently open, and work that should finish even if the window is closed. */
export const openPages = () => pages > 0;
export const busy = () => !!scrape.running || !!triage.running || connect.state === "installing" || alerting || asking > 0 || progress.running || update.state === "downloading";
/** Each open window holds this stream; when the last one ends, the program can quit. */
function alive(signal: AbortSignal): Response {
  let beat: ReturnType<typeof setInterval>, open = true; pages++;
  const end = () => { if (open) { open = false; pages--; clearInterval(beat); } };
  signal.addEventListener("abort", end);
  return new Response(new ReadableStream({ start(c) { c.enqueue(": hi\n\n"); beat = setInterval(() => { try { c.enqueue(": on\n\n"); } catch { end(); } }, 20000); }, cancel: end }), { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
}
/** Links go to the person's normal browser, where they are signed in. */
function openExternal(raw: string) {
  let u: URL; try { u = new URL(raw); } catch { throw new HttpError(400, "Bad link"); }
  if (u.protocol !== "https:") throw new HttpError(400, "Bad link");
  Bun.spawn(process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", u.href] : [process.platform === "darwin" ? "open" : "xdg-open", u.href], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
}

const DEBUG = !!process.env.RADAR_DEBUG;
export function startServer(port: number) {
  const server = Bun.serve({
    hostname: "127.0.0.1", port, idleTimeout: 255,
    async fetch(req, srv) {
      const t0 = performance.now(), res = await route(req, srv), ms = performance.now() - t0;
      // How long the engine took, for the browser's DevTools (Network → Timing); slow answers are logged with RADAR_DEBUG=1.
      try { res.headers.set("server-timing", `radar;dur=${ms.toFixed(1)}`); } catch {}
      if (DEBUG && ms > 300 && !res.headers.get("content-type")?.includes("event-stream")) console.log(`slow: ${req.method} ${new URL(req.url).pathname} ${Math.round(ms)} ms`);
      return res;
    },
  });
  // the daily copy of the data, if the person turned it on (never keeps Radar from closing)
  setTimeout(() => backupIfDue(), 60_000).unref(); setInterval(() => backupIfDue(), 3_600_000).unref();
  async function route(req: Request, srv: { port?: number }): Promise<Response> {
      try {
        checkHost(req);
        const url = new URL(req.url); const p = url.pathname; const m = req.method;
        // the window's first address carries the secret: keep it in a cookie and show the page without it
        if (m === "GET" && p === "/" && url.searchParams.has("t")) {
          if (!sameSecret(url.searchParams.get("t"), SESSION)) throw new HttpError(403, "This window belongs to an older Radar: open Radar again.");
          const next = url.searchParams.get("next") ?? "", to = /^\/api\/[^\\\s]*$/.test(next) ? next : "/"; // the Mac app opens a CV or a calendar in the normal browser this way
          return new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store", "set-cookie": `${cookieName(srv.port)}=${SESSION}; Path=/; HttpOnly; SameSite=Strict` } });
        }
        if (p.startsWith("/api/") && p !== "/api/ping" && !authorized(req, srv.port)) throw new HttpError(401, "Open Radar from its icon.");
        if (m === "GET" && (p === "/" || p === "/index.html")) return new Response(INDEX_HTML as unknown as string, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; frame-ancestors 'none'" } });
        if (m === "GET" && p === "/icon.ico") return new Response(Bun.file(ICON as unknown as string), { headers: { "content-type": "image/x-icon" } });
        if (m === "GET" && p === "/api/ping") return json({ app: "radar", dir: ROOT, version: VERSION });
        if (m === "GET" && p === "/api/alive") return alive(req.signal);
        if (m === "GET" && p === "/api/data") return json(snapshot());
        if (m === "GET" && p === "/api/version") return json({ version: version(), jobs: jobsVersion() });
        if (m === "GET" && p === "/api/file") {
          // Application documents only (CV / cover-letter PDFs, archived postings): never anything else in the repo.
          const full = documentPath(String(url.searchParams.get("path") ?? "")); if (!full) return json({ error: "Not found" }, 404);
          const type = /\.pdf$/i.test(full) ? "application/pdf" : "text/plain; charset=utf-8";
          return new Response(Bun.file(full), { headers: { "content-type": type, "content-disposition": `inline; filename="${full.split(/[\\/]/).pop()}"`, "cache-control": "no-store" } });
        }
        if (m === "GET" && (p === "/pdf.mjs" || p === "/pdf.worker.mjs")) return new Response(Bun.file((p === "/pdf.mjs" ? PDFJS : PDFJS_WORKER) as unknown as string), { headers: { "content-type": "text/javascript; charset=utf-8" } });
        if (m === "GET" && p === "/api/photo") return existsSync(PHOTO) ? new Response(Bun.file(PHOTO), { headers: { "content-type": "image/jpeg", "cache-control": "no-store" } }) : json({ error: "Not found" }, 404);
        if (m === "GET" && p === "/api/doc/html") {
          const d = readJson<Doc | null>(docFile(Object.fromEntries(url.searchParams)), null), kind = url.searchParams.get("kind") === "letter" ? "letter" : "cv"; if (!d?.[kind]) return json({ error: "Not found" }, 404);
          return new Response(docHtml(d, kind, photoUri()), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'" } });
        }
        if (m === "GET" && p === "/api/events.ics") return new Response(eventsIcs(), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="radar.ics"', "cache-control": "no-store" } });
        if (m === "GET" && p === "/api/jobs") return json(listJobs(Math.max(1, Math.min(90, Number(url.searchParams.get("days")) || 21))));
        if (m === "GET" && p === "/api/jobs/history") return json(jobHistory(String(url.searchParams.get("q") ?? "").slice(0, 200), String(url.searchParams.get("status") ?? ""), Math.max(1, Math.min(500, Number(url.searchParams.get("limit")) || 200))));
        if (m === "GET" && p === "/api/scrape") { const c = readScrapeCfg(); return json({ status: scrape, triage, config: c, windowDays: scrapeWindowDays(c), tasks: scrapeTasks(c, 1).length, criteria: readCriteria(), pending: Object.values<any>(readSeen().seen).filter(v => v.status === "new" && !v.rank_date).length }); }
        if (m === "GET" && p === "/api/costs") return json({ ...costSummary(Math.max(1, Math.min(120, Number(url.searchParams.get("days")) || 30))), runs: recentRuns(8) });
        if (m === "GET" && p === "/api/scrape/audit") return json(queryAudit());
        if (m === "GET" && p === "/api/jobs/detail") return json(await jobDetail(String(url.searchParams.get("portal") ?? ""), String(url.searchParams.get("id") ?? "").slice(0, 400)));
        if (m === "GET" && p === "/api/claude/usage") return json({ usage: await claudeUsage() });
        if (m === "GET" && p === "/api/mail/progress") return json({ progress, keep: mailState().keep });
        if (m !== "GET") checkWrite(req);
        if (m === "POST" && p === "/api/photo") { const d = Buffer.from(await req.arrayBuffer()); if (d.length > 2e6 || d.readUInt16BE(0) !== 0xffd8) throw new HttpError(400, "That picture could not be used."); mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(PHOTO, d); return json({ ok: true }); }
        if (m === "POST" && p === "/api/upload") return json(await saveDocument(req, String(url.searchParams.get("name") ?? "")));
        if (m === "POST" && p === "/api/jobs/search") return json(await searchJobs(await req.json().catch(() => ({}))));
        const body = m === "POST" || m === "PUT" ? await req.json().catch(() => ({})) : {};
        if (m === "POST" && p === "/api/scrape/pause") return json(pauseSearches(body.labels, body.on !== false));
        if (m === "POST" && p === "/api/open") { openExternal(String(body.url)); return json({ ok: true }); }
        if (m === "POST" && p === "/api/profile") { saveProfile(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/doc") { const d = readJson<Doc | null>(docFile(body), null); return json({ doc: d, letter: d ? letterText(d) : "", contact: contactLine() }); }
        if (m === "POST" && p === "/api/doc/make") { const d = await makeDoc(body); return json({ doc: d, letter: letterText(d) }); }
        if (m === "POST" && p === "/api/doc/text") { const f = docFile(body), d = readJson<Doc | null>(f, null); if (!d) throw new HttpError(404, "Not found"); if (typeof body.photo === "boolean") d.photo = body.photo; else if (body.path === "contact" || body.path === "name") d[body.path as "name"] = String(body.value).trim().slice(0, 300); else setText(d, String(body.path), String(body.value ?? "")); writeDoc(f, d); return json({ doc: d, letter: letterText(d) }); }
        if (m === "POST" && p === "/api/doc/pdf") return json(await savePdf(body));
        if (m === "POST" && p === "/api/salary") return json(await estimateSalary(body));
        if (m === "POST" && p === "/api/profile/tidy") { await tidyProfile(String(body.lang)); return json({ ok: true }); }
        if (m === "POST" && p === "/api/alerts") { await saveAlerts(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/alerts/test") { const en = readJson<any>(SETTINGS, {}).language === "en"; await tell(en ? "Radar test" : "Prueba de Radar", [{ title: en ? "This is how alerts will look" : "Así te llegarán los avisos", company: "Radar" }], readAlerts()); return json({ ok: true }); }
        if (m === "POST" && p === "/api/alerts/run") { runAlerts(!!body.force).catch(() => {}); return json({ ok: true }); }
        if (m === "POST" && p === "/api/tidy") return json({ deleted: tidyDocuments(true) });
        if (m === "POST" && p === "/api/update") { await checkUpdate(); return json({ update }); }
        if (m === "POST" && p === "/api/import/find") return json({ found: await findOldData(ROOT) });
        if (m === "POST" && p === "/api/import/pick") { const dir = await pickFolder(); return json({ dir, found: dir ? oldData(dir) : null }); }
        if (m === "POST" && p === "/api/import") return json(importOld(String(body.dir ?? "")));
        if (m === "GET" && p === "/api/backup") return json(backupState());
        if (m === "POST" && p === "/api/backup") { const b = setBackup(body); return json(b.on && !b.last ? makeBackup() : b); }
        if (m === "POST" && p === "/api/backup/now") return json(makeBackup());
        if (m === "POST" && p === "/api/backup/open") { const d = backupState().dir; if (!d || !existsSync(d)) throw new HttpError(404, "There is no copy yet."); Bun.spawn([process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open", d], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }); return json({ ok: true }); }
        if (m === "POST" && p === "/api/folder") { mkdirSync(ROOT, { recursive: true }); Bun.spawn([process.platform === "win32" ? "explorer.exe" : process.platform === "darwin" ? "open" : "xdg-open", ROOT], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }); return json({ ok: true }); }
        if (m === "POST" && p === "/api/claude/connect") { connectClaude(body); return json({ connect }); }
        if (m === "POST" && p === "/api/claude/check") { await checkClaude(); return json({ connect }); }
        if (m === "POST" && p === "/api/apps") { const key = addApp(body); keepPosting({ company: body.company, title: body.role, url: body.source }).catch(() => {}); return json({ key }); }
        if (m === "POST" && p === "/api/apps/applied") { const r = readTracker().rows.find((_, i, all) => rowKeys(all)[i] === String(body.key)); if (r) keepPosting({ company: r.company, title: r.role, url: r.source }).catch(() => {}); return json(markApplied(String(body.key))); }
        if (m === "POST" && p === "/api/quit") { notBusy(); setTimeout(quit, 100); return json({ ok: true }); }
        if (m === "POST" && p === "/api/restart") { notBusy(); again(); return json({ ok: true }); } // the new version asks this one to quit
        if (m === "POST" && p === "/api/window") { showWindow(); return json({ ok: true }); }
        if (m === "POST" && p === "/api/mail/add") { await addMailbox(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/mail/remove") { await removeMailbox(String(body.email)); return json({ ok: true }); }
        if (m === "POST" && p === "/api/mail/check") { checkMailboxes(); return json({ progress }); }
        if (m === "POST" && p === "/api/mail/load") { await loadMail(); return json(mailState()); }
        if (m === "POST" && p === "/api/mail/brief") { await brief(); return json(mailState()); }
        if (m === "POST" && p === "/api/mail/mark") { markMail(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/mail/keep") { await keepMail(body.on === true); return json(mailState()); }
        if (m === "POST" && p === "/api/mail/search") return json({ ids: await searchMail(String(body.q ?? "").slice(0, 200)) });
        if (m === "POST" && p === "/api/mail/undo") return json({ ok: true, ...undoMail(String(body.id)) });
        if (m === "POST" && p === "/api/mail/adopt") return json(adoptMail(body));
        if (m === "POST" && p === "/api/mail/talk") { const t = await conversation(String(body.id)), z = mailState().items.find(x => x.id === body.id); return json({ url: z ? webMail(z.box, z.thread) : null, msgs: t.map(x => ({ url: x.gm ? webMail(x.box, x.thread, x.gm) : null, at: x.at, from: x.from, mine: x.mine, subject: x.subject, text: x.text })) }); }
        if (m === "POST" && p === "/api/mail/reply") return json(await reply(body));
        if (m === "POST" && p === "/api/mail/compose") { const d = await composeDraft(body); if (d.url && body.open !== false) openExternal(d.url); return json(d); }
        if (m === "POST" && p === "/api/followups/write") return json(await writeFollowUps(body));
        if (m === "POST" && p === "/api/mail/draft") { const d = await saveDraft(body); if (d.url) openExternal(d.url); return json(d); }
        if (m === "POST" && p === "/api/gmail/confirmations") return json(await checkConfirmations(!!body.force));
        if (m === "POST" && p === "/api/gmail/code") return json(await loginCode());
        if (m === "POST" && p === "/api/apps/update") return json({ key: updateApp(String(body.key), body.patch ?? {}) });
        if (m === "POST" && p === "/api/apps/delete") { deleteApp(String(body.key)); return json({ ok: true }); }
        if (m === "POST" && p === "/api/apps/bulk") { const keys: string[] = Array.isArray(body.keys) ? body.keys.map(String).slice(0, 500) : []; for (const k of keys) updateApp(k, body.patch ?? {}); return json({ ok: true, count: keys.length }); }
        if (m === "POST" && p === "/api/scrape/run") return json(await runScrape(!!body.rejudge));
        if (m === "POST" && p === "/api/sites") { retrySites(); return json(await auditSites()); }
        if (m === "POST" && p === "/api/triage") return json(await runTriage(body.scope === "pending" || body.scope === "all" ? body.scope : Array.isArray(body.keys) ? "keys" : "fresh", Array.isArray(body.keys) ? body.keys.map(String).slice(0, 80) : []));
        if (m === "POST" && p === "/api/scrape/config") { saveScrapeCfg(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/companies/add") return json(await addCompany(body));
        if (m === "POST" && p === "/api/companies/remove") { removeCompany(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/contacts/import") return json(importContacts(body));
        if (m === "POST" && p === "/api/linkedin/paste") return json(await pasteChat(body));
        if (m === "POST" && p === "/api/linkedin/mark") return json(markChat(body));
        if (m === "POST" && p === "/api/linkedin/import") return json(importMessages(body));
        if (m === "POST" && p === "/api/news/seen") { newsSeen(); return json({ ok: true }); }
        if (m === "POST" && p === "/api/linkedin/new") return json(await newChat(body));
        if (m === "POST" && p === "/api/linkedin/meeting") { const r = chatMeeting(body); syncReminders(); return json(r); }
        if (m === "POST" && p === "/api/linkedin/think") return json(await think(body));
        if (m === "POST" && p === "/api/linkedin/discard") { discardChat(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/linkedin/restore") { restoreChat(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/contacts/clear") { writeJson(CONTACTS, []); return json({ ok: true }); }
        if (m === "POST" && p === "/api/jobs/update") { updateJob(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/jobs/rescue") return json({ was: rescue(String(body.key ?? "")) });
        if (m === "POST" && p === "/api/jobs/unrescue") { unrescue(String(body.key ?? "")); return json({ ok: true }); }
        if (m === "POST" && p === "/api/criteria/think") return json(await thinkCriteria(String(body.key ?? ""), String(body.note ?? "")));
        if (m === "GET" && p === "/api/outcomes/learn") return json(enoughToLearn(outcomes()));
        if (m === "POST" && p === "/api/outcomes/learn") return json(await thinkOutcomes(String(body.note ?? "")));
        if (m === "POST" && p === "/api/criteria/apply") return json(applyCriteria(body.changes, String(body.from ?? "").slice(0, 200)));
        if (m === "POST" && p === "/api/criteria/remove") { removeCriterion(Number(body.i)); return json({ ok: true }); }
        if (m === "POST" && p === "/api/jobs/locate") return json(await locateMissing(Math.max(1, Math.min(200, Number(body.max) || 80))));
        if (m === "POST" && p === "/api/jobs/save") return json({ key: saveJob(body) });
        if (m === "POST" && p === "/api/notes") return json({ id: upsertNote(body) });
        if (m === "DELETE" && p.startsWith("/api/notes/")) { deleteNote(decodeURIComponent(p.slice(11))); return json({ ok: true }); }
        if (m === "POST" && p === "/api/events") { const id = upsertEvent(body); syncReminders(); return json({ id }); }
        if (m === "DELETE" && p.startsWith("/api/events/")) { deleteEvent(decodeURIComponent(p.slice(12))); syncReminders(); return json({ ok: true }); }
        if (m === "POST" && p === "/api/settings") { const was = inLang("es", "en"); saveSettings(body); syncReminders(); if (inLang("es", "en") !== was) newLanguage(was); return json({ ok: true }); }
        if (m === "POST" && p === "/api/practice/review") return json(await review(body));
        if (m === "POST" && p === "/api/practice/profile") return json(await profileAdvice(body));
        if (m === "POST" && p === "/api/practice/topic") { topic(body); return json({ ok: true }); }
        if (m === "POST" && p === "/api/practice/mock") return json(await startMock(body));
        if (m === "POST" && p === "/api/practice/answer") { await answerMock(body); return json({ ok: true }); }
        if (m === "DELETE" && p.startsWith("/api/practice/mock/")) { deleteMock(decodeURIComponent(p.slice(19))); return json({ ok: true }); }
        if (m === "POST" && p === "/api/chat") return await streamChat(body, req.signal);
        if (m === "POST" && p === "/api/prep/start") return json(await startPrep(body));
        if (m === "POST" && p === "/api/prep/tick") return json(tickPrep(body));
        if (m === "POST" && p === "/api/prep/chat") return prepChat(body, req.signal);
        if (m === "POST" && p === "/api/prep/chat/clear") { clearPrepChat(String(body.appKey)); return json({ ok: true }); }
        if (m === "DELETE" && p.startsWith("/api/prep/")) { deletePrep(decodeURIComponent(p.slice(10))); return json({ ok: true }); }
        return json({ error: "Not found" }, 404);
      } catch (e: any) {
        if (!(e instanceof HttpError)) logError(`${req.method} ${new URL(req.url).pathname}`, e); // a bug, not a "no": kept for whoever looks into it
        return json({ error: inLang(SPANISH[e?.message] ?? e?.message, e?.message) ?? "Server error" }, e instanceof HttpError ? e.status : 500);
      }
  }
  mkdirSync(DATA_DIR, { recursive: true }); writeFileSync(SESSION_FILE, SESSION, { mode: 0o600 }); // only for this person: their own folder
  serverPort = server.port ?? port; return server;
}
