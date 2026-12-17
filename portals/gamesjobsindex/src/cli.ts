#!/usr/bin/env bun
// gamesjobsindex: game studio listings from Games Jobs Index (gamesjobsindex.com), with the owner's permission.
// Every result links to the studio's own application page. See board.ts for the terms.
//
//   bun run src/cli.ts search -q "engine programmer|graphics programmer" --from "European Union|Norway" [--jobage 14] --cache <folder> [--format json|table]

import { join } from "node:path";
import { CREDIT, countriesOf, loadBoard, placeFits, readListings, titleMatches } from "./board.js";

function flag(argv: string[], ...names: string[]): string | undefined {
  for (const n of names) {
    const i = argv.indexOf(n);
    if (i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith("-")) return argv[i + 1];
  }
  return undefined;
}

async function main(argv: string[]): Promise<number> {
  if (argv[0] !== "search") {
    process.stdout.write(
      'gamesjobsindex search -q "job a|job b" --from "Country|Country" [--jobage days] --cache <folder> [--format json|table]\n',
    );
    return argv[0] ? 1 : 0;
  }
  const queries = (flag(argv, "-q", "--query") ?? "")
    .split(/[|\n,]/)
    .map(s => s.trim())
    .filter(Boolean);
  const exclude = (flag(argv, "-x", "--exclude") ?? "")
    .split(",")
    .map(s => s.trim().toLowerCase())
    .filter(Boolean);
  const countries = countriesOf(
    (flag(argv, "--from", "-l") ?? "")
      .split("|")
      .map(s => s.trim())
      .filter(Boolean),
  );
  const age = Number(flag(argv, "--jobage") ?? 0),
    cutoff = age > 0 ? new Date(Date.now() - age * 864e5).toISOString().slice(0, 10) : null;
  const dir = flag(argv, "--cache") ?? join(process.env.RADAR_DIR ?? ".", "radar", "cache");
  const { doc, from, warning } = await loadBoard(dir);
  const read = readListings(doc);
  for (const w of [warning, read.warning]) if (w) process.stderr.write(JSON.stringify({ warning: w }) + "\n");
  const rows = read.rows
    .filter(
      l =>
        titleMatches(l.title, queries) &&
        !exclude.some(x => titleMatches(l.title, [x])) &&
        placeFits(l, countries) &&
        (!cutoff || !l.date || l.date >= cutoff),
    )
    .map(l => ({
      id: l.id,
      title: l.title,
      company: l.company,
      location: l.location ?? (l.remote ? "Remote" : null),
      date: l.date,
      url: l.url,
      via: "Games Jobs Index",
    }));
  rows.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  if ((flag(argv, "--format") ?? "json") === "table")
    process.stdout.write(
      rows
        .map(
          r =>
            `${r.date ?? "—"}  ${r.company.slice(0, 22).padEnd(22)} ${r.title.slice(0, 50).padEnd(50)} ${(r.location ?? "—").slice(0, 24)}`,
        )
        .join("\n") + `\n${CREDIT}\n`,
    );
  else process.stdout.write(JSON.stringify({ meta: { count: rows.length, source: from, credit: CREDIT }, results: rows }) + "\n");
  return 0;
}

main(process.argv.slice(2))
  .then(code => process.exit(code))
  .catch(e => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "SEARCH_FAILED" }) + "\n");
    process.exit(1);
  });
