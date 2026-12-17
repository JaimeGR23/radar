import { decodeEntities, fetchText, isoDate, writeError } from "../helpers.js";

export interface DetailOpts {
  id: string;
  format: "json" | "plain";
}

interface LdPosting {
  title?: string;
  description?: string;
  datePosted?: string;
  validThrough?: string;
  employmentType?: string;
  hiringOrganization?: { name?: string };
  jobLocation?:
    | { address?: { addressLocality?: string; addressRegion?: string } }
    | { address?: { addressLocality?: string; addressRegion?: string } }[];
  jobLocationType?: string;
  baseSalary?: { currency?: string; value?: { minValue?: number; maxValue?: number; unitText?: string } };
}

export async function runDetail(opts: DetailOpts): Promise<number> {
  try {
    // Search ids are "rf-<hex>"; the posting URL is the stable handle, so detail needs it.
    if (!/^https?:\/\/(www\.)?tecnoempleo\.com\//i.test(opts.id)) {
      writeError('detail needs the posting URL printed by search (e.g. "https://www.tecnoempleo.com/<slug>/<skill>/rf-<id>")', "BAD_ID");
      return 1;
    }
    const html = await fetchText(opts.id, { accept: "text/html" });
    if (!html) {
      writeError(`posting not found: ${opts.id}`, "NOT_FOUND");
      return 1;
    }
    const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)?.[1];
    let p: LdPosting = {};
    // Strip raw control characters, which some postings carry inside JSON strings.
    try {
      p = ld ? JSON.parse(ld.replace(/[\u0000-\u001f]+/g, " ")) : {};
    } catch {
      /* ld+json is optional */
    }
    const loc = Array.isArray(p.jobLocation) ? p.jobLocation[0] : p.jobLocation;
    const salary = p.baseSalary?.value;
    const out = {
      id: /rf-[0-9a-f]+/.exec(opts.id)?.[0] ?? opts.id,
      title: p.title ?? null,
      company: p.hiringOrganization?.name ?? null,
      location: [loc?.address?.addressLocality, loc?.address?.addressRegion].filter(Boolean).join(", ") || null,
      remote: p.jobLocationType === "TELECOMMUTE",
      date: isoDate(p.datePosted),
      validThrough: isoDate(p.validThrough),
      employmentType: p.employmentType ?? null,
      salary:
        salary && (salary.minValue || salary.maxValue)
          ? `${salary.minValue ?? "?"}-${salary.maxValue ?? "?"} ${p.baseSalary?.currency ?? ""} ${salary.unitText ?? ""}`.trim()
          : null,
      url: opts.id,
      description: p.description
        ? decodeEntities(p.description)
            .replace(/\s{3,}/g, "\n\n")
            .trim()
        : null,
    };
    if (opts.format === "plain") {
      process.stdout.write(
        `${out.title ?? ""}\n${out.company ?? "—"} · ${out.location ?? "—"}${out.remote ? " (remoto)" : ""} · ${out.date ?? "—"}\nSalario: ${out.salary ?? "—"}\n${out.url}\n\n${out.description ?? "(sin descripción)"}\n`,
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
