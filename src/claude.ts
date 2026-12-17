/** Claude Code on this computer: finding it, installing and signing in, and one-shot questions with a JSON answer. */
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { HttpError, spawnQuiet } from "./store";
import { ROOT, SELF } from "./root";
import { guardSettings } from "./command-guard";
import type { WebScope } from "./web-guard";
import { addCost } from "./costs";

/** The environment for one question to Claude Code. Claude Code keeps everything it sends in Anthropic's prompt cache
 *  for an hour, and writing there costs twice the normal price: worth it when the next call reads it back (a chat, a
 *  task with tools, which reads its own conversation again at every step), a waste for one question whose text never
 *  comes back (a batch of postings or emails). Measured 2026-12-11, the same 14,000-token question: $0.0028 cached,
 *  $0.0014 not, the same answer. So a question without tools goes without the cache, unless the same long instructions
 *  come back within the hour (`reuse`: a practice interview sends them again with every answer, where reading them back
 *  costs a tenth). */
export const claudeEnv = (tools: readonly string[] = [], reuse = false): Record<string, string | undefined> => ({
  ...process.env,
  ...(tools.length || reuse ? {} : { DISABLE_PROMPT_CACHING: "1" }),
});
/** Instructions travel in a file: Windows allows 32,000 characters in a command, and a long profile does not fit. Whoever makes it deletes it. */
export function promptFile(text: string): string {
  const f = join(tmpdir(), `radar-${crypto.randomUUID()}.txt`);
  writeFileSync(f, text, { mode: 0o600 });
  return f;
}

/* ---------------- chat: Claude Code headless ---------------- */
/** The command that runs Claude Code. On Windows, npm installs a `claude.cmd`
 * shim that Bun.spawn cannot execute directly (and routing a long multi-line
 * system prompt through cmd.exe quoting is unsafe), so follow the shim to the
 * real binary or script it calls. */
function resolveClaude(): string[] | null {
  const bin = process.platform === "win32" ? "claude.exe" : "claude";
  const found =
    Bun.which("claude") ??
    [join(homedir(), ".local", "bin", bin), "/opt/homebrew/bin/claude", "/usr/local/bin/claude"].find(p => existsSync(p));
  if (!found) return null;
  if (process.platform === "win32" && /\.(cmd|bat)$/i.test(found)) {
    try {
      const shim = readFileSync(found, "utf8");
      const m = /"%(?:dp0|~dp0)%\\?([^"%]+?\.(exe|js|cjs|mjs))"/i.exec(shim);
      if (m) {
        const target = join(found, "..", m[1].replace(/\\/g, "/"));
        if (existsSync(target)) return m[2].toLowerCase() === "exe" ? [target] : [Bun.which("node") ?? "node", target];
      }
    } catch {}
  }
  return [found];
}
// A program opened from the Mac Finder gets a bare PATH: add the usual places so Claude Code finds what it needs.
if (process.platform !== "win32")
  process.env.PATH = [process.env.PATH, join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"].filter(Boolean).join(":");
let CLAUDE_CMD = resolveClaude();
/** Radar never sees a password, code or token: it starts the official, unmodified Claude Code, which signs the person
 * in on Anthropic's own page and keeps the session itself. Radar only asks it "is somebody signed in?". */
export let connect: { state: "checking" | "missing" | "installing" | "out" | "login" | "ready"; error?: string } = {
  state: CLAUDE_CMD ? "checking" : "missing",
};
export const claudeReady = () => !!CLAUDE_CMD && (connect.state === "ready" || connect.state === "checking");
export const claudeCmd = (): string[] => {
  if (!CLAUDE_CMD || (connect.state !== "ready" && connect.state !== "checking")) throw new HttpError(409, "Claude is not connected");
  return CLAUDE_CMD;
};
export async function quiet(cmd: string[], ms: number): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(cmd, { ...spawnQuiet, cwd: homedir(), stdin: "ignore", stdout: "pipe", stderr: "pipe", env: { ...process.env } });
  const timer = setTimeout(() => {
    try {
      proc.kill();
    } catch {}
  }, ms);
  const [a, b] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  const code = await proc.exited;
  clearTimeout(timer);
  return { code, out: (a + "\n" + b).trim() };
}
export async function checkClaude(error?: string) {
  CLAUDE_CMD ??= resolveClaude();
  if (!CLAUDE_CMD) {
    connect = { state: "missing", error };
    return;
  }
  const r = await quiet([...CLAUDE_CMD, "auth", "status"], 30000).catch(() => ({ code: 1, out: "" }));
  connect = r.code === 0 ? { state: "ready" } : { state: "out", error };
}
/** The oldest Claude Code the application and form runs may use: their guard is a hook in the exec form (`args`) that
 *  blocks when it fails (`onFailure`), checked end to end on 2.1.325 (2026 audit). An older one could skip the guard. */
