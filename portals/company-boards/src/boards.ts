// One adapter per ATS. Each lists a company's open postings from the ATS's public
// job-board API and can load one posting's full description.
//
// Result ids are "<ats>|<slug>|<jobId>" so `detail` can route back to the right
// adapter without re-reading companies.json.

import { readFileSync } from "fs";
import { decodeEntities, fetchJSON, fetchText, htmlToText, isoDate, xmlBlocks, xmlTag } from "./helpers.js";

export type Ats =
  | "greenhouse"
  | "lever"
  | "lever-eu"
  | "ashby"
  | "smartrecruiters"
  | "teamtailor"
  | "recruitee"
  | "personio"
  | "breezy"
  | "workday"
  | "workable";

export interface Company {
  name: string;
  sector: string;
  ats: Ats;
  slug: string;
  host?: string;
  site?: string;
}

export interface Posting {
  id: string;
  title: string;
  company: string;
  location: string | null;
  date: string | null;
  url: string;
  sector: string;
  ats: Ats;
}

export interface PostingDetail extends Posting {
  description: string | null;
}

import COMPANIES from "../companies.json";

/** The bundled list, or the person's own list (Radar's "my companies") when a file is given. */
export function loadCompanies(file?: string): Company[] {
  if (file) return (JSON.parse(readFileSync(file, "utf8")).companies ?? []) as Company[];
  return COMPANIES.companies as Company[];
}

const mk = (c: Company, jobId: string | number, p: Omit<Posting, "id" | "company" | "sector" | "ats">): Posting => ({
  id: `${c.ats}|${c.slug}|${jobId}`,
  company: c.name,
  sector: c.sector,
  ats: c.ats,
  ...p,
});

// ---------- Greenhouse ----------
interface GhJob {
  id: number;
  title: string;
  location?: { name?: string };
  absolute_url: string;
  first_published?: string;
  updated_at?: string;
  content?: string;
}
async function greenhouseList(c: Company): Promise<Posting[]> {
  const d = await fetchJSON<{ jobs: GhJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs`);
  return (d?.jobs ?? []).map(j =>
    mk(c, j.id, {
      title: j.title.trim(),
      location: j.location?.name ?? null,
      date: isoDate(j.first_published ?? j.updated_at),
      url: j.absolute_url,
    }),
  );
}
async function greenhouseDetail(c: Company, id: string): Promise<string | null> {
  const j = await fetchJSON<GhJob>(`https://boards-api.greenhouse.io/v1/boards/${c.slug}/jobs/${id}`);
  return j?.content ? htmlToText(decodeEntities(j.content)) : null;
}

// ---------- Lever (US and EU instances) ----------
interface LeverJob {
  id: string;
  text: string;
  categories?: { location?: string; allLocations?: string[] };
  hostedUrl: string;
  createdAt?: number;
  descriptionPlain?: string;
  lists?: { text: string; content: string }[];
  additionalPlain?: string;
}
const leverApi = (c: Company) => (c.ats === "lever-eu" ? "https://api.eu.lever.co" : "https://api.lever.co");
async function leverList(c: Company): Promise<Posting[]> {
  const d = await fetchJSON<LeverJob[]>(`${leverApi(c)}/v0/postings/${c.slug}?mode=json`);
  return (d ?? []).map(j =>
    mk(c, j.id, {
      title: j.text.trim(),
      location: (j.categories?.allLocations ?? []).join("; ") || j.categories?.location || null,
      date: isoDate(j.createdAt),
      url: j.hostedUrl,
    }),
  );
}
async function leverDetail(c: Company, id: string): Promise<string | null> {
  const j = await fetchJSON<LeverJob>(`${leverApi(c)}/v0/postings/${c.slug}/${id}?mode=json`);
  if (!j) return null;
  const lists = (j.lists ?? []).map(l => `${l.text}\n${htmlToText(l.content)}`).join("\n\n");
  return [j.descriptionPlain, lists, j.additionalPlain].filter(Boolean).join("\n\n").trim() || null;
}

// ---------- Ashby ----------
interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  secondaryLocations?: { location?: string }[];
  isRemote?: boolean;
  publishedAt?: string;
  jobUrl: string;
  descriptionPlain?: string;
}
async function ashbyFetch(c: Company): Promise<AshbyJob[]> {
  const d = await fetchJSON<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${c.slug}`);
  return d?.jobs ?? [];
}
async function ashbyList(c: Company): Promise<Posting[]> {
  return (await ashbyFetch(c)).map(j => {
    const locs = [j.location, ...(j.secondaryLocations ?? []).map(s => s.location)].filter(Boolean);
    if (j.isRemote) locs.push("Remote");
    return mk(c, j.id, { title: j.title.trim(), location: locs.join("; ") || null, date: isoDate(j.publishedAt), url: j.jobUrl });
  });
}
async function ashbyDetail(c: Company, id: string): Promise<string | null> {
  return (await ashbyFetch(c)).find(j => j.id === id)?.descriptionPlain ?? null;
}

// ---------- SmartRecruiters ----------
interface SrJob {
  id: string;
  name: string;
  releasedDate?: string;
  location?: { fullLocation?: string; city?: string; country?: string; remote?: boolean };
}
async function smartrecruitersList(c: Company): Promise<Posting[]> {
  const out: Posting[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const d = await fetchJSON<{ content: SrJob[]; totalFound: number }>(
      `https://api.smartrecruiters.com/v1/companies/${c.slug}/postings?limit=100&offset=${offset}`,
    );
    const page = d?.content ?? [];
    for (const j of page) {
      const loc = j.location?.fullLocation ?? ([j.location?.city, j.location?.country].filter(Boolean).join(", ") || null);
      out.push(
        mk(c, j.id, {
          title: j.name.trim(),
          location: j.location?.remote ? `${loc ?? ""} (remote)`.trim() : loc,
          date: isoDate(j.releasedDate),
          url: `https://jobs.smartrecruiters.com/${c.slug}/${j.id}`,
        }),
      );
    }
    if (!d || offset + 100 >= d.totalFound || page.length === 0) break;
  }
  return out;
}
async function smartrecruitersDetail(c: Company, id: string): Promise<string | null> {
  const j = await fetchJSON<{ jobAd?: { sections?: Record<string, { title?: string; text?: string }> } }>(
    `https://api.smartrecruiters.com/v1/companies/${c.slug}/postings/${id}`,
  );
  const sections = Object.values(j?.jobAd?.sections ?? {});
  return (
    sections
      .map(s => [s.title, s.text ? htmlToText(s.text) : ""].filter(Boolean).join("\n"))
      .join("\n\n")
      .trim() || null
  );
}

