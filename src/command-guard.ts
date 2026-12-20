/** The guard of the runs that may use the shell: preparing an application (LaTeX) and filling a form (agent-browser).
 *  Claude Code's allow rules match a command by its first words only ("Bash(lualatex:*)" also allows
 *  "lualatex --shell-escape", "Bash(cp:*)" also copies ~/.ssh into the data folder), and those runs read text written
 *  by strangers. So Claude Code asks this guard before every Bash call (a PreToolUse hook, see guardSettings) and the
 *  guard refuses what those runs never need. It only refuses: what it lets through still needs Claude Code's own rules.
 *  Kept free of other imports but web-guard.ts: it runs as its own short process (`Radar --guard <kind> --dir <folder>`). */
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve, sep } from "node:path";
import { type WebScope, webHook } from "./web-guard";

/** apply and fill use the shell; web (the interview preparation) only searches and reads the web. */
export type GuardKind = "apply" | "fill" | "web";
export type GuardCtx = { kind: GuardKind; root: string; cwd: string; codeScript?: string };

/* ---------------- reading a command line as the shell would ---------------- */
type Part = { words: string[] };
/** The simple commands of one Bash line, split on the shell's operators, with quotes removed. Null when the line uses
 *  anything whose result the guard cannot know beforehand: expansions ($VAR, $(...), backticks), redirections other
 *  than to the null device, subshells, here-documents, or an unclosed quote. */
export function parseCommand(line: string): Part[] | null {
  const parts: Part[] = [];
  let words: string[] = [],
    word = "",
    inWord = false,
    quote: "'" | '"' | null = null;
  const endWord = () => {
    if (inWord) words.push(word);
    word = "";
    inWord = false;
  };
  const endPart = () => {
    endWord();
    if (words.length) parts.push({ words });
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote === "'") {
      if (c === "'") quote = null;
      else word += c;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === "$" || c === "`")
        return null; // expanded inside double quotes too
      else if (c === "\\" && '"\\$`'.includes(line[i + 1] ?? "")) word += line[++i];
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
      continue;
    }
    if (c === "\\") {
      if (i + 1 < line.length) {
        word += line[++i];
        inWord = true;
      }
      continue;
    }
    if (c === "$" || c === "`" || c === "(" || c === ")" || c === "{" || c === "}") return null;
    if (c === ">" || c === "<") {
      // only "2>&1", ">/dev/null", "2>/dev/null" and ">nul": anything else writes or reads a file the guard does not check
      const m = c === ">" ? /^(>&[12]|>\s*\/dev\/null|>\s*nul\b)/i.exec(line.slice(i)) : null;
      if (!m || (inWord && !/^[12]$/.test(word))) return null;
      word = "";
      inWord = false;
      i += m[0].length - 1;
      continue;
    }
    if (c === ";" || c === "&" || c === "|" || c === "\n" || c === "\r") {
      endPart();
      if ((c === "&" || c === "|") && line[i + 1] === c) i++;
      continue;
    }
    if (c === " " || c === "\t") {
      endWord();
      continue;
    }
    word += c;
    inWord = true;
  }
  if (quote) return null;
  endPart();
  return parts;
}

/* ---------------- paths ---------------- */
const win = process.platform === "win32";
/** A path as Git Bash may write it ("/c/Users/x", "~/x") turned into this system's own. */
function osPath(p: string): string {
  if (p === "~" || p.startsWith("~/") || p.startsWith("~\\")) return homedir() + p.slice(1);
  const drive = /^\/([a-zA-Z])(\/.*)?$/.exec(p);
  if (win && drive) return `${drive[1]}:${drive[2] ?? "/"}`;
  return p;
}
/** A path with its links and Windows short names (C:\Users\JAIMEG~1) followed, also when the file does not exist yet:
 *  then its nearest existing folder is followed, so one folder always reads the same and a link cannot lead out. */
function real(p: string): string {
  try {
    return realpathSync.native(p);
  } catch {}
  const up = dirname(p);
  return up === p ? p : join(real(up), basename(p));
}
const norm = (p: string) => {
  const r = resolve(p);
  return win ? r.toLowerCase() : r;
};
/** Words the shell turns into other paths before the command sees them: globs (in some shells "cv/.*" also means "cv/.."), ~user, ~+, ~-. */
const EXPANDS = /[*?[\]]|^~(?![\\/]|$)/;
/** The absolute path a word means, from the folder the shell is in; "" when the guard cannot know it (never inside anything). */
export const absolute = (word: string, cwd: string) => {
  if (EXPANDS.test(word)) return "";
  const p = osPath(word);
  return real(isAbsolute(p) ? resolve(p) : resolve(osPath(cwd), p));
};
/** Is `path` the folder `dir` or inside it? */
export const within = (path: string, dir: string) => {
  if (!path) return false;
  const a = norm(path),
    b = norm(real(dir));
  return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep);
};
const inAny = (path: string, root: string, dirs: string[]) => dirs.some(d => within(path, resolve(root, d)));

