import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Windows: an antivirus or the search indexer holds a file that just changed for a moment, and swapping the new copy in
// fails. Here another program holds the file without sharing it for half a second, as they do.
// (Not Start-Sleep: on a cold computer PowerShell takes seconds to load it, with the file held all along.)
test.skipIf(process.platform !== "win32")(
  "a save waits for a file another program holds for a moment",
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "radar-lock-")),
      file = join(dir, "data.json"),
      tmp = file + ".tmp";
    const { replaceFile } = await import("./store");
    writeFileSync(file, "old");
    writeFileSync(tmp, "new");
    const ps = Bun.spawn(
      [
        "powershell",
        "-NoProfile",
        "-Command",
        `$f=[IO.File]::Open('${file}','Open','Read','None'); 'locked'; [Threading.Thread]::Sleep(500); $f.Close()`,
      ],
      { stdout: "pipe" },
    );
    const reader = ps.stdout.getReader();
    for (let got = ""; !got.includes("locked"); ) got += new TextDecoder().decode((await reader.read()).value);
    replaceFile(tmp, file);
    expect(readFileSync(file, "utf8")).toBe("new");
    await ps.exited;
  },
  20000,
);

// Reading while another program holds the file must not look like "no file": the caller would save its empty default
// over the real data (settings, events, notes).
test.skipIf(process.platform !== "win32")(
  "a read waits for a file another program holds, and never takes it for missing",
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "radar-lock-")),
      file = join(dir, "settings.json");
    const { readJson } = await import("./store");
    writeFileSync(file, JSON.stringify({ language: "es", keep: true }));
    const ps = Bun.spawn(
      [
        "powershell",
        "-NoProfile",
        "-Command",
        `$f=[IO.File]::Open('${file}','Open','ReadWrite','None'); 'locked'; [Threading.Thread]::Sleep(500); $f.Close()`,
      ],
      { stdout: "pipe" },
    );
    const reader = ps.stdout.getReader();
    for (let got = ""; !got.includes("locked"); ) got += new TextDecoder().decode((await reader.read()).value);
    expect(readJson<any>(file, {})).toEqual({ language: "es", keep: true });
    await ps.exited;
  },
  20000,
);

// Another program writing the file without a temporary copy: a read in the middle sees half of it, and must wait for
// the end instead of answering the default.
test("a read in the middle of another program's write gets the whole file", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-half-")),
    file = join(dir, "seen.json"),
    whole = JSON.stringify({ seen: { a: { title: "A" } } });
  writeFileSync(file, whole.slice(0, 10));
  const { readJson } = await import("./store");
  const code = `const { writeFileSync } = require("node:fs"); console.log("ready"); await Bun.sleep(50); writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(whole)});`;
  const other = Bun.spawn([process.execPath, "-e", code], { stdout: "pipe" });
  const reader = other.stdout.getReader();
  for (let got = ""; !got.includes("ready"); ) got += new TextDecoder().decode((await reader.read()).value);
  expect(readJson<any>(file, { seen: {} })).toEqual({ seen: { a: { title: "A" } } });
  await other.exited;
}, 20000);

test("a file that is really damaged makes only the first read wait", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-bad-")),
    file = join(dir, "bad.json");
  const { readJson } = await import("./store");
  writeFileSync(file, "{ not json");
  expect(readJson(file, { ok: 1 })).toEqual({ ok: 1 });
  const t = performance.now();
  for (let i = 0; i < 5; i++) readJson(file, { ok: 1 });
  expect(performance.now() - t).toBeLessThan(150);
  expect(readFileSync(file + ".damaged", "utf8")).toBe("{ not json");
});