// ---------- Teamtailor (RSS feed) ----------
const ttFeed = (c: Company) => `https://${c.host ?? `${c.slug}.teamtailor.com`}/jobs.rss`;
async function teamtailorItems(c: Company): Promise<string[]> {
  const xml = await fetchText(ttFeed(c), { accept: "application/rss+xml, application/xml" });
  return xml ? xmlBlocks(xml, "item") : [];
}
async function teamtailorList(c: Company): Promise<Posting[]> {
  return (await teamtailorItems(c)).map(item => {
    const locs = xmlBlocks(item, "tt:location").map(l => [xmlTag(l, "tt:city"), xmlTag(l, "tt:country")].filter(Boolean).join(", "));
    const remote = xmlTag(item, "remoteStatus");
    if (remote && remote !== "none") locs.push(`Remote (${remote})`);
    const link = xmlTag(item, "link") ?? "";
    return mk(c, xmlTag(item, "guid") ?? link, {
      title: xmlTag(item, "title") ?? "",
      location: locs.join("; ") || null,
      date: isoDate(xmlTag(item, "pubDate")),
      url: link,
    });
  });
}
async function teamtailorDetail(c: Company, id: string): Promise<string | null> {
  const item = (await teamtailorItems(c)).find(i => xmlTag(i, "guid") === id || xmlTag(i, "link") === id);
  const desc = item ? xmlTag(item, "description") : null;
  return desc ? htmlToText(desc) : null;
}

