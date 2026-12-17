// The remote-only job boards that publish a free public feed (picked from
// github.com/lukasz-madon/awesome-remote-job). Each feed is read whole and
// filtered here; answers are kept a few hours on disk because the boards ask
// for few requests (Remotive: at most 4 a day).
//
// Their terms ask to link back to the posting on their site and to name them
// as the source: every result keeps the board's own URL and a "via" name.

import { mkdirSync, readFileSync, statSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { decodeEntities, fetchText, htmlToText, isoDate, xmlBlocks, xmlTag } from "../../company-boards/src/helpers.js";

export interface RemotePosting {
  id: string;
  title: string;
  company: string;
  /** Where the employer can hire from, as the board writes it ("Worldwide", "USA", "Europe"...). */
  location: string | null;
  date: string | null;
  url: string;
  description: string | null;
  via: string;
}

const CACHE = join(tmpdir(), "radar-remote-boards");
const KEEP_MS = 6 * 3600e3;

async function cached(name: string, url: string, accept?: string): Promise<string> {
  const file = join(CACHE, `${name}.txt`);
  try {
    if (Date.now() - statSync(file).mtimeMs < KEEP_MS) return readFileSync(file, "utf8");
  } catch {}
  const text = await fetchText(url, accept ? { accept } : {});
  if (text === null) throw new Error(`${name}: feed not found`);
  try {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, text);
  } catch {}
  return text;
}

const clean = (s: unknown) =>
  decodeEntities(String(s ?? ""))
    .replace(/\s+/g, " ")
    .trim();
const text = (html: unknown) => {
  const t = htmlToText(String(html ?? "")).trim();
  return t ? t.slice(0, 8000) : null;
};

async function remoteOk(): Promise<RemotePosting[]> {
  const rows = JSON.parse(await cached("remoteok", "https://remoteok.com/api")) as any[];
  return rows
    .filter(r => r && r.id && r.position)
    .map(r => ({
      id: `remoteok|${r.id}`,
      title: clean(r.position),
      company: clean(r.company),
      location: clean(r.location) || null,
      date: isoDate(r.date),
      url: String(r.url ?? `https://remoteok.com/remote-jobs/${r.slug}`),
      description: text(r.description),
      via: "Remote OK",
    }));
}

async function remotive(): Promise<RemotePosting[]> {
  const d = JSON.parse(await cached("remotive", "https://remotive.com/api/remote-jobs")) as { jobs?: any[] };
  return (d.jobs ?? []).map(r => ({
    id: `remotive|${r.id}`,
    title: clean(r.title),
    company: clean(r.company_name),
    location: clean(r.candidate_required_location) || null,
    date: isoDate(r.publication_date),
    url: String(r.url),
    description: text(r.description),
    via: "Remotive",
  }));
}

async function weWorkRemotely(): Promise<RemotePosting[]> {
  const xml = await cached("weworkremotely", "https://weworkremotely.com/remote-jobs.rss", "application/rss+xml, application/xml");
  return xmlBlocks(xml, "item")
    .map(item => {
      // titles read "Company: Job title"
      const full = clean(xmlTag(item, "title")),
        cut = full.indexOf(": ");
      const link = (clean(xmlTag(item, "link")) || clean(xmlTag(item, "guid"))).replace(/\?utm_[^#]*$/, "");
      return {
        id: `wwr|${link.split("/").pop()}`,
        title: cut > 0 ? full.slice(cut + 2) : full,
        company: cut > 0 ? full.slice(0, cut) : "",
        // a country named is where the employer hires; the region then always reads "Anywhere in the World"
        location:
          clean(xmlTag(item, "country"))
            .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, "")
            .replace(/\s+/g, " ")
            .trim() ||
          clean(xmlTag(item, "region")) ||
          null,
        date: isoDate(clean(xmlTag(item, "pubDate"))),
        url: link,
        description: text(xmlTag(item, "description")),
        via: "We Work Remotely",
      };
    })
    .filter(p => p.title && p.url.startsWith("http"));
}

async function workingNomads(): Promise<RemotePosting[]> {
  const rows = JSON.parse(await cached("workingnomads", "https://www.workingnomads.com/api/exposed_jobs/")) as any[];
  return rows.map(r => ({
    id: `workingnomads|${String(r.url).match(/(\d+)\/?$/)?.[1] ?? r.url}`,
    title: clean(r.title),
    company: clean(r.company_name),
    location: clean(r.location) || null,
    date: isoDate(r.pub_date),
    url: String(r.url),
    description: text(r.description),
    via: "Working Nomads",
  }));
}

export const FEEDS: Record<string, () => Promise<RemotePosting[]>> = {
  remoteok: remoteOk,
  remotive,
  weworkremotely: weWorkRemotely,
  workingnomads: workingNomads,
};
