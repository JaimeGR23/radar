/** New-posting alerts: the system's own scheduler starts Radar, which searches, shows a notification and can email the person. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { connect } from "node:tls";
import ICON from "../assets/radar.ico" with { type: "file" };
import { ROOT, SELF } from "./root";

const id = new Bun.CryptoHasher("sha1").update(ROOT.toLowerCase()).digest("hex").slice(0, 8); // one task per data folder
const TASK = `Radar ${id}`,
  AGENT = `io.github.jaimegr23.radar.${id}`;
async function run(cmd: string[], env: Record<string, string> = {}): Promise<void> {
  const p = Bun.spawn(cmd, { windowsHide: true, stdin: "ignore", stdout: "ignore", stderr: "pipe", env: { ...process.env, ...env } });
  const err = await new Response(p.stderr).text();
  if (await p.exited) throw new Error(err.trim().slice(0, 300) || "The system refused");
}
const ps = (script: string, env?: Record<string, string>) =>
  run(["powershell.exe", "-NoProfile", "-Command", `$ErrorActionPreference='Stop'; ${script}`], env);
const q = (s: string) => `'${s.replace(/'/g, "''")}'`,
  xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** `every` hours, counted from `at` ("09:00"). Longer than a day: the task runs daily and Radar skips the days in between. */
export function times(every: number, at: string): string[] {
  const [h, m] = at.split(":").map(Number),
    n = every >= 24 ? 1 : Math.round(24 / every);
  return Array.from({ length: n }, (_, i) => `${String((h + i * every) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
}
/** One scheduled task of the system: `win` are PowerShell triggers, `mac` the same times for launchd. */
async function register(suffix: string, flag: string, win: string[], mac: Record<string, number>[]) {
  const args = [...SELF.slice(1), flag, "--dir", ROOT];
  if (process.platform === "win32")
    return ps(
      `$a=New-ScheduledTaskAction -Execute ${q(SELF[0])} -Argument ${q(args.map(a => (/\s/.test(a) ? `"${a}"` : a)).join(" "))}; ` +
        `$s=New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1); ` +
        `Register-ScheduledTask -TaskName ${q(TASK + suffix)} -Action $a -Settings $s -Force -Trigger @(${win.join(",")})`,
    );
  if (process.platform !== "darwin") throw new Error("Alerts work on Windows and Mac");
  const dir = join(homedir(), "Library/LaunchAgents"),
    name = AGENT + suffix.trim().replace(/^(?=.)/, "."),
    file = join(dir, `${name}.plist`);
  mkdirSync(dir, { recursive: true });
  await unregister(suffix);
  writeFileSync(
    file,
    `<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>${name}</string>` +
      `<key>ProgramArguments</key><array>${[SELF[0], ...args].map(a => `<string>${xml(a)}</string>`).join("")}</array><key>StartCalendarInterval</key><array>${mac
        .map(
          t =>
            `<dict>${Object.entries(t)
              .map(([k, v]) => `<key>${k}</key><integer>${v}</integer>`)
              .join("")}</dict>`,
        )
        .join("")}</array></dict></plist>`,
  );
  await run(["launchctl", "bootstrap", `gui/${userInfo().uid}`, file]);
}
async function unregister(suffix: string) {
  if (process.platform === "win32")
    return ps(`Get-ScheduledTask -TaskName ${q(TASK + suffix)} -ErrorAction SilentlyContinue | Unregister-ScheduledTask -Confirm:$false`);
  const name = AGENT + suffix.trim().replace(/^(?=.)/, "."),
    file = join(homedir(), "Library/LaunchAgents", `${name}.plist`);
  if (existsSync(file)) {
    await run(["launchctl", "bootout", `gui/${userInfo().uid}/${name}`]).catch(() => {});
    await Bun.file(file).delete();
  }
}
export const schedule = (every: number, at: string) => {
  const when = times(every, at);
  return register(
    "",
    "--check",
    when.map(t => `(New-ScheduledTaskTrigger -Daily -At ${q(t)})`),
    when.map(t => ({ Hour: +t.slice(0, 2), Minute: +t.slice(3) })),
  );
};
export const unschedule = () => unregister("");
/** Exact moments, once each: interview reminders. */
export function scheduleAt(when: Date[]) {
  const two = (n: number) => String(n).padStart(2, "0");
  return when.length
    ? register(
        " reminders",
        "--remind",
        when.map(
          d =>
            `(New-ScheduledTaskTrigger -Once -At ${q(`${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:00`)})`,
        ),
        when.map(d => ({ Month: d.getMonth() + 1, Day: d.getDate(), Hour: d.getHours(), Minute: d.getMinutes() })),
      )
    : unregister(" reminders");
}
/** Titles come from job sites: they travel as data, never as part of a command. */
export async function notify(title: string, text: string, action?: { label: string; url: string }) {
  if (process.platform === "darwin")
    return run([
      "osascript",
      "-e",
      "on run a",
      "-e",
      "display notification (item 2 of a) with title (item 1 of a)",
      "-e",
      "end run",
      title,
      text,
    ]);
  if (process.platform !== "win32") return;
  const icon = join(process.env.LOCALAPPDATA ?? homedir(), "Radar", "radar.ico");
  mkdirSync(join(icon, ".."), { recursive: true });
  await Bun.write(icon, Bun.file(ICON as unknown as string));
  await ps(
    `$k='HKCU:\\Software\\Classes\\AppUserModelId\\Radar'; New-Item $k -Force|Out-Null; Set-ItemProperty $k DisplayName 'Radar'; Set-ItemProperty $k IconUri $env:R_ICON;
$o='HKCU:\\Software\\Classes\\radar-open'; New-Item "$o\\shell\\open\\command" -Force|Out-Null; Set-ItemProperty $o '(default)' 'URL:Radar'; Set-ItemProperty $o 'URL Protocol' ''; Set-ItemProperty "$o\\shell\\open\\command" '(default)' $env:R_OPEN;
[Windows.UI.Notifications.ToastNotificationManager,Windows.UI.Notifications,ContentType=WindowsRuntime]|Out-Null; [Windows.Data.Xml.Dom.XmlDocument,Windows.Data.Xml.Dom,ContentType=WindowsRuntime]|Out-Null;
$e={param($s) [Security.SecurityElement]::Escape($s)}; $x=New-Object Windows.Data.Xml.Dom.XmlDocument;
$x.LoadXml('<toast activationType="protocol" launch="radar-open:"><visual><binding template="ToastGeneric"><text>'+(& $e $env:R_TITLE)+'</text><text>'+(& $e $env:R_TEXT)+'</text></binding></visual>'+$(if($env:R_URL){'<actions><action activationType="protocol" content="'+(& $e $env:R_LABEL)+'" arguments="'+(& $e $env:R_URL)+'"/></actions>'})+'</toast>');
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Radar').Show([Windows.UI.Notifications.ToastNotification]::new($x)); Start-Sleep 1`,
    {
      R_ICON: icon,
      R_TITLE: title,
      R_TEXT: text,
      R_URL: action?.url ?? "",
      R_LABEL: action?.label ?? "",
      R_OPEN: [...SELF, "--dir", ROOT].map(a => `"${a}"`).join(" "),
    },
  );
}

