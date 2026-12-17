/** The data folder's plain files: paths, the tracker CSV, JSON stores, events, settings language and HttpError. Imports nothing else of Radar's. */
import { rmSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root";

export const TRACKER = join(ROOT, "job_search_tracker.csv");
export const DATA_DIR = join(ROOT, "radar");
/** The small script a form run asks for its emailed sign-in code with (mail-checks.ts writes it), as the run sees it. */
export const CODE_SCRIPT = "radar/cache/fill/code.mjs";
export const EVENTS = join(DATA_DIR, "events.json");
export const MY_COMPANIES = join(DATA_DIR, "companies.json"),
  CONTACTS = join(DATA_DIR, "contacts.json");
export const SETTINGS = join(DATA_DIR, "settings.json");
export const FIRST_RUN = !existsSync(SETTINGS); // a new install has no news to show
export const PROFILE_MD = join(ROOT, "CLAUDE.md");
export const HEADER = [
  "date",
  "company",
  "sector",
  "role",
  "role_type",
  "channel",
  "status",
  "contact_person",
  "fit_rating",
  "notes",
  "cv_file",
  "cover_letter_file",
  "source",
  "deadline",
];
/** When a file last changed (0: it is not there). */
export const mtime = (f: string) => {
  try {
    return statSync(f).mtimeMs;
  } catch {
    return 0;
  }
};
/** For Bun.spawn: no console windows popping up on Windows. */
export const spawnQuiet = { windowsHide: true } as const;
/** Interview reminders: how many minutes before it each one can come. */
export const LEADS = [1440, 60, 15];
export const STATUSES = ["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined", "withdrawn"];

/* ---------------- CSV (RFC 4180) ---------------- */
export function parseCsv(text: string, sep = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let f = "";
  let q = false;
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(unsafeCell(f));
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(unsafeCell(f));
      f = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else f += c;
  }
  if (f !== "" || row.length) {
    row.push(unsafeCell(f));
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  return rows;
}
/** A cell Excel would run as a formula (=, +, -, @, tab or CR first: a posting's title is written by strangers) gets an
 *  apostrophe in front, which Excel shows as text; parseCsv takes it off again. Plain numbers stay as they are (2026 audit). */
const FORMULA = /^[=+\-@\t\r]/,
  NUMBER = /^[+-]?\d+([.,]\d+)*%?$/;
export const safeCell = (v: string) => (FORMULA.test(v) && !NUMBER.test(v) ? "'" + v : v);
const unsafeCell = (v: string) => (/^'[=+\-@\t\r]/.test(v) ? v.slice(1) : v);
const quote = (raw: string) => {
  const v = safeCell(raw);
  return /[",\n\r]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
};
export const toCsv = (rows: string[][]) => rows.map(r => r.map(v => quote(v ?? "")).join(",")).join("\n") + "\n";

export type Row = Record<string, string>;
/** Excel may save the file with semicolons, in the old Windows encoding and with dates like 3/12/2026. */
export function readTable(data: Uint8Array): string[][] {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    text = new TextDecoder("windows-1252").decode(data);
  }
  const head = text.slice(0, text.search(/[\r\n]|$/));
  const rows = parseCsv(text, head.split(";").length > head.split(",").length ? ";" : ",");
  const dates = ["date", "deadline"].map(h => rows[0]?.indexOf(h) ?? -1).filter(i => i >= 0);
  const cells = rows
    .slice(1)
    .flatMap(r => dates.map(i => ({ r, i, m: /^(\d{1,2})[/.](\d{1,2})[/.](\d{4}|\d{2})$/.exec((r[i] ?? "").trim())! })).filter(x => x.m));
  const us = cells.some(({ m }) => +m[2] > 12) && !cells.some(({ m }) => +m[1] > 12); // month first, as Excel writes it in the United States
  for (const { r, i, m } of cells)
    r[i] = [m[3].padStart(4, "20"), m[us ? 1 : 2].padStart(2, "0"), m[us ? 2 : 1].padStart(2, "0")].join("-");
  return rows;
}
export function readTracker(): { header: string[]; rows: Row[] } {
  if (!existsSync(TRACKER)) return { header: HEADER, rows: [] };
  const [header, ...body] = readTable(readFileSync(TRACKER));
  if (!header) return { header: HEADER, rows: [] };
  return { header, rows: body.map(cells => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]))) };
}
/** What Windows answers while another program holds a file. */
const HELD = ["EPERM", "EBUSY", "EACCES"];
/** Puts a finished temporary file in place of the real one. On Windows an antivirus or the search indexer may hold a file
 *  for a moment right after it changes, and the swap fails (EPERM, EBUSY): it is tried again for up to 2 seconds of
 *  real time (a count of tries ran out in 1 s on a busy computer while the other program still held it). */