/* ---------------- the commands each run needs ---------------- */
const LATEX = /^(lua|xe)latex(\.exe)?$/i;
/** The only options a document is compiled with: never --shell-escape, --enable-write18, --output-directory... */
const LATEX_OPTIONS = /^--?(interaction=(batchmode|nonstopmode|scrollmode|errorstopmode)|halt-on-error|file-line-error|synctex=-?\d+)$/;
const DOC_DIRS = ["cv", "cover_letters"],
  SOURCE_DIRS = ["cv", "cover_letters", "documents"];

function checkLatex(words: string[], ctx: GuardCtx, cwd: string): string | null {
  const files = words.slice(1).filter(w => !w.startsWith("-")),
    bad = words.slice(1).find(w => w.startsWith("-") && !LATEX_OPTIONS.test(w));
  if (bad) return `LaTeX option not allowed in Radar: ${bad}. Compile with -interaction=batchmode -halt-on-error <file>.tex only.`;
  if (files.length !== 1 || !/\.tex$/i.test(files[0])) return "Compile exactly one .tex file.";
  if (/^[\\&]|[{}%]/.test(files[0])) return "Name the .tex file only: no TeX code on the command line."; // TeX runs a first word that starts with \ as code
  if (!inAny(absolute(files[0], cwd), ctx.root, DOC_DIRS))
    return "Only documents in cv/ or cover_letters/ of the data folder are compiled.";
  return null;
}
function checkCp(words: string[], ctx: GuardCtx, cwd: string): string | null {
  const args = words.slice(1);
  if (args.some(a => a.startsWith("-")) || args.length !== 2) return "Copy one file to one file, with no options: cp <from> <to>.";
  const [from, to] = args.map(a => absolute(a, cwd));
  if (!inAny(from, ctx.root, SOURCE_DIRS)) return "Copy only from cv/, cover_letters/ or documents/ of the data folder.";
  if (!inAny(to, ctx.root, DOC_DIRS) || !/\.tex$/i.test(to)) return "Copy only to a .tex file in cv/ or cover_letters/ of the data folder.";
  return null;
}
function checkLook(words: string[], ctx: GuardCtx, cwd: string): string | null {
  const name = words[0].toLowerCase(),
    args = words.slice(1);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (name === "tail" && (a === "-n" || a === "-c")) {
      if (!/^\+?\d+$/.test(args[++i] ?? "")) return "tail -n takes a number.";
      continue;
    }
    if (a.startsWith("-")) {
      if (name === "ls" ? /^-[a-zA-Z1]+$/.test(a) : /^-(n|c)?\+?\d+$/.test(a)) continue;
      return `Option not allowed in Radar: ${a}`;
    }
    if (!within(absolute(a, cwd), ctx.root)) return `${name} only looks inside the data folder.`;
  }
  return null;
}

/** agent-browser: one session, Radar's own, and only what filling a form needs. Never another browser (--cdp,
 *  --auto-connect, a --profile of the person's own browser, with all their sign-ins), never JavaScript of its own
 *  (eval), cookies, storage, downloads or files written elsewhere, and only the person's prepared PDFs as uploads.
 *  The one profile allowed is Radar's own folder (browserProfile): it keeps only what the person signed into in
 *  Radar's window, so a site like LinkedIn asks once and not on every form (2026-12: Google sign-in refuses an
 *  automated browser, so a sign-in had to be typed again each time). */
