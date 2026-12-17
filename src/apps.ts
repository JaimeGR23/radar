/** Applications, dated events and the notes journal: every write to the tracker, events.json and notes.json, and the calendar export. */
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { relinkMail } from "./mail";
import { relinkPreps } from "./interview-prep";
import { ROOT } from "./root";
import {
  DATA_DIR,
  HEADER,
  HttpError,
  type Row,
  STATUSES,
  TRACKER,
  normStatus,
  readEvents,
  readJson,
  readTracker,
  rowKeys,
  today,
  writeEvents,
  writeJson,
  writeTracker,
} from "./store";
import { docFile } from "./application-docs";
import { canonUrl, readSeen, writeSeen } from "./seen";

/** Interviews and notes point at applications by key: they follow when a key changes (null: the application is gone). */
function relink(before: string[], after: (string | null)[], name = "") {
  const to = new Map(before.map((k, i) => [k, after[i]]).filter(([k, v]) => k !== v) as [string, string | null][]);
  if (!to.size) return;
  const fix = (x: any) =>
    to.has(x.appKey) ? { ...x, appKey: to.get(x.appKey), ...(to.get(x.appKey) === null && x.kind && !x.title ? { title: name } : {}) } : x;
  relinkMail(to);
  relinkPreps(to);
  const events = readEvents(),
    notes = readNotes();
  if (events.some(e => to.has(e.appKey))) writeEvents(events.map(fix));
  if (notes.some(n => to.has(n.appKey))) writeJson(NOTES, { version: 1, notes: notes.map(fix) });
}
export function updateApp(key: string, patch: any) {
  const { header, rows } = readTracker();
  const keys = rowKeys(rows);
  const i = keys.indexOf(key);
  if (i < 0) throw new HttpError(404, "Application not found (the tracker may have changed; reload).");
  const r = rows[i];
  if (patch.status !== undefined) {
    const s = normStatus(String(patch.status));
    if (!STATUSES.includes(s)) throw new HttpError(400, "Unknown status");
    if (s !== normStatus(r.status))
      r.notes = appendNote(r.notes, `status -> ${s} (radar)${patch.reason ? `: ${String(patch.reason).slice(0, 300)}` : ""}.`);
    r.status = s;
  }
  if (patch.fit !== undefined)
    r.fit_rating = patch.fit === null || patch.fit === "" ? "" : String(Math.max(0, Math.min(100, Math.round(Number(patch.fit)))));
  if (patch.notes !== undefined) r.notes = String(patch.notes);
  if (patch.addNote) r.notes = appendNote(r.notes, String(patch.addNote).slice(0, 2000));
  if (patch.followUp !== undefined)
    r.notes = appendNote(
      r.notes,
      patch.followUp ? `Follow-up ~${String(patch.followUp).slice(0, 10)} (radar).` : "Follow-up cleared (radar).",
    );
  if (patch.deadline !== undefined && "deadline" in r) r.deadline = String(patch.deadline || "");
  if (patch.contact !== undefined) r.contact_person = String(patch.contact);
  const oldDoc = docFile({ company: r.company, title: r.role, url: r.source }),
    text = (v: any) => String(v).replace(/\s+/g, " ").trim().slice(0, 300);
  if (patch.company !== undefined && text(patch.company)) r.company = text(patch.company);
  if (patch.role !== undefined && text(patch.role)) r.role = text(patch.role);
  if (/^\d{4}-\d{2}-\d{2}$/.test(patch.date ?? "")) r.date = patch.date;
  if (patch.source !== undefined) r.source = text(patch.source);
  writeTracker(header, rows);
  const after = rowKeys(rows),
    newDoc = docFile({ company: r.company, title: r.role, url: r.source });
  relink(keys, after);
  if (newDoc !== oldDoc && existsSync(oldDoc) && !existsSync(newDoc)) renameSync(oldDoc, newDoc);
  return after[i];
}
export function deleteApp(key: string) {
  const { header, rows } = readTracker(),
    keys = rowKeys(rows),
    i = keys.indexOf(key);
  if (i < 0) throw new HttpError(404, "Application not found (the tracker may have changed; reload).");
  mkdirSync(join(DATA_DIR, "backups"), { recursive: true });
  writeFileSync(join(DATA_DIR, "backups", "job_search_tracker-previous.csv"), readFileSync(TRACKER));
  const left = rows.filter((_, j) => j !== i),
    next = rowKeys(left);
  writeTracker(header, left);
  relink(
    keys,
    keys.map((_, j) => (j === i ? null : next[j < i ? j : j - 1])),
    rows[i].company,
  );
}
/** "Mark as applied" in one click: what /outcome does for a submitted application, done deterministically.
 * status -> applied with today's date, the documents archived in documents/applications/<folder>/ (copied,
 * verified byte-identical, then the working copies and LaTeX leftovers removed from cv/ and cover_letters/),
 * an outcome.md, and the matching posting in seen_jobs.json marked applied. Returns the row's new key. */
