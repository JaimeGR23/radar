import { decodeEntities, fetchText, matchesAny, splitTerms, writeError } from "../helpers.js";

export const BASE = "https://www.workwithindies.com";
// Webflow's CMS pagination parameter for the home-page job collection.
const PAGE_PARAM = "7ec1cfb9_page";
const MAX_BOARD_PAGES = 10;
const PAGE_SIZE = 50;

export interface Card {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  date: string | null;
  url: string;
}

export interface SearchOpts {
  query?: string;
  location?: string;
  exclude?: string;
  page: number;
  limit?: number;
  format: "json" | "table" | "plain";
}

const textOf = (html: string) => decodeEntities(html.replace(/<[^>]+>/g, "")).trim();

/** Parse each job card independently so one malformed card cannot break the rest. */
export function parseCards(html: string): Card[] {
  const chunks = html.split(/(?=<a [^>]*class="job-card w-inline-block")/).slice(1);
  const cards: Card[] = [];
  for (const chunk of chunks) {
    try {
      const href = /href="\/careers\/([^"]+)"/.exec(chunk)?.[1];
      if (!href) continue;
      const desktop = /<div class="job-link-desktop">([\s\S]*?)<div class="job-link-mobile">/.exec(chunk)?.[1] ?? "";
      const title = /<div class="text-block-28">([\s\S]*?)<\/div>/.exec(desktop)?.[1];
      // Bold, visible spans in the desktop line are "<Company> is hiring a <Title> ... <Location>".
      const bold = [...desktop.matchAll(/<div class="job-card-text bold">([\s\S]*?)<\/div>/g)].map(m => textOf(m[1]));
      cards.push({
        id: href,
        title: title ? textOf(title) : href,
        company: bold[0] ?? /alt="([^"]*)"/.exec(chunk)?.[1] ?? null,
        location: bold.length > 1 ? bold[bold.length - 1] : null,
        date: null,
        url: `${BASE}/careers/${href}`,
      });
    } catch {
      // skip a malformed card
    }
  }
  return cards;
}

export async function fetchAllCards(): Promise<Card[]> {
  const all: Card[] = [];
  for (let p = 1; p <= MAX_BOARD_PAGES; p++) {
    const html = await fetchText(p === 1 ? `${BASE}/` : `${BASE}/?${PAGE_PARAM}=${p}`, { accept: "text/html" });
    if (!html) break;
    const cards = parseCards(html);
    all.push(...cards);
    if (cards.length === 0 || !html.includes(`${PAGE_PARAM}=${p + 1}`)) break;
  }
  return all;
}

function renderTable(rows: Card[]): string {
  if (rows.length === 0) return "No results.";
  const header = `${"COMPANY".padEnd(26)} ${"TITLE".padEnd(48)} LOCATION`;
  return [
    header,
    "-".repeat(100),
    ...rows.map(r => `${(r.company ?? "—").slice(0, 26).padEnd(26)} ${r.title.slice(0, 48).padEnd(48)} ${r.location ?? "—"}`),
  ].join("\n");
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const q = splitTerms(opts.query);
    const loc = splitTerms(opts.location);
    const ex = splitTerms(opts.exclude);
    let rows = (await fetchAllCards()).filter(
      c =>
        matchesAny(c.title, q) &&
        (ex.length === 0 || !matchesAny(c.title, ex)) &&
        (loc.length === 0 || !c.location || matchesAny(c.location, loc)),
    );
    const total = rows.length;
    rows = rows.slice((opts.page - 1) * PAGE_SIZE, opts.page * PAGE_SIZE);
    if (opts.limit !== undefined) rows = rows.slice(0, opts.limit);
    if (opts.format === "table") process.stdout.write(renderTable(rows) + "\n");
    else if (opts.format === "plain")
      process.stdout.write(
        rows.map(r => `${r.title}\n  ${r.company ?? "—"} · ${r.location ?? "—"}\n  id: ${r.id}\n  ${r.url}`).join("\n\n") + "\n",
      );
    else process.stdout.write(JSON.stringify({ meta: { count: rows.length, total, page: opts.page }, results: rows }, null, 2) + "\n");
    return 0;
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED");
    return 1;
  }
}