/* ---- email: from the person's own mailbox to themselves. The app password lives in the system's password vault. ---- */
const HOSTS: Record<string, string> = {
  "gmail.com": "smtp.gmail.com",
  "googlemail.com": "smtp.gmail.com",
  "yahoo.com": "smtp.mail.yahoo.com",
  "yahoo.es": "smtp.mail.yahoo.com",
};
export const mailHost = (address: string) => HOSTS[address.split("@")[1]?.toLowerCase() ?? ""] ?? null;
export async function sendMail(m: { host: string; port?: number; user: string; pass: string; subject: string; html: string; ca?: string }) {
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(m.user)) throw new Error("That email address is not valid");
  const s = connect({ host: m.host, port: m.port ?? 465, servername: m.host, ca: m.ca });
  s.setTimeout(30000, () => s.destroy(new Error("The mail server does not answer")));
  let buf = "",
    wake = () => {},
    failed: Error | null = null;
  s.on("data", d => {
    buf += d;
    wake();
  });
  s.on("error", e => {
    failed = e;
    wake();
  });
  s.on("close", () => {
    failed ??= new Error("The mail server closed the connection");
    wake();
  });
  const expect = async (code: string) => {
    for (;;) {
      const r = /^(?:\d{3}-.*\r\n)*(\d{3}) .*\r\n/.exec(buf);
      if (r) {
        buf = buf.slice(r[0].length);
        if (r[1] !== code) throw Object.assign(new Error(r[0].trim().slice(0, 200)), { auth: r[1] === "535" || r[1] === "534" });
        return;
      }
      if (failed) throw failed;
      await new Promise<void>(ok => {
        wake = ok;
      });
    }
  };
  const b64 = (x: string) => Buffer.from(x, "utf8").toString("base64"),
    say = async (line: string, code: string) => {
      s.write(line + "\r\n");
      await expect(code);
    };
  try {
    await expect("220");
    await say("EHLO radar", "250");
    await say("AUTH LOGIN", "334");
    await say(b64(m.user), "334");
    await say(b64(m.pass), "235");
    await say(`MAIL FROM:<${m.user}>`, "250");
    await say(`RCPT TO:<${m.user}>`, "250");
    await say("DATA", "354");
    await say(
      [
        `From: Radar <${m.user}>`,
        `To: <${m.user}>`,
        `Subject: =?utf-8?B?${b64(m.subject.slice(0, 40))}?=`,
        `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
        `Message-ID: <${crypto.randomUUID()}@radar>`,
        "MIME-Version: 1.0",
        "Content-Type: text/html; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        b64(m.html).replace(/.{76}/g, "$&\r\n"),
        ".",
      ].join("\r\n"),
      "250",
    );
    s.write("QUIT\r\n");
  } finally {
    s.end();
  }
}
