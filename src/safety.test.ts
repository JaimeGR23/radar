import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Each case runs in its own process: the handlers are for the whole program.
const run = (code: string) => {
  const dir = mkdtempSync(join(tmpdir(), "radar-safety-"));
  const load = `const s = await import(${JSON.stringify(import.meta.dir + "/safety.ts")});`;
  const p = Bun.spawnSync([process.execPath, "-e", `${load} ${code}`], {
    env: { ...process.env, RADAR_DIR: dir },
    stdout: "pipe",
    stderr: "pipe",
  });
  return { dir, code: p.exitCode, out: p.stdout.toString() };
};

test("without the net, an uncaught rejection ends the program (why the net exists)", () => {
  const r = run(`setTimeout(() => { Promise.reject(new Error("boom")); }, 5); setTimeout(() => console.log("alive"), 150);`);
  expect(r.code).not.toBe(0);
  expect(r.out).not.toContain("alive");
});

test("with the net, Radar goes on and the error is written to radar/errors.log", () => {
  const r = run(`s.keepRunning();
    setTimeout(() => { Promise.reject(new Error("a search failed")); }, 5);
    setTimeout(() => { throw new Error("a timer failed"); }, 20);
    setTimeout(() => console.log("alive"), 150);`);
  expect(r.code).toBe(0);
  expect(r.out).toContain("alive");
  const log = readFileSync(join(r.dir, "radar", "errors.log"), "utf8");
  expect(log).toMatch(/unhandled: Error: a search failed/);
  expect(log).toMatch(/uncaught: Error: a timer failed/);
});

test("the log stays small: past its size the older part moves aside", () => {
  const r = run(`for (let i = 0; i < 80; i++) s.logError("test", "x".repeat(3900));`);
  expect(r.code).toBe(0);
  const log = join(r.dir, "radar", "errors.log");
  expect(existsSync(log + ".old")).toBe(true);
  expect(readFileSync(log, "utf8").length).toBeLessThan(210_000);
});
