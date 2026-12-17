/** Turns a page into a PDF with what the computer already has: Edge or Chrome, or on a Mac the app's own window engine. */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export function browser(): string | null {
  const env = process.env;
  const list =
    process.platform === "win32"
      ? [env["ProgramFiles(x86)"], env.ProgramFiles, env.LOCALAPPDATA]
          .filter(Boolean)
          .flatMap(b => [join(b!, "Microsoft/Edge/Application/msedge.exe"), join(b!, "Google/Chrome/Application/chrome.exe")])
      : process.platform === "darwin"
        ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
        : ["google-chrome", "microsoft-edge", "chromium"].map(n => Bun.which(n) ?? "").filter(Boolean);
  return list.find(p => existsSync(p)) ?? null;
}
const pages = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
/** A CV that spills a little onto another page is made slightly smaller; one that really needs two keeps its size. */
export async function fitPdf(html: string): Promise<Buffer> {
  const full = await htmlToPdf(html),
    n = pages(full);
  if (n < 2) return full;
  for (const zoom of [0.93, 0.86]) {
    const small = await htmlToPdf(html.replace("<body>", `<body style="zoom:${zoom}">`));
    if (pages(small) < n) return small;
  }
  return full;
}
export async function htmlToPdf(html: string): Promise<Buffer> {
  const dir = mkdtempSync(join(tmpdir(), "radar-pdf-")),
    src = join(dir, "page.html"),
    out = join(dir, "page.pdf");
  try {
    writeFileSync(src, html, "utf8");
    const app = join(dirname(process.execPath), "Radar"),
      exe = browser();
    let cmd: string[];
    if (process.platform === "darwin" && existsSync(app)) cmd = [app, "--pdf", src, out];
    else if (exe)
      cmd = [
        exe,
        "--headless",
        "--disable-gpu",
        "--no-first-run",
        "--disable-extensions",
        `--user-data-dir=${join(dir, "profile")}`,
        "--no-pdf-header-footer",
        `--print-to-pdf=${out}`,
        pathToFileURL(src).href,
      ];
    else throw new Error("No browser found to make the PDF");
    const proc = Bun.spawn(cmd, { windowsHide: true, stdin: "ignore", stdout: "ignore", stderr: "ignore" }),
      stop = Date.now() + 60000;
    const timer = setTimeout(() => proc.kill(), 60000);
    await proc.exited;
    clearTimeout(timer);
    for (let size = -1; Date.now() < stop; await Bun.sleep(200)) {
      // the browser may finish writing after its first process ends
      const now = existsSync(out) ? Bun.file(out).size : 0;
      if (now && now === size) return readFileSync(out);
      size = now;
      if (!now && Date.now() > stop - 45000) break;
    }
    throw new Error("The PDF could not be made");
  } finally {
    for (let i = 0; i < 5; i++)
      try {
        rmSync(dir, { recursive: true, force: true });
        break;
      } catch {
        await Bun.sleep(300);
      }
  }
}