export const browserProfile = (root: string) => join(root, "radar", "cache", "browser");
const BROWSER_GLOBAL = new Set(["--headed", "--json"]);
const BROWSER_OK = new Set([
  "open",
  "goto",
  "navigate",
  "snapshot",
  "click",
  "dblclick",
  "fill",
  "type",
  "press",
  "key",
  "keyboard",
  "hover",
  "focus",
  "select",
  "check",
  "uncheck",
  "scroll",
  "scrollintoview",
  "wait",
  "find",
  "get",
  "is",
  "back",
  "forward",
  "reload",
  "close",
  "tab",
  "screenshot",
  "upload",
  "drag",
  "mouse",
  "frame",
  "dialog",
  "tap",
]);
/** The only long options a form needs. agent-browser reads its global options anywhere in the line, and many of them
 *  open the door (--profile, --state, --restore, --init-script, --extension, --allow-file-access, --proxy, --headers,
 *  --screenshot-dir, --cdp, wait --fn...): anything not listed here is refused wherever it stands. */
const BROWSER_FLAGS = new Set([
  "--json",
  "--headed",
  "--bail",
  "--delta",
  "--interactive",
  "--compact",
  "--depth",
  "--selector",
  "--full",
  "--annotate",
  "--timeout",
  "--load",
  "--text",
  "--url",
  "--exact",
  "--name",
  "--all",
]);
function checkBrowserCommand(words: string[], ctx: GuardCtx, cwd: string, inBatch: boolean): string | null {
  const [cmd, ...args] = words,
    name = String(cmd ?? "").toLowerCase();
  const flag = args.find(a => (a.startsWith("--") ? !BROWSER_FLAGS.has(a.split("=")[0].toLowerCase()) : a === "-p"));
  if (flag) return `agent-browser option not allowed in Radar: ${flag.split("=")[0]}`;
  if (name === "batch" && !inBatch) {
    for (const a of args) {
      if (a === "--bail") continue;
      const inner = parseCommand(a);
      if (!inner || inner.length !== 1) return "Each batch step must be one plain command.";
      const why = checkBrowserCommand(inner[0].words, ctx, cwd, true);
      if (why) return why;
    }
    return null;
  }
  if (!BROWSER_OK.has(name)) return `agent-browser ${name || "(nothing)"} is not used to fill a form in Radar.`;
  if (["open", "goto", "navigate"].includes(name)) {
    const url = args.find(a => !a.startsWith("-"));
    if (!/^https:\/\//i.test(url ?? "")) return "Open only https pages.";
  }
  if (name === "tab" && args.some(a => /:/.test(a) && !/^https:\/\//i.test(a))) return "Open only https pages.";
  if (name === "upload") {
    const files = args.slice(1).filter(a => !a.startsWith("-"));
    if (!files.length) return "Upload names the file.";
    for (const f of files)
      if (!/\.pdf$/i.test(f) || !inAny(absolute(f, cwd), ctx.root, ["cv", "cover_letters", "documents/applications"]))
        return "Upload only the prepared PDFs (cv/, cover_letters/ or documents/applications/ of the data folder).";
  }
  if (name === "screenshot")
    for (const a of args)
      if (!a.startsWith("-") && !a.startsWith("@") && /[\\/.]/.test(a) && !within(absolute(a, cwd), resolve(ctx.root, "radar", "cache")))
        return "Screenshots stay in radar/cache of the data folder (or give no path).";
  return null;
}
function checkBrowser(words: string[], ctx: GuardCtx, cwd: string): string | null {
  let i = 1,
    session = "";
  for (; i < words.length && words[i].startsWith("-"); i++) {
    const w = words[i];
    if (w === "--session") {
      session = words[++i] ?? "";
      continue;
    }
    if (w.startsWith("--session=")) {
      session = w.slice(10);
      continue;
    }
    if (w === "--profile" || w.startsWith("--profile=")) {
      const p = w === "--profile" ? (words[++i] ?? "") : w.slice(10),
        at = absolute(p, cwd);
      if (!at || norm(at) !== norm(real(browserProfile(ctx.root))))
        return `The only browser profile is Radar's own: --profile "${browserProfile(ctx.root).replace(/\\/g, "/")}".`;
      continue;
    }
    if (!BROWSER_GLOBAL.has(w)) return `agent-browser option not allowed in Radar: ${w}`;
  }
  if (session !== "apply") return "Use Radar's browser session: agent-browser --session apply <command>.";
  return checkBrowserCommand(words.slice(i), ctx, cwd, false);
}

/** The only commands each run needs. Anything else is refused: a wrapper Claude Code's rules look past ("timeout 30
 *  lualatex --shell-escape" matches "Bash(lualatex:*)"; also time, nice, stdbuf, builtin, noglob), a variable in front
 *  (NODE_ENV=x lualatex ...), a shell, another program. */
const NEEDS: Record<GuardKind, string[]> = {
  apply: ["cd", "lualatex", "xelatex", "cp", "ls", "tail"],
  fill: ["cd", "agent-browser", "node"],
  web: [],
};

/** Why this Bash command is refused, or null to leave it to Claude Code's own permission rules. */
export function checkCommand(line: string, ctx: GuardCtx): string | null {
  const parts = parseCommand(String(line ?? ""));
  if (!parts) return "Radar runs plain commands only: no $variables, $(...), backticks, subshells or redirections to files.";
  let cwd = ctx.cwd;
  for (const { words } of parts) {
    if (/[\\/]/.test(words[0])) return "Call the command by its name, not by a path.";
    const name = words[0].toLowerCase().replace(/\.exe$/, "");
    if (!NEEDS[ctx.kind].includes(name))
      return NEEDS[ctx.kind].length
        ? `${words[0]} is not used in this Radar run (only ${NEEDS[ctx.kind].join(", ")}).`
        : "This Radar run uses no commands.";
    if (name === "cd") {
      const to = words[1];
      if (!to || words.length > 2 || to.startsWith("-")) return "cd takes one folder of the data folder.";
      const at = absolute(to, cwd);
      if (!within(at, ctx.root)) return "Stay inside the data folder.";
      cwd = at;
      continue;
    }
    let why: string | null = null;
    if (LATEX.test(name)) why = checkLatex(words, ctx, cwd);
    else if (name === "cp") why = checkCp(words, ctx, cwd);
    else if (name === "ls" || name === "tail") why = checkLook(words, ctx, cwd);
    else if (name === "agent-browser") why = checkBrowser(words, ctx, cwd);
    else if (name === "node") {
      const s = words.length === 2 && ctx.codeScript ? absolute(words[1], cwd) : "";
      why = s && norm(s) === norm(absolute(ctx.codeScript!, ctx.root)) ? null : "node runs only Radar's sign-in code script.";
    }
    if (why) return why;
  }
  return null;
}

/* ---------------- as Claude Code's hook ---------------- */
/** The settings that put the guard in front of every Bash call of a run and, with `web`, of every WebFetch (web-guard.ts),
 *  and after every WebSearch, to record what it found. Given with --settings: the run loads no settings file of the folder
 *  or of the user. The hook runs Radar itself; exec form, so no path needs quoting. onFailure "block": a guard that
 *  cannot start or times out stops the call instead of letting it through. */
export function guardSettings(kind: GuardKind, self: string[], root: string, web?: WebScope): string {
  const args = [
    ...self.slice(1),
    "--guard",
    kind,
    "--dir",
    root,
    ...(web?.company ? ["--company", web.company] : []),
    ...(web?.posting ? ["--posting", web.posting] : []),
  ];
  const hook = { type: "command", command: self[0], args, timeout: 30 };
  const before = [kind === "web" ? "" : "Bash", web ? "WebFetch" : ""].filter(Boolean).join("|");
  return JSON.stringify({
    hooks: {
      PreToolUse: [{ matcher: before, hooks: [{ ...hook, onFailure: "block" }] }],
      ...(web ? { PostToolUse: [{ matcher: "WebSearch|WebFetch", hooks: [hook] }] } : {}),
    },
    permissions: { blockWritesOutsideWorkingDirectories: true },
  });
}
/** `Radar --guard <kind> --dir <folder> [--company <name>] [--posting <url>]`: reads the hook's JSON on stdin and answers
 *  deny with the reason, or nothing. A guard that cannot read its input refuses: a broken guard must not open the door. */
export async function runGuard(argv: string[], input: string): Promise<string> {
  const at = (f: string) => {
    const i = argv.indexOf(f);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const named = at("--guard"),
    kind: GuardKind = named === "fill" || named === "web" ? named : "apply",
    root = at("--dir") ?? "";
  const deny = (reason: string) =>
    JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } });
  let ev: any;
  try {
    ev = JSON.parse(input);
  } catch {
    return deny("Radar's guard could not read the command.");
  }
  if (ev?.tool_name === "WebFetch" || ev?.tool_name === "WebSearch")
    return webHook(ev, { company: at("--company"), posting: at("--posting") }, deny);
  if (ev?.tool_name !== "Bash") return "";
  if (!root) return deny("Radar's guard does not know the data folder.");
  const why = checkCommand(String(ev.tool_input?.command ?? ""), {
    kind,
    root,
    cwd: String(ev.cwd || root),
    codeScript: "radar/cache/fill/code.mjs",
  });
  return why ? deny(why) : "";
}
