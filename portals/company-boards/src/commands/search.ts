import { listPostings, loadCompanies, type Company, type Posting } from "../boards.js";
import { matchesAny, splitTerms, writeError } from "../helpers.js";

export interface SearchOpts {
  query?: string;
  location?: string;
  exclude?: string;
  sector?: string;
  file?: string;
  company?: string;
  jobage?: number;
  page: number;
  limit?: number;
  format: "json" | "table" | "plain";
}

const PAGE_SIZE = 50;
const CONCURRENCY = 6;

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

function renderTable(rows: Posting[]): string {
  if (rows.length === 0) return "No results.";
  const header = `${"COMPANY".padEnd(24)} ${"TITLE".padEnd(48)} ${"LOCATION".padEnd(30)} DATE`;
  const lines = rows.map(
    r =>
      `${r.company.slice(0, 24).padEnd(24)} ${r.title.slice(0, 48).padEnd(48)} ${(r.location ?? "—").slice(0, 30).padEnd(30)} ${r.date ?? "—"}`,
  );
  return [header, "-".repeat(header.length), ...lines].join("\n");
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const queryTerms = splitTerms(opts.query);
    const locationTerms = splitTerms(opts.location);
    const excludeTerms = splitTerms(opts.exclude);
    const sectors = splitTerms(opts.sector);
    const companyTerms = splitTerms(opts.company);

    let companies: Company[] = loadCompanies(opts.file);
    if (sectors.length) companies = companies.filter(c => sectors.includes(c.sector.toLowerCase()));
    if (companyTerms.length) companies = companies.filter(c => companyTerms.some(t => c.name.toLowerCase().includes(t)));

    // One failing board must not sink the whole search: record it and carry on.
    const failures: { company: string; error: string }[] = [];
    const lists = await mapLimit(companies, CONCURRENCY, async c => {
      try {
        return await listPostings(c, queryTerms);
      } catch (e) {
        failures.push({ company: c.name, error: e instanceof Error ? e.message : String(e) });
        return [];
      }
    });

    const cutoff = opts.jobage ? new Date(Date.now() - opts.jobage * 864e5).toISOString().slice(0, 10) : null;
    let rows = lists.flat().filter(
      p =>
        matchesAny(p.title, queryTerms) &&
        (excludeTerms.length === 0 || !matchesAny(p.title, excludeTerms)) &&
        // Postings with no location (rare) are kept rather than silently dropped.
        (locationTerms.length === 0 || !p.location || matchesAny(p.location, locationTerms)) &&
        (!cutoff || !p.date || p.date >= cutoff),
    );
    rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
    const total = rows.length;
    rows = rows.slice((opts.page - 1) * PAGE_SIZE, opts.page * PAGE_SIZE);
    if (opts.limit !== undefined) rows = rows.slice(0, opts.limit);

    if (failures.length) {
      process.stderr.write(JSON.stringify({ warning: "some boards failed and were skipped", failures }) + "\n");
    }
    if (opts.format === "table") {
      process.stdout.write(renderTable(rows) + "\n");
    } else if (opts.format === "plain") {
      process.stdout.write(
        rows.map(r => `${r.title}\n  ${r.company} · ${r.location ?? "—"} · ${r.date ?? "—"}\n  id: ${r.id}\n  ${r.url}`).join("\n\n") +
          "\n",
      );
    } else {
      process.stdout.write(
        JSON.stringify(
          { meta: { count: rows.length, total, page: opts.page, boards: companies.length, failed: failures.length }, results: rows },
          null,
          2,
        ) + "\n",
      );
    }
    return 0;
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED");
    return 1;
  }
}