// ---------- Recruitee ----------
interface RecruiteeOffer {
  id: number;
  title: string;
  city?: string;
  country?: string;
  location?: string;
  remote?: boolean;
  careers_url: string;
  published_at?: string;
  description?: string;
  requirements?: string;
}
async function recruiteeFetch(c: Company): Promise<RecruiteeOffer[]> {
  const d = await fetchJSON<{ offers: RecruiteeOffer[] }>(`https://${c.slug}.recruitee.com/api/offers/`);
  return d?.offers ?? [];
}
async function recruiteeList(c: Company): Promise<Posting[]> {
  return (await recruiteeFetch(c)).map(o =>
    mk(c, o.id, {
      title: o.title.trim(),
      location:
        [o.location || [o.city, o.country].filter(Boolean).join(", "), o.remote ? "(remote)" : ""].filter(Boolean).join(" ") || null,
      date: isoDate(o.published_at),
      url: o.careers_url,
    }),
  );
}
async function recruiteeDetail(c: Company, id: string): Promise<string | null> {
  const o = (await recruiteeFetch(c)).find(x => String(x.id) === id);
  return o ? htmlToText([o.description, o.requirements].filter(Boolean).join("\n")) || null : null;
}

// ---------- Personio (XML feed) ----------
async function personioPositions(c: Company): Promise<string[]> {
  const xml = await fetchText(`https://${c.slug}.jobs.personio.de/xml`, { accept: "application/xml" });
  return xml ? xmlBlocks(xml, "position") : [];
}
async function personioList(c: Company): Promise<Posting[]> {
  return (await personioPositions(c)).map(p => {
    const id = xmlTag(p, "id") ?? "";
    return mk(c, id, {
      title: xmlTag(p, "name") ?? "",
      location: xmlTag(p, "office"),
      date: isoDate(xmlTag(p, "createdAt")),
      url: `https://${c.slug}.jobs.personio.de/job/${id}`,
    });
  });
}
async function personioDetail(c: Company, id: string): Promise<string | null> {
  const p = (await personioPositions(c)).find(x => xmlTag(x, "id") === id);
  if (!p) return null;
  const fromFeed = xmlBlocks(p, "jobDescription")
    .map(d => `${xmlTag(d, "name") ?? ""}\n${htmlToText(xmlTag(d, "value") ?? "")}`)
    .join("\n\n")
    .trim();
  if (fromFeed) return fromFeed;
  // Some postings leave <jobDescriptions> empty in the feed; the public job page still has the text.
  const html = await fetchText(`https://${c.slug}.jobs.personio.de/job/${id}`, { accept: "text/html" });
  const main = html ? (/<main[\s\S]*?<\/main>/i.exec(html)?.[0] ?? html) : null;
  return main ? htmlToText(main) || null : null;
}

// ---------- Breezy HR ----------
interface BreezyJob {
  id: string;
  name: string;
  url: string;
  published_date?: string;
  location?: { name?: string; is_remote?: boolean };
}
async function breezyList(c: Company): Promise<Posting[]> {
  const d = await fetchJSON<BreezyJob[]>(`https://${c.slug}.breezy.hr/json`);
  return (d ?? []).map(j =>
    mk(c, j.id, {
      title: j.name.trim(),
      location: (j.location?.name ?? null) && `${j.location?.name}${j.location?.is_remote ? " (remote)" : ""}`,
      date: isoDate(j.published_date),
      url: j.url,
    }),
  );
}
async function breezyDetail(c: Company, id: string): Promise<string | null> {
  const j = ((await fetchJSON<BreezyJob[]>(`https://${c.slug}.breezy.hr/json`)) ?? []).find(x => x.id === id);
  if (!j) return null;
  const html = await fetchText(j.url, { accept: "text/html" });
  const body = html ? (/<div class="description">([\s\S]*?)<\/div>\s*<\/div>/i.exec(html)?.[1] ?? html) : null;
  return body ? htmlToText(body) : null;
}

// ---------- Workable (public widget API) ----------
interface WkJob {
  title: string;
  shortcode: string;
  url: string;
  telecommuting?: boolean;
  published_on?: string;
  city?: string;
  country?: string;
  locations?: { city?: string; country?: string }[];
  description?: string;
}
const wkJobs = async (c: Company, details = false) =>
  (await fetchJSON<{ jobs: WkJob[] }>(`https://apply.workable.com/api/v1/widget/accounts/${c.slug}${details ? "?details=true" : ""}`))
    ?.jobs ?? [];