/** True when `p` is inside the folder `base` (not the folder itself, not outside it). */
export const within = (base: string, p: string) => {
  const rel = relative(base, p);
  return !!rel && !rel.startsWith("..") && !isAbsolute(rel);
};
export const folderName = (company: string, role: string) =>
  `${company}_${role}`
    .toLowerCase()
    .replace(/\s+/g, "_")
    .replace(/[^\p{L}\p{N}_]/gu, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
export function markApplied(key: string, how = "radar"): { key: string; archived: string[] } {
  const { header, rows } = readTracker();
  const keys = rowKeys(rows);
  const i = keys.indexOf(key);
  if (i < 0) throw new HttpError(404, "Application not found (the tracker may have changed; reload).");
  const r = rows[i];
  const archived: string[] = [];
  // the archive folder: the one the documents already point into, else <company>_<role>
  const inDocs = /documents\/applications\/([^/]+)\//.exec(String(r.cv_file || "").replace(/\\/g, "/"))?.[1];
  const fromCv = /^cv\/main_([^/]+)\.(tex|pdf)$/.exec(String(r.cv_file || "").replace(/\\/g, "/"))?.[1];
  const folder = inDocs || fromCv || folderName(r.company, r.role);
  if (!folder || folder.includes("..")) throw new HttpError(400, "Cannot derive the application folder");
  const dir = join(ROOT, "documents", "applications", folder);
  mkdirSync(dir, { recursive: true });
  const same = (a: string, b: string) => {
    try {
      return Buffer.compare(readFileSync(a), readFileSync(b)) === 0;
    } catch {
      return false;
    }
  };
  const moveIn = (srcRel: string, dstName: string): boolean => {
    const src = join(ROOT, srcRel),
      dst = join(dir, dstName);
    if (!within(join(ROOT, srcRel.split("/")[0]), src) || !existsSync(src)) return false; // only from cv/ or cover_letters/
    if (!existsSync(dst)) copyFileSync(src, dst);
    if (!same(src, dst)) return false; // archived copy differs (an older submission): keep both
    archived.push(`documents/applications/${folder}/${dstName}`);
    return true;
  };
  const docs: [string, string, string][] = []; // [column, dir, prefix]
  if (fromCv) docs.push(["cv_file", "cv", `main_${fromCv}`]);
  const cl = /^cover_letters\/(cover_[^/]+)\.(tex|pdf)$/.exec(String(r.cover_letter_file || "").replace(/\\/g, "/"))?.[1];
  if (cl) docs.push(["cover_letter_file", "cover_letters", cl]);
  const leftovers: string[] = []; // removed only once the tracker points at the archived copies
  for (const [col, d, stem] of docs) {
    const isCv = col === "cv_file",
      tex = isCv ? "cv_draft.tex" : "cover_letter.tex";
    // an earlier try may have archived them already and then failed to save the tracker
    const texOk = moveIn(`${d}/${stem}.tex`, tex) || (!existsSync(join(ROOT, d, `${stem}.tex`)) && existsSync(join(dir, tex)));
    const pdfOk = moveIn(`${d}/${stem}.pdf`, isCv ? "cv.pdf" : "cover_letter.pdf");
    if (texOk && (pdfOk || !existsSync(join(ROOT, d, `${stem}.pdf`))) && !/example/.test(stem)) {
      for (const ext of [".tex", ".pdf", ".aux", ".log", ".out", ".txt", ".fls", ".fdb_latexmk", ".synctex.gz"]) {
        const f = join(ROOT, d, stem + ext);
        if (existsSync(f)) leftovers.push(f);
      }
      r[col] = `documents/applications/${folder}/${tex}`;
    }
  }
  const wasDraft = normStatus(r.status) === "drafted";
  r.status = "applied";
  if (wasDraft || !r.date) r.date = today();
  r.notes = appendNote(r.notes, `applied (${how}).`.replace(/[,"\r\n]/g, " "));
  writeTracker(header, rows);
  relink(keys, rowKeys(rows));
  for (const f of leftovers)
    try {
      unlinkSync(f);
    } catch {}
  const outcome = join(dir, "outcome.md");
  if (!existsSync(outcome))
    writeFileSync(
      outcome,
      `# Outcome: ${r.company} — ${r.role}\n\n**Status:** in_progress\n\n## Interview stages reached\n- [ ] Phone screen\n- [ ] Technical interview\n- [ ] Case interview\n- [ ] Final round\n- [ ] Offer received\n\n## Notes\n- ${today()}: Applied (${how}).${archived.length ? ` Archived: ${archived.map(a => a.split("/").pop()).join(" ")}.` : ""}\n`,
      "utf8",
    );
  // the posting it came from leaves "new postings": the same link, tracking aside (what says which posting it is, such as
  // ?gh_jid=, counts: before 1.26 a careers page with several postings had all of them marked applied)
  try {
    const from = r.source ? canonUrl(r.source) : "",
      doc = readSeen();
    let hit = false;
    if (from)
      for (const v of Object.values<any>(doc.seen))
        if (v.url && canonUrl(v.url) === from) {
          v.status = "applied";
          hit = true;
        }
    if (hit) writeSeen(doc);
  } catch {}
  return { key: rowKeys(rows)[i], archived };
}
function appendNote(notes: string, text: string) {
  const t = `${today()}: ${text.trim()}`;
  return notes?.trim() ? `${notes.trim()} ${t}` : t;
}
export const FINAL_STATUS = ["hired", "rejected", "no_response", "offer_declined", "withdrawn"];
/** Records documents just prepared for a posting: an open application to the same posting (same link, or same company
 *  and role) gets the new files and never moves backwards; otherwise a new "drafted" row. Closed ones keep their own row. */
export function recordDraft(a: {
  company: string;
  role: string;
  fit?: any;
  cv: string;
  cover?: string;
  source?: string;
  deadline?: string;
  sector?: string;
  role_type?: string;
  contact?: string;
  channel?: string;
}): string {
  const text = (v: any, n = 300) =>
      String(v ?? "")
        .replace(/[\r\n]+/g, " ")
        .trim()
        .slice(0, n),
    low = (s: any) => text(s).toLowerCase();
  const company = text(a.company),
    role = text(a.role);
  if (!company || !role) throw new HttpError(400, "company and role are required");
  const file = (p: any) => {
    const f = text(p).replace(/\\/g, "/");
    return /^(cv|cover_letters)\/[^/]+\.tex$/i.test(f) ? f : "";
  };
  const cv = file(a.cv),
    cover = file(a.cover);
  if (!cv) throw new HttpError(400, "No CV file");
  const fit =
    a.fit === "" || a.fit == null || !Number.isFinite(Number(a.fit)) ? "" : String(Math.max(0, Math.min(100, Math.round(Number(a.fit)))));
  const deadline = /^\d{4}-\d{2}-\d{2}$/.test(text(a.deadline)) ? text(a.deadline) : "",
    source = text(a.source, 600);
  const t = readTracker(),
    header = existsSync(TRACKER) ? [...t.header] : [...HEADER],
    rows = t.rows,
    keys = rowKeys(rows);
  if (!header.includes("deadline")) header.push("deadline");
  const from = source ? canonUrl(source) : "";
  const i = rows.findIndex(
    r =>
      !FINAL_STATUS.includes(normStatus(r.status)) &&
      ((from && r.source && canonUrl(r.source) === from) || (low(r.company) === low(company) && low(r.role) === low(role))),
  );
  if (i >= 0) {
    const r = rows[i];
    r.cv_file = cv;
    if (cover) r.cover_letter_file = cover;
    if (fit) r.fit_rating = fit;
    if (source) r.source = source;
    if (deadline) r.deadline = deadline;
    r.notes = `${String(r.notes ?? "").trim()} redrafted`.trim();
    if (normStatus(r.status) === "drafted") r.date = today();
    writeTracker(header, rows);
    relink(keys, rowKeys(rows));
    return rowKeys(rows)[i];
  }
  const r: Row = Object.fromEntries(header.map(h => [h, ""]));
  Object.assign(r, {
    date: today(),
    company,
    sector: text(a.sector, 80),
    role,
    role_type: text(a.role_type, 80),
    channel: ["portal", "online"].includes(low(a.channel)) ? low(a.channel) : "",
    status: "drafted",
    contact_person: text(a.contact, 120),
    fit_rating: fit,
    notes: "",
    cv_file: cv,
    cover_letter_file: cover,
    source,
    deadline,
  });
  rows.push(r);
  writeTracker(header, rows);
  return rowKeys(rows)[rows.length - 1];
}
export function addApp(body: any) {
  const company = String(body.company || "").trim(),
    role = String(body.role || "").trim();
  if (!company || !role) throw new HttpError(400, "company and role are required");
  const status = normStatus(String(body.status || "applied"));
  if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown status");
  const { header, rows } = readTracker();
  const r: Row = Object.fromEntries(header.map(h => [h, ""]));
  Object.assign(r, {
    date: String(body.date || today()).slice(0, 10),
    company,
    role,
    status,
    source: String(body.source || ""),
    fit_rating: body.fit == null || body.fit === "" ? "" : String(Math.max(0, Math.min(100, Math.round(Number(body.fit) || 0)))),
    notes: body.notes ? String(body.notes) : "",
    channel: String(body.channel || ""),
  });
  if (!existsSync(TRACKER)) for (const h of HEADER) r[h] ??= "";
  rows.push(r);
  writeTracker(existsSync(TRACKER) ? header : HEADER, rows);
  return rowKeys(rows)[rows.length - 1];
}
export function upsertEvent(ev: any) {
  const events = readEvents();
  const clean = {
    id:
      typeof ev.id === "string" && /^[\w-]{1,64}$/.test(ev.id)
        ? ev.id
        : `ev-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    appKey: ev.appKey ? String(ev.appKey) : null,
    kind: ["interview", "test", "call", "followup", "deadline", "other"].includes(ev.kind) ? ev.kind : "other",
    status: ["scheduled", "pending", "done", "cancelled"].includes(ev.status) ? ev.status : "scheduled",
    title: ev.title ? String(ev.title).slice(0, 200) : null,
    start: ev.start && !isNaN(Date.parse(ev.start)) ? new Date(ev.start).toISOString() : null,
    end: ev.end && !isNaN(Date.parse(ev.end)) ? new Date(ev.end).toISOString() : null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(ev.date ?? "") ? ev.date : null,
    with: ev.with ? String(ev.with).slice(0, 200) : null,
    where: ev.where ? String(ev.where).slice(0, 200) : null,
    link: typeof ev.link === "string" && /^https:\/\//i.test(ev.link) ? ev.link.slice(0, 500) : null,
    tzOther: ev.tzOther ? String(ev.tzOther).slice(0, 64) : null,
    notes: ev.notes ? String(ev.notes).slice(0, 4000) : null,
    updatedAt: new Date().toISOString(),
  };
  const i = events.findIndex(e => e.id === clean.id);
  if (i >= 0) events[i] = clean;
  else events.push(clean);
  writeEvents(events);
  return clean.id;
}
export function deleteEvent(id: string) {
  writeEvents(readEvents().filter(e => e.id !== id));
}

/* ---------------- notes journal (radar/notes.json) ---------------- */
const NOTES = join(DATA_DIR, "notes.json");
export const readNotes = (): any[] => readJson<{ notes: any[] }>(NOTES, { notes: [] }).notes ?? [];
export function upsertNote(n: any) {
  const text = String(n.text ?? "")
    .trim()
    .slice(0, 8000);
  if (!text) throw new HttpError(400, "Write something first");
  const notes = readNotes();
  const id =
    typeof n.id === "string" && /^[\w-]{1,64}$/.test(n.id) ? n.id : `n-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const prev = notes.find(x => x.id === id);
  const tags = [...new Set((text.match(/#[\p{L}\p{N}_-]{2,30}/gu) ?? []).map(t => t.slice(1).toLowerCase()))];
  const clean = {
    id,
    text,
    appKey: n.appKey ? String(n.appKey).slice(0, 300) : null,
    pinned: !!n.pinned,
    tags,
    createdAt: prev?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const next = prev ? notes.map(x => (x.id === id ? clean : x)) : [...notes, clean];
  writeJson(NOTES, { version: 1, notes: next.slice(-5000) });
  return id;
}
export function deleteNote(id: string) {
  writeJson(NOTES, { version: 1, notes: readNotes().filter(n => n.id !== id) });
}

/* ---------------- iCalendar export ---------------- */
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsStamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** Fold lines at 75 octets as RFC 5545 asks (continuation lines start with a space). */
function icsFold(line: string) {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 74) {
      out.push(cur);
      cur = " ";
      bytes = 1;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n");
}
export function eventsIcs(events = readEvents()): string {
  const now = icsStamp(new Date().toISOString());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ai-job-search//Radar//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Radar"];
  for (const e of events) {
    if (e.status === "cancelled" || e.status === "pending" || (!e.start && !e.date)) continue;
    lines.push("BEGIN:VEVENT", `UID:${e.id}@radar.local`, `DTSTAMP:${now}`);
    if (e.start) {
      lines.push(`DTSTART:${icsStamp(e.start)}`, `DTEND:${icsStamp(e.end ?? new Date(Date.parse(e.start) + 30 * 60000).toISOString())}`);
    } else {
      const d = e.date.replace(/-/g, "");
      const next = new Date(Date.parse(e.date + "T00:00:00Z") + 864e5).toISOString().slice(0, 10).replace(/-/g, "");
      lines.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`);
    }
    lines.push(`SUMMARY:${icsText(e.title ?? e.kind ?? "Event")}`);
    const desc = [e.with && `With: ${e.with}`, e.notes, e.link].filter(Boolean).join("\n");
    if (desc) lines.push(`DESCRIPTION:${icsText(desc)}`);
    if (e.where) lines.push(`LOCATION:${icsText(e.where)}`);
    if (e.link) lines.push(`URL:${e.link}`);
    if (e.status === "done") lines.push("STATUS:CONFIRMED");
    if (e.start && e.status !== "done")
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "TRIGGER:-PT30M", "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(icsFold).join("\r\n") + "\r\n";
}
