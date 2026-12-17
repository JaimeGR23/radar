import { expect, test } from "bun:test";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Radar's modules import each other in circles (jobs <-> triage, server <-> jobs...). That works only while no module uses
// another one's value while it loads: whichever loads first decides, and Radar.exe, the tests and the portals each start
// from a different one (2026-12-11: triage.ts read jobs.ts's portal list at load time and failed when it loaded first).
// So every module is loaded first once, alone, in its own process.
test("every module of the engine can be the first one loaded", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-load-"));
  const mods = readdirSync(import.meta.dir).filter(f => /\.(ts|js)$/.test(f) && !/\.test\.|^main\.ts$/.test(f));
  const runs = mods.map(async f => {
    const p = Bun.spawn([process.execPath, "-e", `await import(${JSON.stringify(join(import.meta.dir, f))}); process.exit(0);`], {
      env: { ...process.env, RADAR_DIR: dir },
      stdout: "pipe",
      stderr: "pipe",
    });
    const [err, code] = await Promise.all([new Response(p.stderr).text(), p.exited]);
    return code === 0 ? null : `${f}: ${err.split("\n").find(l => /Error/.test(l)) ?? err.slice(-200)}`;
  });
  expect((await Promise.all(runs)).filter(Boolean)).toEqual([]);
}, 60000);
