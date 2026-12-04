/** Opens Radar's window and closes the program when the window is closed. */
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { browser } from "./pdf";
import { busy, checkClaude, comparePostings, translateJobs, keepSchedule, locateMissing, onWindow, openPages, runAlerts, startServer, tidyDocuments } from "./server";
import { runReminders, watchReminders } from "./reminders";
import { checkUpdate } from "./update";
import { COMPILED } from "./root";
import { letOthersComeToFront, sharpIcon } from "./winicon";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };

/** The same data folder always gets the same port, so the window keeps its preferences and a second double click finds the first one. */
function portFor(dir: string): number {
  let h = 0; for (const c of dir.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 47300 + (h % 500);
}

let windowProc: ReturnType<typeof Bun.spawn> | null = null;
function openWindow(url: string) {
  const exe = browser();
  if (exe) {
    const profile = process.platform === "win32" ? join(process.env.LOCALAPPDATA ?? homedir(), "Radar", "window") : join(homedir(), ".radar-window");
    const p = Bun.spawn([exe, `--app=${url}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-sync", "--disable-features=Translate", "--window-size=1440,920"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    if (!windowProc || windowProc.exitCode !== null) windowProc = p; // with a window already open, Edge hands the new one to the first process
  } else {
    Bun.spawn(process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  }
}

export async function launch(root: string) {
  mkdirSync(root, { recursive: true });
  if (process.argv.includes("--remind")) { await runReminders(); process.exit(0); } // the scheduler, at the time of a reminder
  const port = Number(arg("--port")) || portFor(root), check = process.argv.includes("--check"), open = !check && !process.argv.includes("--no-open"); // --check: the scheduler looking for new postings
  const url = `http://127.0.0.1:${port}/`;
  let server: ReturnType<typeof startServer>;
  try { server = startServer(port); }
  catch {
    const other: any = await fetch(url + "api/ping", { signal: AbortSignal.timeout(2000) }).then(r => r.json()).catch(() => null);
    if (other?.app === "radar" && other.dir === root) { if (check) { await fetch(url + "api/alerts/run", { method: "POST", headers: { "x-radar": "1" } }); process.exit(0); } 
      if (!open) { console.log(`Radar: ${url}`); process.exit(0); }
      // The Radar that is already running opens the window: Windows closes a program's windows when that program ends, and this one ends now.
      letOthersComeToFront();
      if (await fetch(url + "api/window", { method: "POST", headers: { "x-radar": "1" } }).then(r => r.ok, () => false)) process.exit(0);
    }
    try { server = startServer(port); } catch { server = startServer(0); } // it was just closing
  }
  onWindow(() => openWindow(`http://127.0.0.1:${server.port}/`));
  const signedIn = checkClaude();
  if (check) signedIn.then(() => runAlerts()).catch(() => {});
  else { if (COMPILED) runReminders().finally(watchReminders); tidyDocuments(); keepSchedule().catch(() => {}); setTimeout(checkUpdate, 8000); setInterval(checkUpdate, 12 * 3600e3); }
  if (open) openWindow(`http://127.0.0.1:${server.port}/`);
  else { console.log(`Radar: http://127.0.0.1:${server.port}/`); if (!check && !process.argv.includes("--managed")) return; } // --managed: the Mac app shows the window
  setTimeout(() => locateMissing().then(() => comparePostings()).then(() => translateJobs()).catch(() => {}), 4000);

  // Quit once the window is closed. A search already running is allowed to finish.
  let idle = 0; const started = Date.now();
  setInterval(() => {
    const windowOpen = !!windowProc && windowProc.exitCode === null;
    if (windowOpen && COMPILED && process.platform === "win32") sharpIcon(windowProc!.pid);
    idle = openPages() || busy() || windowOpen || Date.now() - started < 60000 ? 0 : idle + 1;
    if (idle >= 5) process.exit(0);
  }, 2000);
}