export const GUARD_CLAUDE = "2.1.325";
export const versionAtLeast = (have: string, need: string) => {
  const a = /(\d+)\.(\d+)\.(\d+)/.exec(have)?.slice(1).map(Number),
    b = need.split(".").map(Number);
  return !!a && (a[0] - b[0] || a[1] - b[1] || a[2] - b[2]) >= 0;
};
let guardOk = false;
/** null when this computer's Claude Code is new enough for a run with the guard, else the version it has ("" unknown). */
export async function claudeTooOld(): Promise<string | null> {
  if (guardOk) return null; // it only ever updates forward
  let cmd: string[];
  try {
    cmd = claudeCmd();
  } catch {
    return null;
  } // not connected: the run itself says so
  const out = (await quiet([...cmd, "--version"], 30000).catch(() => ({ code: 1, out: "" }))).out;
  if (versionAtLeast(out, GUARD_CLAUDE)) {
    guardOk = true;
    return null;
  }
  return /\d+\.\d+\.\d+/.exec(out)?.[0] ?? "";
}
let loginProc: ReturnType<typeof Bun.spawn> | null = null;
/** What runs once the person has signed in to Claude from Radar (app.ts: judge what was found before they connected). */
const connected: (() => void)[] = [];
export const whenConnected = (f: () => void) => {
  connected.push(f);
};
/** Install the official Claude Code if needed, then open its sign-in page in the browser. */
export function connectClaude(body: any) {
  if (connect.state === "installing") return;
  const how = body.console ? ["--console"] : [];
  try {
    loginProc?.kill();
  } catch {}
  loginProc = null;
  (async () => {
    if (!CLAUDE_CMD) {
      connect = { state: "installing" };
      const r = await quiet(
        process.platform === "win32"
          ? ["powershell.exe", "-NoProfile", "-Command", "irm https://claude.ai/install.ps1 | iex"]
          : ["/bin/bash", "-c", "curl -fsSL https://claude.ai/install.sh | bash"],
        10 * 60000,
      );
      CLAUDE_CMD = resolveClaude();
      if (!CLAUDE_CMD) {
        connect = { state: "missing", error: r.out.slice(-300) || `exit ${r.code}` };
        return;
      }
      await checkClaude();
      if (connect.state === "ready") return;
    }
    connect = { state: "login" };
    if (body.terminal) {
      // plan B: the same official sign-in in a normal terminal window
      const line = [...CLAUDE_CMD!, "auth", "login", ...how];
      if (process.platform === "win32") Bun.spawn(["cmd.exe", "/c", "start", "Conectar Claude", ...line], { windowsHide: true });
      else if (process.platform === "darwin")
        Bun.spawn([
          "osascript",
          "-e",
          `tell application "Terminal" to do script ${JSON.stringify(line.map(x => `'${x}'`).join(" "))}`,
          "-e",
          'tell application "Terminal" to activate',
        ]);
      for (let i = 0; i < 100 && connect.state === "login"; i++) {
        await Bun.sleep(3000);
        if ((await quiet([...CLAUDE_CMD!, "auth", "status"], 30000)).code === 0) break;
      }
    } else {
      const proc = (loginProc = Bun.spawn([...CLAUDE_CMD!, "auth", "login", ...how], {
        ...spawnQuiet,
        cwd: homedir(),
        stdin: "pipe",
        stdout: "ignore",
        stderr: "ignore",
        env: { ...process.env },
      }));
      const timer = setTimeout(() => {
        try {
          proc.kill();
        } catch {}
      }, 10 * 60000);
      await proc.exited;
      clearTimeout(timer);
      if (loginProc !== proc) return; // started again meanwhile
      loginProc = null;
    }
    await checkClaude();
    if (connect.state === "ready") for (const f of connected) f();
  })().catch(e => {
    connect = { state: CLAUDE_CMD ? "out" : "missing", error: String(e?.message ?? e).slice(0, 300) };
  });
}
/** "Current session: 75% used · resets Dec 4, 11:10pm (Europe/Berlin)": the lines Claude Code shows for /usage, with the time of this computer. */
export function readUsage(text: string, now = new Date()): { week: boolean; used: number; resets: string | null }[] {
  return [
    ...text.matchAll(
      /^Current (session|week)( \(all models\))?: (\d+)% used(?: · resets (?:([A-Z][a-z]{2}) (\d+),? (?:at )?)?(\d+)(?::(\d+))?(am|pm))?/gm,
    ),
  ].map(([, kind, , used, month, day, hour, min, half]) => {
    let at: Date | null = null;
    if (hour) {
      at = new Date(now);
      at.setHours((Number(hour) % 12) + (half === "pm" ? 12 : 0), Number(min ?? 0), 0, 0);
      if (month) {
        at.setMonth("JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(month) / 3, Number(day));
        if (+at < +now - 864e5) at.setFullYear(at.getFullYear() + 1);
      } else if (at < now) at.setDate(at.getDate() + 1);
    }
    return { week: kind === "week", used: Math.min(100, Number(used)), resets: at?.toISOString() ?? null };
  });
}
let usage: { at: number; list: ReturnType<typeof readUsage> } = { at: 0, list: [] };
export async function claudeUsage() {
  if (!claudeReady() || Date.now() - usage.at < 45000) return usage.list;
  usage.at = Date.now();
  const proc = Bun.spawn(
      [
        ...claudeCmd(),
        "-p",
        "/usage",
        "--output-format",
        "json",
        "--strict-mcp-config",
        "--setting-sources",
        "",
        "--no-session-persistence",
      ],
      { ...spawnQuiet, cwd: tmpdir(), stdin: "ignore", stdout: "pipe", stderr: "ignore" },
    ),
    timer = setTimeout(() => proc.kill(), 20000);
  try {
    const a = JSON.parse(await new Response(proc.stdout).text());
    if (a.local_command === "usage" || !a.total_cost_usd) usage.list = readUsage(String(a.result));
  } catch {
    /* an older Claude Code does not say it */
  } finally {
    clearTimeout(timer);
  }
  return usage.list;
}
type Ask = { ms?: number; reuse?: boolean; web?: WebScope }; // ms: how long it may take (research on the web takes minutes); reuse: see claudeEnv; web: what WebFetch may open besides search results (web-guard.ts)
/** One question to Claude, with a JSON object as the answer. A failure that came quickly is tried once more. */
export async function askObject(system: string, prompt: string, tools: string[] = [], schema?: object, o: Ask = {}): Promise<any> {
  const t = Date.now();
  try {
    return await askOnce(system, prompt, tools, schema, o);
  } catch (e: any) {
    console.error("Claude:", e?.message);
    if (Date.now() - t > 90000) throw e;
    return askOnce(system, prompt, tools, schema, { ...o, ms: o.ms ?? 140000 });
  }
}
/** Tools that open files: they may read only the data folder (granting them by name would open every file of the computer, 2026-12-14). */
const FILE_TOOLS = ["Read", "Grep", "Glob", "Edit", "Write"];
/** Flags for a question that runs once: Claude Code keeps no copy of it on disk (until 1.30 every one was kept in
 *  ~/.claude/projects, 46 MB of postings and profile in two weeks), its file tools see only the data folder and
 *  WebFetch opens only what web-guard.ts lets through. */
export function onceFlags(tools: readonly string[], dir: string, scope: WebScope = {}, self = SELF): string[] {
  const web = tools.filter(t => !FILE_TOOLS.includes(t));
  return [
    "--tools",
    tools.join(","),
    ...(web.length ? ["--allowedTools", web.join(",")] : []),
    ...(web.length < tools.length ? ["--add-dir", dir] : []),
    "--no-session-persistence",
    ...(tools.includes("WebFetch") ? ["--settings", guardSettings("web", self, dir, scope)] : []),
  ];
}
/** The folder a one-off question runs in: an empty one of its own. Claude Code's file tools may read the folder they
 *  run in without asking, and the system's temporary folder holds other programs' files (2026 audit). */
export const askFolder = () => mkdtempSync(join(tmpdir(), "radar-ask-"));
async function askOnce(
  system: string,
  prompt: string,
  tools: string[],
  schema: object | undefined,
  { ms = 235000, reuse = false, web }: Ask,
): Promise<any> {
  const base = claudeCmd(),
    file = promptFile(system),
    cwd = askFolder();
  const proc = Bun.spawn(
    [
      ...base,
      "-p",
      "--output-format",
      "json",
      ...onceFlags(tools, ROOT, web),
      "--strict-mcp-config",
      "--disable-slash-commands",
      "--system-prompt-file",
      file,
      "--setting-sources",
      "",
      ...(schema ? ["--json-schema", JSON.stringify(schema)] : []),
    ],
    { ...spawnQuiet, cwd, stdin: "pipe", stdout: "pipe", stderr: "pipe", env: claudeEnv(tools, reuse) },
  );
  (proc.stdin as any).write(prompt);
  (proc.stdin as any).end();
  asking++;
  const timer = setTimeout(() => proc.kill(), ms);
  try {
    const [out, err] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
    await proc.exited;
    let res: any;
    try {
      res = JSON.parse(out);
    } catch {
      throw new HttpError(502, `Claude did not answer. ${err.slice(-200)}`);
    }
    addCost(res.total_cost_usd);
    if (res.is_error) throw new HttpError(502, String(res.result ?? "Claude could not answer").slice(0, 300));
    if (res.structured_output) return res.structured_output;
    const text = String(res.result ?? "");
    try {
      return JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    } catch {
      throw new HttpError(502, "Claude's answer was not complete. Try again.");
    }
  } finally {
    clearTimeout(timer);
    rmSync(file, { force: true });
    rmSync(cwd, { recursive: true, force: true });
    asking--;
  }
}
export let asking = 0;
