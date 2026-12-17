#!/usr/bin/env bun
// Self-contained CLI that searches the career boards of a curated list of target
// employers (companies.json) through their ATS's public job-board APIs
// (Greenhouse, Lever, Ashby, SmartRecruiters, Teamtailor, Recruitee, Personio,
// Breezy, Workday). No authentication, zero runtime dependencies.

import { runSearch, type SearchOpts } from "./commands/search.js";
import { runDetail, type DetailOpts } from "./commands/detail.js";

interface Flags {
  _: string[];
  [k: string]: string | boolean | string[];
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] };
  const alias: Record<string, string> = { q: "query", l: "location", n: "limit", x: "exclude", s: "sector", c: "company" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("-")) {
      const key = alias[a.replace(/^-+/, "")] ?? a.replace(/^-+/, "");
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("-")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      (flags._ as string[]).push(a);
    }
  }
  return flags;
}

const HELP = `company-boards-cli — search target employers' own career boards (ATS public APIs)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <id|url> [--format json|plain]

SEARCH FLAGS
  --query, -q <terms>     Title keywords; comma- or pipe-separated, any may match.
                          e.g. "graphics,render,engine programmer"
  --location, -l <terms>  Location terms, any may match. "eu" expands to every
                          EU/EEA/Swiss country and major studio city. e.g. "eu,remote"
  --exclude, -x <terms>   Drop titles containing any of these, e.g. "senior,lead,principal"
  --sector, -s <list>     games | trading | tech (comma-separated)
  --file <path>           read the employers from this JSON file ({"companies":[...]}) instead of companies.json
  --company, -c <terms>   Only companies whose name contains a term, e.g. "ubisoft,imc"
  --jobage <days>         Posted within N days (postings without a date are kept)
  --page <n>              1-indexed page of 50 results. Default 1.
  --limit, -n <n>         Cap results emitted (client-side).
  --format <fmt>          json (default) | table | plain

EXAMPLES
  bun run src/cli.ts search -q "graphics,render,engine,gameplay" -l "eu,remote" -x "senior,lead,principal,director" --format table
  bun run src/cli.ts search -s trading -q "c++,software engineer,developer" -l "amsterdam,dublin,zug,zurich" --format table
  bun run src/cli.ts search -c "larian,embark" --format table
  bun run src/cli.ts detail "greenhouse|imc|4979079101" --format plain

The employer list lives in ../companies.json — add companies there.
`;

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "location", "exclude", "sector", "company", "file", "jobage", "page", "limit", "format", "help", "h"]),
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

  // Unknown flags are rejected, never silently ignored: a discarded filter
  // changes what the search returns with no error.
  const known = KNOWN_FLAGS[cmd];
  if (known) {
    for (const key of Object.keys(flags)) {
      if (key !== "_" && !known.has(key)) {
        return fail(`unknown flag --${key} for '${cmd}' - see --help for the supported flags`, "UNKNOWN_FLAG");
      }
    }
  }

  if (cmd === "search") {
    for (const name of ["query", "location", "exclude", "sector", "company", "file"]) {
      if (flags[name] !== undefined && (typeof flags[name] !== "string" || !(flags[name] as string).trim())) {
        return fail(`--${name} requires a non-empty value`, "BAD_ARG");
      }
    }
    const fmt = flags.format !== undefined ? String(flags.format) : "json";
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG");

    const ints: Record<string, number | undefined> = {};
    for (const name of ["jobage", "page", "limit"]) {
      if (flags[name] === undefined) continue;
      const raw = flags[name];
      const val = typeof raw === "string" ? Number(raw.trim()) : NaN;
      if (!Number.isInteger(val) || val < 1) return fail(`--${name} must be a whole number of at least 1, got "${raw}"`, "BAD_ARG");
      ints[name] = val;
    }

    const opts: SearchOpts = {
      query: flags.query as string | undefined,
      location: flags.location as string | undefined,
      exclude: flags.exclude as string | undefined,
      sector: flags.sector as string | undefined,
      company: flags.company as string | undefined,
      file: flags.file as string | undefined,
      jobage: ints.jobage,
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
