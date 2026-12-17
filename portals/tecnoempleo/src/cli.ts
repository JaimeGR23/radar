#!/usr/bin/env bun
// Self-contained CLI for Tecnoempleo (tecnoempleo.com), the Spanish IT job board.
// Reads the public, server-rendered search and posting pages. Zero runtime dependencies.

import { runSearch, REMOTE_CODES, type SearchOpts } from "./commands/search.js";
import { runDetail, type DetailOpts } from "./commands/detail.js";

interface Flags {
  _: string[];
  [k: string]: string | boolean | string[];
}

function parseFlags(argv: string[]): Flags {
  const flags: Flags = { _: [] };
  const alias: Record<string, string> = { q: "query", n: "limit" };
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

const HELP = `tecnoempleo-cli — search Tecnoempleo (Spanish IT job board)

USAGE
  bun run src/cli.ts search [flags]
  bun run src/cli.ts detail <url> [--format json|plain]

SEARCH FLAGS
  --query, -q <text>      Keywords (Tecnoempleo's own full-text search), e.g. "c++",
                          "programador videojuegos", "unreal". Location goes in the query
                          too if needed ("c++ barcelona").
  --remote <mode>         remote | hybrid | onsite
  --jobage <days>         Posted within N days (filtered on the card date)
  --page <n>              1-indexed results page (30 per page). Default 1.
  --limit, -n <n>         Cap results emitted.
  --format <fmt>          json (default) | table | plain

EXAMPLES
  bun run src/cli.ts search -q "c++" --format table
  bun run src/cli.ts search -q "programador videojuegos" --jobage 14 --format table
  bun run src/cli.ts search -q "c++" --remote remote --format table
  bun run src/cli.ts detail "https://www.tecnoempleo.com/<slug>/<skill>/rf-<id>" --format plain
`;

const KNOWN_FLAGS: Record<string, Set<string>> = {
  search: new Set(["query", "remote", "jobage", "page", "limit", "format", "help", "h"]),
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
    if (flags.query !== undefined && (typeof flags.query !== "string" || !flags.query.trim()))
      return fail("--query requires a non-empty value", "BAD_ARG");
    if (flags.remote !== undefined && (typeof flags.remote !== "string" || !(flags.remote in REMOTE_CODES))) {
      return fail(
        `--remote must be one of remote|hybrid|onsite, got ${typeof flags.remote === "string" ? `"${flags.remote}"` : "no value"}`,
        "BAD_ARG",
      );
    }
    const fmt = flags.format !== undefined ? String(flags.format) : "json";
    if (!["json", "table", "plain"].includes(fmt)) return fail(`--format must be one of json|table|plain, got "${fmt}"`, "BAD_ARG");
    const ints: Record<string, number | undefined> = {};
    for (const name of ["jobage", "page", "limit"]) {
      if (flags[name] === undefined) continue;
      const val = typeof flags[name] === "string" ? Number((flags[name] as string).trim()) : NaN;
      if (!Number.isInteger(val) || val < 1) return fail(`--${name} must be a whole number of at least 1, got "${flags[name]}"`, "BAD_ARG");
      ints[name] = val;
    }
    const opts: SearchOpts = {
      query: flags.query as string | undefined,
      remote: flags.remote as string | undefined,
      jobage: ints.jobage,
      page: ints.page ?? 1,
      limit: ints.limit,
      format: fmt as SearchOpts["format"],
    };
    return runSearch(opts);
  }

  if (cmd === "detail") {
    const id = (flags._ as string[])[1];
    if (!id) return fail("detail requires a posting <url>", "NO_ID");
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