export function replaceFile(tmp: string, file: string) {
  for (const end = Date.now() + 2000; ; ) {
    try {
      renameSync(tmp, file);
      return;
    } catch (e: any) {
      if (Date.now() > end || !HELD.includes(e?.code)) throw e;
      Bun.sleepSync(100);
    }
  }
}
/** A whole text file at once: a save that breaks half way leaves the old one, never half of the new one. */
export function writeText(file: string, text: string) {
  const tmp = file + ".tmp";
  writeFileSync(tmp, text, "utf8");
  replaceFile(tmp, file);
}
export function writeTracker(header: string[], rows: Row[]) {
  const tmp = TRACKER + ".radar-tmp";
  writeFileSync(tmp, toCsv([header, ...rows.map(r => header.map(h => r[h] ?? ""))]), "utf8");
  try {
    replaceFile(tmp, TRACKER);
  } catch {
    rmSync(tmp, { force: true });
    throw new HttpError(409, "Your applications file is open in another program, such as Excel. Close it and try again.");
  }
}
/** Stable id for a row: date|company|role, with a counter for exact duplicates. */
export function rowKeys(rows: Row[]): string[] {
  const seen = new Map<string, number>();
  return rows.map(r => {
    const base = [r.date, r.company, r.role].map(s => (s || "").trim().toLowerCase()).join("|");
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}
export const normStatus = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "_");

/* ---------------- JSON stores ---------------- */
/** The fallback only when the file is not there (or is not JSON). A file another program holds is waited for, and if it
 *  stays held this fails: taking it for missing would let the next save write the empty fallback over the real data. */
export function readJson<T>(file: string, fallback: T): T {
  if (!existsSync(file)) return fallback;
  let text = "";
  for (const end = Date.now() + 2000; ; ) {
    // held by another program: wait up to 2 s of real time, as replaceFile does
    try {
      text = readFileSync(file, "utf8");
      break;
    } catch (e: any) {
      if (e?.code === "ENOENT") return fallback;
      if (Date.now() > end || !HELD.includes(e?.code)) throw e;
      Bun.sleepSync(100);
    }
  }
  try {
    return JSON.parse(text);
  } catch {
    /* below */
  }
  // another program may be writing it right now, without a temporary file: read it once more when it has finished
  // (once per version of the file: one that is really damaged does not make every read wait)
  if (damaged.get(file) !== mtime(file)) {
    Bun.sleepSync(200);
    try {
      text = readFileSync(file, "utf8");
      return JSON.parse(text);
    } catch {
      damaged.set(file, mtime(file));
    }
  }
  if (text.trim() && !existsSync(file + ".damaged"))
    try {
      writeFileSync(file + ".damaged", text);
    } catch {} // kept: the next save replaces the file
  return fallback;
}
const damaged = new Map<string, number>();
export function writeJson(file: string, value: unknown) {
  mkdirSync(DATA_DIR, { recursive: true });
  const tmp = file + ".tmp";
  writeFileSync(tmp, JSON.stringify(value, null, 2) + "\n", "utf8");
  replaceFile(tmp, file);
}
export const readEvents = () => readJson<{ events: any[] }>(EVENTS, { events: [] }).events ?? [];
export const writeEvents = (events: any[]) => writeJson(EVENTS, { version: 1, events });
export function profileName(): string {
  try {
    const m = /\*\*Name:\*\*[^\S\n]*([^\n]+)/.exec(readFileSync(join(ROOT, "CLAUDE.md"), "utf8"));
    return m ? m[1].trim() : "";
  } catch {
    return "";
  }
}

/* ---------------- writes ---------------- */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; // local: after midnight it is already today
export const today = () => ymd(new Date());
export const inLang = (es: string, en: string) => (readJson<any>(SETTINGS, {}).language === "en" ? en : es);

/* ---------------- HTTP ---------------- */
export class HttpError extends Error {
  constructor(
    public status: number,
    msg: string,
  ) {
    super(msg);
  }
}
