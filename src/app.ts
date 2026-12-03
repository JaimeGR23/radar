/** Opens Radar's window and closes the program when the window is closed. */
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { busy, checkClaude, locateMissing, openPages, startServer } from "./server";
import { COMPILED } from "./root";
import { sharpIcon } from "./winicon";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : undefined; };

/** The same data folder always gets the same port, so the window keeps its preferences and a second double click finds the first one. */
function portFor(dir: string): number {
  let h = 0; for (const c of dir.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 47300 + (h % 500);
}

function browser(): string | null {
  const env = process.env;
  const list = process.platform === "win32"
    ? [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean).flatMap(b => [join(b!, "Microsoft/Edge/Application/msedge.exe"), join(b!, "Google/Chrome/Application/chrome.exe")])
    : process.platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
      : ["google-chrome", "microsoft-edge", "chromium"].map(n => Bun.which(n) ?? "").filter(Boolean);
  return list.find(p => existsSync(p)) ?? null;
}

let windowProc: ReturnType<typeof Bun.spawn> | null = null;
function openWindow(url: string) {
  const exe = browser();
  if (exe) {
    const profile = process.platform === "win32" ? join(process.env.LOCALAPPDATA ?? homedir(), "Radar", "window") : join(homedir(), ".radar-window");
    windowProc = Bun.spawn([exe, `--app=${url}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-sync", "--window-size=1440,920"], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  } else {
    Bun.spawn(process.platform === "darwin" ? ["open", url] : process.platform === "win32" ? ["rundll32", "url.dll,FileProtocolHandler", url] : ["xdg-open", url], { stdin: "ignore", stdout: "ignore", stderr: "ignore" });
  }
}

export async function launch(root: string) {
  mkdirSync(root, { recursive: true });
  const port = Number(arg("--port")) || portFor(root), open = !process.argv.includes("--no-open");
  const url = `http://127.0.0.1:${port}/`;
  let server: ReturnType<typeof startServer>;
  try { server = startServer(port); }
  catch {
    const other: any = await fetch(url + "api/ping", { signal: AbortSignal.timeout(2000) }).then(r => r.json()).catch(() => null);
    if (other?.app === "radar" && other.dir === root) { if (open) openWindow(url); else console.log(`Radar: ${url}`); await Bun.sleep(1500); process.exit(0); } // already open: just another window
    server = startServer(0);
  }
  checkClaude();
  if (open) openWindow(`http://127.0.0.1:${server.port}/`);
  else { console.log(`Radar: http://127.0.0.1:${server.port}/`); if (!process.argv.includes("--managed")) return; } // --managed: the Mac app shows the window
  setTimeout(() => locateMissing().catch(() => {}), 4000);

  // Quit once the window is closed. A search already running is allowed to finish.
  let idle = 0; const started = Date.now();
  setInterval(() => {
    const windowOpen = !!windowProc && windowProc.exitCode === null;
    if (windowOpen && COMPILED && process.platform === "win32") sharpIcon(windowProc!.pid);
    idle = openPages() || busy() || windowOpen || Date.now() - started < 60000 ? 0 : idle + 1;
    if (idle >= 5) process.exit(0);
  }, 2000);
}