function wkPlace(j: WkJob): string | null {
  const places = (j.locations?.length ? j.locations : [{ city: j.city, country: j.country }])
    .map(l => [l.city, l.country].filter(Boolean).join(", "))
    .filter(Boolean);
  const where = [...new Set(places)].join("; ");
  return where ? `${where}${j.telecommuting ? " (remote)" : ""}` : j.telecommuting ? "Remote" : null;
}
async function workableList(c: Company): Promise<Posting[]> {
  return (await wkJobs(c)).map(j =>
    mk(c, j.shortcode, { title: j.title.trim(), location: wkPlace(j), date: isoDate(j.published_on), url: j.url }),
  );
}
async function workableDetail(c: Company, id: string): Promise<string | null> {
  const j = (await wkJobs(c, true)).find(x => x.shortcode === id);
  return j?.description ? htmlToText(j.description) : null;
}

// ---------- Workday (CXS JSON endpoint) ----------
// Workday boards are large (NVIDIA lists 1,000+ roles), so they are searched
// server-side with the query terms instead of being listed in full.
interface WdJob {
  title: string;
  externalPath: string;
  locationsText?: string;
  postedOn?: string;
}
const wdBase = (c: Company) => `https://${c.host}/wday/cxs/${c.slug}/${c.site}`;
function wdPostedOn(text: string | undefined): string | null {
  if (!text) return null;
  const now = new Date();
  if (/today/i.test(text)) return now.toISOString().slice(0, 10);
  if (/yesterday/i.test(text)) return new Date(now.getTime() - 864e5).toISOString().slice(0, 10);
  const n = /(\d+)\+? Days? Ago/i.exec(text);
  return n ? new Date(now.getTime() - parseInt(n[1], 10) * 864e5).toISOString().slice(0, 10) : null;
}
async function workdayList(c: Company, queryTerms: string[]): Promise<Posting[]> {
  const searches = queryTerms.length ? queryTerms : [""];
  const seen = new Map<string, Posting>();
  for (const term of searches) {
    for (let offset = 0; offset < 100; offset += 20) {
      const d = await fetchJSON<{ jobPostings: WdJob[]; total: number }>(`${wdBase(c)}/jobs`, {
        method: "POST",
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: term }),
      });
      const page = d?.jobPostings ?? [];
      for (const j of page) {
        if (!seen.has(j.externalPath)) {
          seen.set(
            j.externalPath,
            mk(c, j.externalPath, {
              title: j.title.trim(),
              location: j.locationsText ?? null,
              date: wdPostedOn(j.postedOn),
              url: `https://${c.host}/en-US/${c.site}${j.externalPath}`,
            }),
          );
        }
      }
      if (!d || page.length < 20 || offset + 20 >= d.total) break;
    }
  }
  return [...seen.values()];
}
async function workdayDetail(c: Company, id: string): Promise<string | null> {
  const d = await fetchJSON<{ jobPostingInfo?: { jobDescription?: string } }>(`${wdBase(c)}${id}`);
  return d?.jobPostingInfo?.jobDescription ? htmlToText(d.jobPostingInfo.jobDescription) : null;
}

// ---------- dispatch ----------
export async function listPostings(c: Company, queryTerms: string[]): Promise<Posting[]> {
  switch (c.ats) {
    case "greenhouse":
      return greenhouseList(c);
    case "lever":
    case "lever-eu":
      return leverList(c);
    case "ashby":
      return ashbyList(c);
    case "smartrecruiters":
      return smartrecruitersList(c);
    case "teamtailor":
      return teamtailorList(c);
    case "recruitee":
      return recruiteeList(c);
    case "personio":
      return personioList(c);
    case "breezy":
      return breezyList(c);
    case "workable":
      return workableList(c);
    case "workday":
      return workdayList(c, queryTerms);
  }
}

export async function postingDescription(c: Company, jobId: string): Promise<string | null> {
  switch (c.ats) {
    case "greenhouse":
      return greenhouseDetail(c, jobId);
    case "lever":
    case "lever-eu":
      return leverDetail(c, jobId);
    case "ashby":
      return ashbyDetail(c, jobId);
    case "smartrecruiters":
      return smartrecruitersDetail(c, jobId);
    case "teamtailor":
      return teamtailorDetail(c, jobId);
    case "recruitee":
      return recruiteeDetail(c, jobId);
    case "personio":
      return personioDetail(c, jobId);
    case "breezy":
      return breezyDetail(c, jobId);
    case "workable":
      return workableDetail(c, jobId);
    case "workday":
      return workdayDetail(c, jobId);
  }
}
