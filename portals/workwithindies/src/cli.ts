#!/usr/bin/env bun
// Self-contained CLI for Work With Indies (workwithindies.com), a games-industry
// job board for indie studios, most roles remote. The board is small (~100 open
// roles), so search reads the whole public listing and filters locally.
// Zero runtime dependencies.

import { runSearch, type SearchOpts } from "./commands/search.js";
import { runDetail, type DetailOpts } from "./commands/detail.js";

interface Flags {
  _: string[];
  [k: string]: string | boolean | string[];
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] };
  const alias: Record<string, string> = { q: "query", l: "location", n: "limit", x: "exclude" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "");
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("-")) flags[key] = true;
      else {
        flags[key] = next;
        i++;
      }
    } else {
      (flags._ as string[]).push(a);
    }
  }
  return flags;
}

const HELP = `workwithindies-cli — search Work With Indies (indie games jobs, mostly remote)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]

SEARCH FLAGS
  --query, -q <terms>     Title keywords, comma/pipe separated, any may match (whole word;
                          "render*" for a prefix). e.g. "programmer,engineer,developer"
  --location, -l <terms>  Location terms, any may match, e.g. "anywhere,remote,europe,spain"
  --exclude, -x <terms>   Drop titles containing any term, e.g. "senior,lead"
  --page <n>              1-indexed page of 50 results. Default 1.
  --limit, -n <n>         Cap results emitted.
  --format <fmt>          json (default) | table | plain

  Posting age is not filterable: the listing carries no dates (detail shows datePosted).

EXAMPLES
  bun run src/cli.ts search -q "programmer,engineer,developer" -x "senior,lead" --format table
  bun run src/cli.ts search -q "graphics,engine,gameplay" -l "anywhere,europe,remote" --format table
  bun run src/cli.ts detail six-ton-axe-games-senior-gameplay-programmer --format plain
`;

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "location", "exclude", "page", "limit", "format", "help", "h"]),
  detail: new Set(["format", "help", "h"]),
};

function fail(error: string, code: string): number {
  process.stderr.write(JSON.stringify({ error, code }) + "\n");
  return 1;
}

async function main(): Promise<number> {
  const flags = parseFlags(process.argv.slice(2));
  const cmd = (flags._ as string[])[0];
  if (!cmd || flags.help || flags.h) {
    process.stdout.write(HELP);
    return cmd ? 0 : 1;
  }
  const known = KNOWN_FLAGS[cmd];
  if (known) {
    for (const key of Object.keys(flags)) {
      if (key !== "_" && !known.has(key))
        return fail(`unknown flag --${key} for '${cmd}' - see --help for the supported flags`, "UNKNOWN_FLAG");
    }
  }

  if (cmd === "search") {
    for (const name of ["query", "location", "exclude"]) {
      if (flags[name] !== undefined && (typeof flags[name] !== "string" || !(flags[name] as string).trim()))
        return fail(`--${name} requires a non-empty value`, "BAD_ARG");
    }
    const fmt = flags.format !== undefined ? String(flags.format) : "json";
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG");
    const ints: Record<string, number | undefined> = {};
    for (const name of ["page", "limit"]) {
      if (flags[name] === undefined) continue;
      const val = typeof flags[name] === "string" ? Number((flags[name] as string).trim()) : NaN;
      if (!Number.isInteger(val) || val < 1) return fail(`--${name} must be a whole number of at least 1, got "${flags[name]}"`, "BAD_ARG");
      ints[name] = val;
    }
    const opts: SearchOpts = {
      query: flags.query as string | undefined,
      location: flags.location as string | undefined,
      exclude: flags.exclude as string | undefined,
      page: ints.page ?? 1,
      limit: ints.limit,
      format: fmt as SearchOpts["format"],
    };
    return runSearch(opts);
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1];
    if (!id) return fail("detail requires an <id|url>", "NO_ID");
    const fmt = flags.format !== undefined ? String(flags.format) : "json";
    if (!["json", "plain"].includes(fmt)) return fail(`--format must be one of json|plain, got "${fmt}"`, "BAD_ARG");
    const opts: DetailOpts = { id, format: fmt as DetailOpts["format"] };
    return runDetail(opts);
  }

  return fail(`Unknown command "${cmd}"`, "BAD_CMD");
}

main()
  .then(code => process.exit(code))
  .catch(e => {
    process.stderr.write(JSON.stringify({ error: e instanceof Error ? e.message : String(e), code: "INTERNAL_ERROR" }) + "\n");
    process.exit(1);
  });
