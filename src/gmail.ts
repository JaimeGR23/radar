/** Gmail through the original repo's read-only tools: confirmation emails and sign-in codes for forms. */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root";
import { CODE_SCRIPT, DATA_DIR, HttpError, SETTINGS, normStatus, readJson, readTracker, rowKeys, spawnQuiet } from "./store";
import { markApplied } from "./apps";

/* ---------------- Gmail (read-only, through tools/radar/gmail.py and an existing local OAuth token) ---------------- */
// settings.gmailDir = a folder holding token_readonly.json / token_modify.json and a .venv with the Google libraries.
const GMAIL_PY = join(ROOT, "tools", "radar", "gmail.py");
function gmailDir(): string | null { const d = readJson<any>(SETTINGS, {}).gmailDir; return d && existsSync(String(d)) && existsSync(GMAIL_PY) ? String(d) : null; }
async function gmailPy(args: string[], stdin = ""): Promise<any> {
  const dir = gmailDir(); if (!dir) return { error: "no-gmail-dir" };
  const py = [join(dir, ".venv", "Scripts", "python.exe"), join(dir, ".venv", "bin", "python")].find(p => existsSync(p)) ?? (Bun.which("python") ?? "python");
  const proc = Bun.spawn([py, "-I", GMAIL_PY, ...args], { ...spawnQuiet, cwd: ROOT, stdin: "pipe", stdout: "pipe", stderr: "ignore", env: { ...process.env, RADAR_GMAIL_DIR: dir, PYTHONIOENCODING: "utf-8" } });
  (proc.stdin as any).write(stdin); (proc.stdin as any).end();
  const timer = setTimeout(() => { try { proc.kill(); } catch {} }, 60000);
  const out = await new Response(proc.stdout).text(); await proc.exited; clearTimeout(timer);
  try { return JSON.parse(out.trim().split("\n").pop() || "{}"); } catch { return { error: "gmail helper failed" }; }
}
/** Applications still "drafted" whose "application received" email has arrived get marked applied by themselves.
 * Throttled: at most once every 10 minutes unless forced. */
let gmailCheck: { at: number; result: any } = { at: 0, result: null };
export async function checkConfirmations(force = false): Promise<any> {
  if (!force && Date.now() - gmailCheck.at < 10 * 60000 && gmailCheck.result) return gmailCheck.result;
  gmailCheck.at = Date.now();
  const { rows } = readTracker(); const keys = rowKeys(rows);
  const apps = rows.map((r, i) => ({ r, key: keys[i] })).filter(x => normStatus(x.r.status) === "drafted")
    .map(({ r, key }) => { let host = ""; try { host = r.source ? new URL(r.source).hostname : ""; } catch {} if (/linkedin\.com$/.test(host)) host = "";
      return { key, company: r.company, role: r.role, host, since: r.date || "" }; });
  if (!apps.length) return (gmailCheck.result = { marked: [] });
  const res = await gmailPy(["confirmations", "--days", "21"], JSON.stringify(apps));
  if (res.error) return (gmailCheck.result = { error: res.error, marked: [] });
  // one email confirms one application: when it fits several (two roles at one company) keep only a clear winner on role words
  const byMsg = new Map<string, any[]>();
  for (const m of res.matches ?? []) { const id = `${m.from}|${m.subject}|${m.date}`; byMsg.set(id, [...(byMsg.get(id) ?? []), m]); }
  const marked: any[] = [];
  for (const list of byMsg.values()) {
    list.sort((a, b) => b.roleWords - a.roleWords);
    if (list.length > 1 && list[0].roleWords === list[1].roleWords) continue;
    const a = apps.find(x => x.key === list[0].key); if (!a) continue;
    try { markApplied(a.key, `email confirmation ${list[0].date}`); marked.push({ company: a.company, role: a.role, subject: list[0].subject }); } catch {}
  }
  return (gmailCheck.result = { marked });
}
/** The form a /fill-form run is working on: the only site whose login code it may ask for. */
let activeForm: { host: string; company: string; at: number; key: string } | null = null;
/** The run asks for the code with a small script Radar writes for each form: it holds a key that opens only
 *  /api/gmail/code, only for that form's site, for 3 hours (the run never sees Radar's own secret). */
const SCRIPT = join(ROOT, CODE_SCRIPT);
export { CODE_SCRIPT };
export const gmailReady = () => !!gmailDir();
export function noteActiveForm(message: string, port: number) {
  const m = /^\/fill-form\s+(https:\/\/\S+)/.exec(message); if (!m) return;
  try {
    const key = randomBytes(18).toString("hex");
    activeForm = { host: new URL(m[1]).hostname, company: (/--company\s+"([^"]*)"/.exec(message)?.[1] ?? ""), at: Date.now(), key };
    mkdirSync(join(DATA_DIR, "cache", "fill"), { recursive: true });
    writeFileSync(SCRIPT, `// Written by Radar for one form: prints the sign-in code or link the form's site emailed in the last 15 minutes.
try {
  const r = await fetch("http://127.0.0.1:${port}/api/gmail/code", { method: "POST", headers: { "content-type": "application/json", "x-radar": "1", "x-radar-form": "${key}" }, body: "{}" });
  console.log(JSON.stringify(await r.json()));
} catch (e) { console.log(JSON.stringify({ error: "Radar is not reachable: " + e })); }
`);
  } catch {}
}
export const formKeyOk = (k: string | null) => !!activeForm && !!k && k.length === activeForm.key.length && timingSafeEqual(Buffer.from(k), Buffer.from(activeForm.key));
export async function loginCode(): Promise<any> {
  if (!activeForm || Date.now() - activeForm.at > 3 * 3600e3) throw new HttpError(409, "No form is being filled right now");
  return gmailPy(["code", "--host", activeForm.host, "--company", activeForm.company, "--minutes", "15"]);
}
