#!/usr/bin/env bun
// remote-boards: remote jobs from the remote-only boards that publish a free feed
// (Remote OK, Remotive, We Work Remotely, Working Nomads) and, for people who live
// in Spain, from companies that hire remotely on a Spanish contract
// (github.com/remote-es/remotes). Both come from github.com/lukasz-madon/awesome-remote-job.
//
//   bun run src/cli.ts search -q "graphics programmer|rendering engineer" --from "Spain" [--jobage 14] [--format json|table]
//
// --from is where the person lives: postings an employer can only fill in another
// country ("USA only", "Canada") are left out; "Worldwide", "Europe", "EMEA" stay.

import { listPostings, postingDescription, type Company } from "../../company-boards/src/boards.js";
import { writeError } from "../../company-boards/src/helpers.js";
import { canApply, eligibleTerms, fold, openToSpain, titleMatches } from "./filter.js";
import COMPANIES_ES from "../companies-es.json";
import { FEEDS, type RemotePosting } from "./feeds.js";

async function spanishContracts(
  queries: string[],
  cutoff: string | null,
): Promise<{ rows: RemotePosting[]; failed: number; boards: number }> {
  const list = COMPANIES_ES.companies as Company[];
  let failed = 0;
  const rows: RemotePosting[] = [];
  const q = [...list];
  await Promise.all(
    [0, 1, 2, 3, 4, 5].map(async () => {
      for (let c = q.shift(); c; c = q.shift()) {
        try {
          for (const p of await listPostings(c, [])) {
            if (!titleMatches(p.title, queries) || !openToSpain(p.location) || (cutoff && p.date && p.date < cutoff)) continue;
            // some boards (Workable) draw the posting with a script: its text comes from the board's API instead
            const description = await postingDescription(c, p.id.split("|").slice(2).join("|")).catch(() => null);
            rows.push({
              id: p.id,
              title: p.title,
              company: p.company,
              location: p.location,
              date: p.date,
              url: p.url,
              description: description ? description.slice(0, 8000) : null,
              via: "remote-es (contrato español)",
            });
          }
        } catch {
          failed++;
        }
      }
    }),
  );
  return { rows, failed, boards: list.length };
}

function flag(argv: string[], ...names: string[]): string | undefined {
  for (const n of names) {
    const i = argv.indexOf(n);
    if (i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith("-")) return argv[i + 1];
  }
  return undefined;
}

async function main(argv: string[]): Promise<number> {
  if (argv[0] !== "search") {
    process.stdout.write('remote-boards search -q "job a|job b" --from "City, Country" [--jobage days] [--format json|table]\n');
    return argv[0] ? 1 : 0;
  }
  const queries = (flag(argv, "-q", "--query") ?? "")
    .split(/[|\n]/)
    .map(s => s.trim())
    .filter(Boolean);
  const from = (flag(argv, "--from", "-l") ?? "")
    .split("|")
    .map(s => s.trim())
    .filter(Boolean);
  const age = Number(flag(argv, "--jobage") ?? 0);
  const format = flag(argv, "--format") ?? "json";
  const terms = eligibleTerms(from);
  const cutoff = age > 0 ? new Date(Date.now() - age * 864e5).toISOString().slice(0, 10) : null;

  let failed = 0,
    boards = Object.keys(FEEDS).length;
  const lists = await Promise.all(
    Object.entries(FEEDS).map(([name, read]) =>
      read().catch(e => {
        failed++;
        process.stderr.write(JSON.stringify({ warning: `${name} failed`, error: String(e?.message ?? e) }) + "\n");
        return [] as RemotePosting[];
      }),
    ),
  );
  let rows = lists.flat().filter(p => titleMatches(p.title, queries) && canApply(p.location, terms));
  if (terms.includes("spain")) {
    const es = await spanishContracts(queries, cutoff);
    rows.push(...es.rows);
    failed += es.failed;
    boards += es.boards;
  }
  rows = rows.filter(p => !cutoff || !p.date || p.date >= cutoff);
  // the same job posted on two boards: keep the first
  const seen = new Set<string>();
  rows = rows.filter(p => {
    const k = `${fold(p.company)}|${fold(p.title)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));

  if (format === "table")
    process.stdout.write(
      rows
        .map(
          r =>
            `${r.date ?? "—"}  ${r.company.slice(0, 22).padEnd(22)} ${r.title.slice(0, 50).padEnd(50)} ${(r.location ?? "—").slice(0, 24).padEnd(24)} ${r.via}`,
        )
        .join("\n") + "\n",
    );
  else process.stdout.write(JSON.stringify({ meta: { count: rows.length, boards, failed }, results: rows }) + "\n");
  return 0;
}

main(process.argv.slice(2))
  .then(code => process.exit(code))
  .catch(e => {
    writeError(e instanceof Error ? e.message : String(e), "SEARCH_FAILED");
    process.exit(1);
  });
