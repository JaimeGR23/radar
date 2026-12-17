import { decodeEntities, fetchText, writeError } from "../helpers.js";

export const BASE = "https://www.tecnoempleo.com";

// Tecnoempleo's "Modalidad de trabajo" facet (en_remoto).
export const REMOTE_CODES: Record<string, string> = { remote: "1", onsite: "2", hybrid: "3" };

export interface Card {
  id: string;
  title: string;
  company: string | null;
  location: string | null;
  date: string | null;
  url: string;
  skills: string[];
}

export interface SearchOpts {
  query?: string;
  remote?: string;
  jobage?: number;
  page: number;
  limit?: number;
  format: "json" | "table" | "plain";
}

const text = (html: string) =>
  decodeEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/** dd/mm/yyyy -> yyyy-mm-dd */
function esDate(s: string | undefined): string | null {
  const m = s ? /(\d{2})\/(\d{2})\/(\d{4})/.exec(s) : null;
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Parse each result card independently so one malformed card cannot break the rest. */
export function parseCards(html: string): Card[] {
  const chunks = html.split(/<a name="rf-/).slice(1);
  const cards: Card[] = [];
  for (const chunk of chunks) {
    try {
      const id = /^([0-9a-f]+)"/.exec(chunk)?.[1];
      const link = /<h3[^>]*>\s*<a href="([^"]+)"[^>]*title="([^"]*)"/.exec(chunk);
      if (!id || !link) continue;
      const company = /title="Ofertas de Empleo [^"]*"[^>]*>([^<]+)<\/a>/.exec(chunk)?.[1];
      // Right-hand column: "21/10/2026 <badge> <br><br><b>Bizkaia</b> (Híbrido)<br>Electrónica<br>"
      const right = /<div class="col-12 col-lg-3[^"]*">([\s\S]*?)<\/div>/.exec(chunk)?.[1] ?? "";
      const place = /<b>([^<]+)<\/b>\s*([^<]*)/.exec(right);
      cards.push({
        id: `rf-${id}`,
        title: decodeEntities(link[2]).trim(),
        company: company ? decodeEntities(company).trim() : null,
        location: place ? `${decodeEntities(place[1]).trim()} ${decodeEntities(place[2]).trim()}`.trim() : null,
        date: esDate(right),
        url: link[1],
        skills: [...chunk.matchAll(/<span class="badge bg-gray-500[^"]*">([^<]+)<\/span>/g)].map(m => text(m[1])),
      });
    } catch {
      // skip a malformed card
    }
  }
  return cards;
}

export function buildUrl(opts: SearchOpts): string {
  const params = new URLSearchParams();
  if (opts.query) params.set("te", opts.query);
  if (opts.remote) params.set("en_remoto", `,${REMOTE_CODES[opts.remote]},`);
  if (opts.page > 1) params.set("pagina", String(opts.page));
  return `${BASE}/ofertas-trabajo/?${params.toString()}`;
}

function renderTable(rows: Card[]): string {
  if (rows.length === 0) return "No results.";
  const header = `${"COMPANY".padEnd(24)} ${"TITLE".padEnd(46)} ${"LOCATION".padEnd(26)} DATE`;
  return [
    header,
    "-".repeat(110),
    ...rows.map(
      r =>
        `${(r.company ?? "—").slice(0, 24).padEnd(24)} ${r.title.slice(0, 46).padEnd(46)} ${(r.location ?? "—").slice(0, 26).padEnd(26)} ${r.date ?? "—"}`,
    ),
  ].join("\n");
}

export async function runSearch(opts: SearchOpts): Promise<number> {
  try {
    const html = await fetchText(buildUrl(opts), { accept: "text/html" });
    let rows = html ? parseCards(html) : [];
    const total = html ? Number(/de <b>(\d+)<\/b> Ofertas/.exec(html)?.[1] ?? /<h1[^>]*>\s*(\d+)/.exec(html)?.[1] ?? rows.length) : 0;
    if (opts.jobage) {
      const cutoff = new Date(Date.now() - opts.jobage * 864e5).toISOString().slice(0, 10);
      rows = rows.filter(r => !r.date || r.date >= cutoff);
    }
    if (opts.limit !== undefined) rows = rows.slice(0, opts.limit);
    if (opts.format === "table") process.stdout.write(renderTable(rows) + "\n");
    else if (opts.format === "plain")
      process.stdout.write(
        rows
          .map(
            r =>
              `${r.title}\n  ${r.company ?? "—"} · ${r.location ?? "—"} · ${r.date ?? "—"}\n  skills: ${r.skills.join(", ") || "—"}\n  id: ${r.id}\n  ${r.url}`,
          )
          .join("\n\n") + "\n",
      );
    else process.stdout.write(JSON.stringify({ meta: { count: rows.length, total, page: opts.page }, results: rows }, null, 2) + "\n");
    return 0;
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED");
    return 1;
  }
}
