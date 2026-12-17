import { listPostings, loadCompanies, postingDescription } from "../boards.js";
import { fetchText, htmlToText, writeError } from "../helpers.js";

export interface DetailOpts {
  id: string;
  format: "json" | "plain";
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  try {
    // A bare URL (not an "<ats>|<slug>|<id>" id) is fetched and stripped generically.
    if (/^https?:\/\//i.test(opts.id)) {
      const html = await fetchText(opts.id, { accept: "text/html" });
      if (html === null) {
        writeError(`posting not found: ${opts.id}`, "NOT_FOUND");
        return 1;
      }
      const text = htmlToText(html);
      process.stdout.write(opts.format === "plain" ? text + "\n" : JSON.stringify({ url: opts.id, description: text }, null, 2) + "\n");
      return 0;
    }

    const [ats, slug, ...rest] = opts.id.split("|");
    const jobId = rest.join("|");
    const company = loadCompanies().find(c => c.ats === ats && c.slug === slug);
    if (!company || !jobId) {
      writeError(`unknown id "${opts.id}" - expected "<ats>|<slug>|<jobId>" as printed by search, or a posting URL`, "BAD_ID");
      return 1;
    }
    const posting = (await listPostings(company, [])).find(p => p.id === opts.id) ?? null;
    const description = await postingDescription(company, jobId);
    if (!posting && !description) {
      writeError(`posting ${opts.id} not found (it may have closed)`, "NOT_FOUND");
      return 1;
    }
    const out = { ...(posting ?? { id: opts.id, company: company.name }), description };
    if (opts.format === "plain") {
      const p = out as { title?: string; company: string; location?: string | null; date?: string | null; url?: string };
      process.stdout.write(
        `${p.title ?? ""}\n${p.company} · ${p.location ?? "—"} · ${p.date ?? "—"}\n${p.url ?? ""}\n\n${description ?? "(no description)"}\n`,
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
