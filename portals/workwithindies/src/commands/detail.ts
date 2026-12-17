import { decodeEntities, fetchText, htmlToText, isoDate, writeError } from "../helpers.js";
import { BASE } from "./search.js";

export interface DetailOpts {
  id: string;
  format: "json" | "plain";
}

/** Inner HTML of the first <div> with this class, tracking nested divs. */
function divByClass(html: string, cls: string): string | null {
  const open = new RegExp(`<div[^>]*class="${cls}[^"]*"[^>]*>`).exec(html);
  if (!open) return null;
  let i = open.index + open[0].length;
  let depth = 1;
  while (depth > 0 && i < html.length) {
    const o = html.indexOf("<div", i);
    const c = html.indexOf("</div>", i);
    if (c === -1) return null;
    if (o !== -1 && o < c) {
      depth++;
      i = o + 4;
    } else {
      depth--;
      i = c + 6;
    }
  }
  return html.slice(open.index + open[0].length, i - 6);
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  try {
    const slug = opts.id.replace(/^https?:\/\/(www\.)?workwithindies\.com\/careers\//, "").replace(/[/?#].*$/, "");
    const url = `${BASE}/careers/${slug}`;
    const html = await fetchText(url, { accept: "text/html" });
    if (!html) {
      writeError(`posting not found: ${url}`, "NOT_FOUND");
      return 1;
    }
    const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
    let posting: {
      title?: string;
      datePosted?: string;
      hiringOrganization?: { name?: string };
      jobLocationType?: string;
      employmentType?: string;
    } = {};
    // The site emits raw newlines inside JSON strings, which JSON.parse rejects.
    try {
      posting = ld ? JSON.parse(ld.replace(/[\u0000-\u001f]+/g, " ")) : {};
    } catch {
      /* ld+json is optional */
    }
    const descHtml = divByClass(html, "job-description w-richtext");
    const out = {
      id: slug,
      title: posting.title ?? decodeEntities(/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]?.replace(/<[^>]+>/g, "") ?? "").trim(),
      company: posting.hiringOrganization?.name ?? null,
      location: divByClass(html, "tags location") ? htmlToText(divByClass(html, "tags location") ?? "") : null,
      date: isoDate(posting.datePosted),
      employmentType: posting.employmentType ?? null,
      url,
      applyLink: /href="([^"]+)"[^>]*id="apply-top"/.exec(html)?.[1] ?? null,
      description: descHtml ? htmlToText(descHtml) : null,
    };
    if (opts.format === "plain") {
      process.stdout.write(
        `${out.title}\n${out.company ?? "—"} · ${out.location ?? "—"} · ${out.date ?? "—"}\n${url}\n\n${out.description ?? "(no description)"}\n`,
      );
    } else {
      process.stdout.write(JSON.stringify(out, null, 2) + "\n");
    }
    return 0;
  } catch (e) {
    writeError(e instanceof Error ? e.message : String(e), "DETAIL_FAILED");
    return 1;
  }
}
