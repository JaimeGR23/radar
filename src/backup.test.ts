import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { suggestedDir } from "./backup";

// The data folder is fixed when the engine loads: each case runs in its own process against a throwaway folder.
const inRadar = (files: Record<string, string>, code: string) => {
  const dir = mkdtempSync(join(tmpdir(), "radar-backup-")),
    out = mkdtempSync(join(tmpdir(), "radar-copies-"));
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  const load = `const b = await import(${JSON.stringify(import.meta.dir + "/backup.ts")}), OUT = ${JSON.stringify(out)};`;
  const run = Bun.spawnSync([process.execPath, "-e", `${load} ${code}`], {
    env: { ...process.env, RADAR_DIR: dir },
    stderr: "pipe",
    stdout: "pipe",
  });
  return { dir, out, ok: run.exitCode === 0, text: run.stdout.toString() + run.stderr.toString() };
};

test("a copy holds the person's data, not caches, session keys or the mail copy", () => {
  const r = inRadar(
    {
      "job_search_tracker.csv": "date,company\n",
      "CLAUDE.md": "me",
      "job_scraper/seen_jobs.json": "{}",
      "documents/applications/a/cv.pdf": "pdf",
      "radar/settings.json": "{}",
      "radar/notes.json": "[]",
      "radar/cache/postings/x.txt": "cached",
      "radar/backups/old.json": "old",
      "radar/session.token": "secret",
      "radar/mail-copy.enc": "enc",
    },
    `b.setBackup({ on: true, dir: OUT }); console.log(JSON.stringify(b.makeBackup(new Date(2026, 11, 10, 9, 5))));`,
  );
  expect(r.ok).toBe(true);
  const copy = join(r.out, "2026-12-10_0905");
  for (const f of [
    "job_search_tracker.csv",
    "CLAUDE.md",
    "job_scraper/seen_jobs.json",
    "documents/applications/a/cv.pdf",
    "radar/settings.json",
    "radar/notes.json",
    "LEEME - README.txt",
  ])
    expect(existsSync(join(copy, f))).toBe(true);
  for (const f of ["radar/cache", "radar/backups", "radar/session.token", "radar/mail-copy.enc"])
    expect(existsSync(join(copy, f))).toBe(false);
  expect(JSON.parse(r.text.trim().split("\n").pop()!).files).toBe(6);
  expect(JSON.parse(readFileSync(join(r.dir, "radar/settings.json"), "utf8")).backup).toMatchObject({
    on: true,
    files: 6,
    last: expect.stringMatching(/^2026-12-10T/),
  });
}, 30000);

test("only the newest ten copies are kept, and a copy a day is enough", () => {
  const r = inRadar(
    { "radar/settings.json": "{}" },
    `
    b.setBackup({ on: true, dir: OUT });
    for (let d = 1; d <= 12; d++) b.makeBackup(new Date(2026, 10, d, 8, 0));
    const again = b.backupIfDue(new Date(2026, 10, 12, 20, 0)), next = b.backupIfDue(new Date(2026, 10, 13, 9, 0));
    console.log(JSON.stringify({ again, next }));`,
  );
  expect(r.ok).toBe(true);
  expect(JSON.parse(r.text.trim().split("\n").pop()!)).toEqual({ again: false, next: true });
  const left = readdirSync(r.out).sort();
  expect(left.length).toBe(10);
  expect(left[0]).toBe("2026-11-04_0800");
  expect(left.at(-1)).toBe("2026-11-13_0900");
}, 30000);

test("copies never go inside the data folder, and nothing happens while it is off", () => {
  const r = inRadar(
    { "radar/settings.json": "{}" },
    `
    let inside = ""; try { b.setBackup({ on: true, dir: require("node:path").join(process.env.RADAR_DIR, "copies") }); } catch (e) { inside = e.message; }
    let partial = ""; try { b.setBackup({ on: true, dir: "Users/someone/copies" }); } catch (e) { partial = e.message; }
    console.log(JSON.stringify({ inside, partial, off: b.backupIfDue() }));`,
  );
  expect(r.ok).toBe(true);
  const o = JSON.parse(r.text.trim().split("\n").pop()!);
  expect(o.inside).toMatch(/outside/);
  expect(o.partial).toMatch(/whole folder path/);
  expect(o.off).toBe(false);
  expect(readdirSync(r.out)).toEqual([]);
}, 30000);

test("the suggested folder is OneDrive when there is one, else Documents", () => {
  const home = mkdtempSync(join(tmpdir(), "radar-home-")),
    od = join(home, "OneDrive");
  mkdirSync(od);
  expect(suggestedDir(home, { OneDrive: od })).toBe(join(od, "Radar - copias"));
  expect(suggestedDir(home, {})).toBe(join(home, "Documents", "Radar - copias"));
});
