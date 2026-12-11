import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Windows: an antivirus or the search indexer holds a file that just changed for a moment, and swapping the new copy in
// fails. Here another program holds the file without sharing it for half a second, as they do.
test.skipIf(process.platform !== "win32")("a save waits for a file another program holds for a moment", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-lock-")), file = join(dir, "data.json"), tmp = file + ".tmp";
  const { replaceFile } = await import("./store");
  writeFileSync(file, "old"); writeFileSync(tmp, "new");
  const ps = Bun.spawn(["powershell", "-NoProfile", "-Command", `$f=[IO.File]::Open('${file}','Open','Read','None'); 'locked'; Start-Sleep -Milliseconds 500; $f.Close()`], { stdout: "pipe" });
  const reader = ps.stdout.getReader(); for (let got = ""; !got.includes("locked"); ) got += new TextDecoder().decode((await reader.read()).value);
  replaceFile(tmp, file);
  expect(readFileSync(file, "utf8")).toBe("new");
  await ps.exited;
}, 20000);

// Reading while another program holds the file must not look like "no file": the caller would save its empty default
// over the real data (settings, events, notes).
test.skipIf(process.platform !== "win32")("a read waits for a file another program holds, and never takes it for missing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-lock-")), file = join(dir, "settings.json");
  const { readJson } = await import("./store");
  writeFileSync(file, JSON.stringify({ language: "es", keep: true }));
  const ps = Bun.spawn(["powershell", "-NoProfile", "-Command", `$f=[IO.File]::Open('${file}','Open','ReadWrite','None'); 'locked'; Start-Sleep -Milliseconds 500; $f.Close()`], { stdout: "pipe" });
  const reader = ps.stdout.getReader(); for (let got = ""; !got.includes("locked"); ) got += new TextDecoder().decode((await reader.read()).value);
  expect(readJson<any>(file, {})).toEqual({ language: "es", keep: true });
  await ps.exited;
}, 20000);
