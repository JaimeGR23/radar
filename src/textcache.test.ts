import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("posting texts: memory keeps the latest 300, the disk keeps them all", () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-texts-"));
  const code = `const { texts, inMemory } = await import(${JSON.stringify(import.meta.dir + "/textcache.ts")});
    for (let i = 0; i < 700; i++) texts.set("https://example.com/job/" + i, { text: "posting " + i, location: null, closed: false, source: "page" });
    const size = inMemory(), first = texts.get("https://example.com/job/0")?.text, last = texts.get("https://example.com/job/699")?.text;
    console.log(JSON.stringify({ size, first, last, after: inMemory() }));`;
  const run = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, RADAR_DIR: dir }, stdout: "pipe", stderr: "pipe" });
  expect(run.exitCode).toBe(0);
  expect(JSON.parse(run.stdout.toString().trim().split("\n").pop()!)).toEqual({
    size: 300,
    first: "posting 0",
    last: "posting 699",
    after: 300,
  });
}, 30000);
