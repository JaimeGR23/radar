/** What Radar knows about the person: the topics, reading a CV, and finding data from the original ai-job-search folder. */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { inflateRawSync } from "node:zlib";
import { stripHtml } from "./posting";

/** Topic -> what it holds (read by Claude). "about" is anything else. */
export const TOPICS: Record<string, string> = {
  basics: "town, how they can travel (driving licence, car), permission to work; lines: Label | value",
  now: "working or not, when they could start; lines: Label | value",
  experience: "jobs and projects, newest first; lines: Job | Company | dates | what they did",
  education: "studies, courses, certificates, newest first; lines: Studies | Centre | dates",
  skills: "what they are good at, tools and machines; one to four words per line",
  languages: "lines: Language | level",
  enjoy: "what they like and dislike at work, people, pace, kind of place; one short idea per line",
  conditions: "hours, shifts, weekends, contract, minimum pay, how far they would travel; lines: Label | value",
  limits: "what they would never accept; one short idea per line",
  contact: "phone, email and web links, only to write them on the CV; lines: Label | value",
  about: "anything else",
};

/** The profile written by the original repo's /setup (CLAUDE.md), sorted into the same topics. */
export function topicsFromRepo(md: string): Record<string, string> {
  const out: Record<string, string[]> = {};
  let topic = "";
  const cut = md.indexOf("## Repo Structure");
  const put = (t: string, line: string) => {
    if (t && line.trim()) (out[t] ??= []).push(line);
  };
  for (const line of (cut > 0 ? md.slice(0, cut) : md).replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const h = /^#{2,4}\s+(.*)/.exec(line)?.[1];
    if (h) {
      topic = /identity|authori[sz]ation|contact/i.test(h)
        ? "basics"
        : /education|certif/i.test(h)
          ? "education"
          : /experience|project/i.test(h)
            ? "experience"
            : /language/i.test(h)
              ? "languages"
              : /skill|publication|award/i.test(h)
                ? "skills"
                : /behavio|excite|sector/i.test(h)
                  ? "enjoy"
                  : /deal.?breaker/i.test(h)
                    ? "limits"
                    : /salary|location|commut|relocat|condition/i.test(h)
                      ? "conditions"
                      : /^(role|candidate profile|references)/i.test(h)
                        ? ""
                        : "about";
      continue;
    }
    if (/\[[A-Z][A-Z_0-9]{3,}\]/.test(line)) continue; // never filled in
    const label = topic === "basics" ? (/^\s*-\s*\*\*([^*]+)\*\*/.exec(line)?.[1] ?? "") : "";
    put(
      /^languages/i.test(label) || (topic === "basics" && /^\s*\|/.test(line))
        ? "languages"
        : /^contact/i.test(label)
          ? "contact"
          : /^status/i.test(label)
            ? "now"
            : /^\s*-\s*\**salary/i.test(line)
              ? "conditions"
              : topic,
      line,
    );
  }
  return Object.fromEntries(
    Object.entries(out)
      .map(([k, v]) => [k, v.join("\n").trim()])
      .filter(([, v]) => v),
  );
}

/** Plain text of a Word (.docx) or LibreOffice (.odt) file: both are zips with one XML inside. */
export function officeText(b: Buffer): string {
  const end = b.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  if (end < 0) throw new Error("Not a Word file");
  let p = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    const len = b.readUInt16LE(p + 28),
      name = b.toString("utf8", p + 46, p + 46 + len);
    if (name === "word/document.xml" || name === "content.xml") {
      const at = b.readUInt32LE(p + 42),
        start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28),
        raw = b.subarray(start, start + b.readUInt32LE(p + 20));
      const xml = (b.readUInt16LE(p + 10) ? inflateRawSync(raw, { maxOutputLength: 50e6 }) : raw).toString("utf8");
      return stripHtml(
        xml
          .replace(/<\/(w:p|text:p|text:h)>/g, "<br>")
          .replace(/<(w:tab|text:tab)\/>/g, " ")
          .replace(/<(?!br>)[^>]+>/g, ""),
      );
    }
    p += 46 + len + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  throw new Error("Not a Word file");
}

const SKILL = ".claude/skills/job-application-assistant";
const read = (f: string) => {
  try {
    return readFileSync(f, "utf8");
  } catch {
    return "";
  }
};
/** Is this folder an ai-job-search copy that somebody has really used? */
export function oldData(dir: string): { dir: string; name: string; tracker: boolean } | null {
  if (!existsSync(join(dir, SKILL))) return null;
  const name = /\*\*Name:\*\*[^\S\n]*([^\n[]+)/.exec(read(join(dir, "CLAUDE.md")))?.[1]?.trim() ?? "",
    tracker = read(join(dir, "job_search_tracker.csv")).trim().split("\n").length > 1;
  return name || tracker ? { dir, name, tracker } : null;
}
const SKIP =
  /^(\.|node_modules$|AppData$|Library$|Applications$|Music$|Pictures$|Movies$|Videos$|Windows|Program|vendor$|venv$|dist$|build$)/i;
/** Looks for it in the person's own folders, up to 5 levels deep. Nothing leaves the computer. */
export async function findOldData(mine: string, home = homedir()) {
  const found: NonNullable<ReturnType<typeof oldData>>[] = [],
    stop = Date.now() + 20000;
  let level = [home];
  for (let depth = 0; depth < 6 && level.length && Date.now() < stop; depth++) {
    const next: string[] = [];
    for (const dir of level) {
      if (Date.now() > stop) break;
      if (resolve(dir) === resolve(mine)) continue;
      const hit = oldData(dir);
      if (hit) {
        found.push(hit);
        continue;
      }
      for (const e of await readdir(dir, { withFileTypes: true }).catch(() => []))
        if (e.isDirectory() && !SKIP.test(e.name)) next.push(join(dir, e.name));
    }
    level = next;
  }
  return found;
}
/** Copies documents and the written profile. The original folder is only read; files already here are kept. */
export function copyOldFiles(from: string, to: string): string[] {
  for (const d of ["cv", "cover_letters", "documents", "company_research"])
    if (existsSync(join(from, d))) cpSync(join(from, d), join(to, d), { recursive: true, force: false });
  const notes = join(to, "old-profile"),
    copied: string[] = [];
  mkdirSync(notes, { recursive: true });
  const md = read(join(from, "CLAUDE.md")),
    cut = md.indexOf("## Repo Structure");
  const files: [string, string][] = [
    ["profile.md", cut > 0 ? md.slice(0, cut) : md],
    ["search.md", read(join(from, ".claude/skills/job-scraper/search-queries.md"))],
    ...["01-candidate-profile", "02-behavioral-profile", "04-job-evaluation"].map(
      n => [`${n}.md`, read(join(from, SKILL, `${n}.md`))] as [string, string],
    ),
  ];
  for (const [name, text] of files)
    if (text.trim()) {
      writeFileSync(join(notes, name), text, "utf8");
      copied.push(`old-profile/${name}`);
    }
  return copied;
}
