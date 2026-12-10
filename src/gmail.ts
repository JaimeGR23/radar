/** Gmail through the original repo's read-only tools: confirmation emails and sign-in codes for forms. */
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root";
import { HttpError, SETTINGS, normStatus, readJson, readTracker, rowKeys } from "./store";
import { spawnQuiet } from "./jobs";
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
let activeForm: { host: string; company: string; at: number } | null = null;
export function noteActiveForm(message: string) {
  const m = /^\/fill-form\s+(https:\/\/\S+)/.exec(message); if (!m) return;
  try { activeForm = { host: new URL(m[1]).hostname, company: (/--company\s+"([^"]*)"/.exec(message)?.[1] ?? ""), at: Date.now() }; } catch {}
}
export async function loginCode(): Promise<any> {
  if (!activeForm || Date.now() - activeForm.at > 3 * 3600e3) throw new HttpError(409, "No form is being filled right now");
  return gmailPy(["code", "--host", activeForm.host, "--company", activeForm.company, "--minutes", "15"]);
}
