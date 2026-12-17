/** Opens Radar's window and closes the program when the window is closed. */
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { browser } from "./pdf";
import { busy, onQuit, onWindow, openPages, runningToken, sessionToken, startServer } from "./server";
import { checkClaude, whenConnected } from "./claude";
import { comparePostings, recheckOpen, locateMissing } from "./jobs";
import { runTriage, translateJobs } from "./triage";
import { keepSchedule, runAlerts } from "./job-alerts";
import { tidyDocuments } from "./application-docs";
import { runReminders, watchReminders } from "./reminders";
import { VERSION, checkUpdate, newer, update } from "./update";
import { COMPILED } from "./root";
import { letOthersComeToFront, sharpIcon } from "./winicon";
import { pruneTexts } from "./textcache";

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

/** The same data folder always gets the same port, so the window keeps its preferences and a second double click finds the first one. */
function portFor(dir: string): number {
  let h = 0;
  for (const c of dir.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 47300 + (h % 500);
}

let windowProc: ReturnType<typeof Bun.spawn> | null = null,
  windowPid = 0; // windowPid: the Edge that has the window, when Edge started itself again
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
function openWindow(url: string) {
  const exe = browser();
  if (exe) {
    const profile =
      process.platform === "win32" ? join(process.env.LOCALAPPDATA ?? homedir(), "Radar", "window") : join(homedir(), ".radar-window");
    const p = Bun.spawn(
      [
        exe,
        `--app=${url}`,
        `--user-data-dir=${profile}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-mode",
        "--disable-sync",
        "--disable-features=Translate",
        "--window-size=1440,920",
      ],
      { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    );
    if (!windowProc || (windowProc.exitCode !== null && !(windowPid && alive(windowPid)))) {
      windowProc = p;
      windowPid = 0;
    } // with a window already open, Edge hands the new one to the first process
  } else {
    Bun.spawn(
      process.platform === "darwin"
        ? ["open", url]
        : process.platform === "win32"
          ? ["rundll32", "url.dll,FileProtocolHandler", url]
          : ["xdg-open", url],
      { stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    );
  }
}

/** Headers to ask the Radar already running on this folder: its secret is in the data folder. */
const toRunning = () => ({ "x-radar": "1", "x-radar-token": runningToken() });
/** An older Radar is still running: it ends and this one takes its place. Null if it is busy. */
async function replace(url: string, port: number, version?: string) {
  if (version) {
    if (
      !(await fetch(url + "api/quit", { method: "POST", headers: toRunning() }).then(
        r => r.ok,
        () => false,
      ))
    )
      return null;
  } else if (process.platform === "win32")
    await Bun.spawn(
      [
        "powershell.exe",
        "-NoProfile",
        "-Command",
        `Get-NetTCPConnection -LocalPort ${port} -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }`,
      ],
      { windowsHide: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" },
    ).exited; // 1.5.1 and older cannot be asked
  else return null;
  for (let i = 0; i < 60; i++) {
    await Bun.sleep(250);
    try {
      const s = startServer(port);
      await Bun.sleep(700);
      return s;
    } catch {
      /* still closing */
    }
  }
  return null;
}
/** Ends with its window closed properly, so that the next one opens well. */
async function end() {
  if (windowProc && windowProc.exitCode === null && process.platform === "win32") {
    Bun.spawn(["taskkill", "/PID", String(windowProc.pid)], { windowsHide: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    await Promise.race([windowProc.exited, Bun.sleep(6000)]);
  } else if (windowPid && alive(windowPid) && process.platform === "win32") {
    Bun.spawn(["taskkill", "/PID", String(windowPid)], { windowsHide: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" });
    for (let i = 0; i < 24 && alive(windowPid); i++) await Bun.sleep(250);
  }
  process.exit(0);
}
/** Through PowerShell: Windows ends the programs this one starts itself when this one ends. */
function restart() {
  letOthersComeToFront();
  const args = process.argv
    .slice(2)
    .map(a => (/\s/.test(a) ? `"${a}"` : a))
    .join(" ");
  Bun.spawn(
    [
      "powershell.exe",
      "-NoProfile",
      "-Command",
      "if ($env:R_ARGS) { Start-Process $env:R_EXE -ArgumentList $env:R_ARGS } else { Start-Process $env:R_EXE }",
    ],
    {
      windowsHide: true,
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      env: { ...process.env, R_EXE: process.execPath, R_ARGS: args },
    },
  );
}

export async function launch(root: string) {
  mkdirSync(root, { recursive: true });
  if (process.argv.includes("--remind")) {
    await runReminders();
    process.exit(0);
  } // the scheduler, at the time of a reminder
  const port = Number(arg("--port")) || portFor(root),
    check = process.argv.includes("--check"),
    open = !check && !process.argv.includes("--no-open"); // --check: the scheduler looking for new postings
  const url = `http://127.0.0.1:${port}/`;
  let server: ReturnType<typeof startServer> | null = null;
  try {
    server = startServer(port);
  } catch {
    const other: any = await fetch(url + "api/ping", { signal: AbortSignal.timeout(2000) })
      .then(r => r.json())
      .catch(() => null);
    if (other?.app === "radar" && other.dir === root) {
      if (check) {
        await fetch(url + "api/alerts/run", { method: "POST", headers: toRunning() });
        process.exit(0);
      }
      if (!open) {
        console.log(`Radar: ${url}?t=${runningToken()}`);
        process.exit(0);
      }
      // The Radar that is already running opens the window: Windows closes a program's windows when that program ends, and this one ends now.
      letOthersComeToFront();
      if (newer(VERSION, other.version ?? "0")) server = await replace(url, port, other.version);
      if (
        !server &&
        (await fetch(url + "api/window", { method: "POST", headers: toRunning() }).then(
          r => r.ok,
          () => false,
        ))
      )
        process.exit(0);
    }
    if (!server)
      try {
        server = startServer(port);
      } catch {
        server = startServer(0);
      } // it was just closing
  }
  // the window's first address carries the key to this Radar's API
  const here = `http://127.0.0.1:${server.port}/?t=${sessionToken()}`;
  onWindow(() => openWindow(here));
  onQuit(end, restart);
  const signedIn = checkClaude();
  whenConnected(() => {
    translateJobs().catch(() => {});
    runTriage("fresh").catch(() => {});
  }); // judge what was found before they connected
  if (check) signedIn.then(() => runAlerts()).catch(() => {});
  else {
    if (COMPILED) runReminders().finally(watchReminders);
    tidyDocuments();
    keepSchedule().catch(() => {});
    setTimeout(checkUpdate, 8000);
    setInterval(checkUpdate, 12 * 3600e3);
  }
  if (open) openWindow(here);
  else {
    console.log(`Radar: ${here}`);
    if (!check && !process.argv.includes("--managed")) return;
  } // --managed: the Mac app shows the window
  setTimeout(() => {
    pruneTexts();
    return locateMissing()
      .then(() => comparePostings())
      .then(() => translateJobs())
      .then(() => recheckOpen())
      .catch(() => {});
  }, 4000);

  // Quit once the window is closed. A search already running is allowed to finish.
  let idle = 0;
  const started = Date.now();
  setInterval(() => {
    if (windowProc && COMPILED && process.platform === "win32" && (windowProc.exitCode === null || !windowPid || alive(windowPid)))
      windowPid = sharpIcon(windowProc.pid) || windowPid;
    const windowOpen = !!windowProc && (windowProc.exitCode === null || (!!windowPid && alive(windowPid)));
    idle = openPages() || busy() || windowOpen || Date.now() - started < 60000 ? 0 : idle + 1;
    if (idle >= (update.state === "ready" ? 1 : 5)) process.exit(0);
  }, 2000);
}
