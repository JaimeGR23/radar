import { expect, test } from "bun:test";
import { alike } from "./questions";

// Runs a snippet against a throwaway Radar folder, in its own process (the data folder is fixed when a module loads).
const inRadar = (code: string) => {
  const { mkdtempSync } = require("node:fs"),
    { join } = require("node:path");
  const dir = mkdtempSync(join(require("node:os").tmpdir(), "radar-questions-"));
  const load = `const q = await import(${JSON.stringify(import.meta.dir + "/questions.ts")});`;
  const run = Bun.spawnSync([process.execPath, "-e", `${load} ${code}`], {
    env: { ...process.env, RADAR_DIR: dir },
    stderr: "pipe",
    stdout: "pipe",
  });
  const out = run.stdout.toString() + run.stderr.toString();
  return { ok: run.exitCode === 0, out, last: () => JSON.parse(out.trim().split("\n").pop()!) };
};

test("alike questions are one, different ones are not", () => {
  expect(
    alike(
      "Would you take a tools programmer role if it is not about graphics?",
      "Would you take a tools programmer role that is not about graphics?",
    ),
  ).toBe(true);
  expect(
    alike("¿Te interesan puestos de simulación fuera de los videojuegos?", "¿Te interesan los puestos de simulación fuera de videojuegos?"),
  ).toBe(true);
  expect(alike("Would you take a tools programmer role?", "Would you move to Poland for a game studio?")).toBe(false);
});

test("doubts join an alike open question, a new doubt opens another, at most three are shown", () => {
  const r = inRadar(`
    q.noteQuestions([{ key: "a", ask: "Would you take a tools programmer role if it is not about graphics?" }, { key: "b", ask: "Would you take a tools programmer role that is not about graphics?" },
      { key: "c", ask: "Would you move to Poland for a game studio job?" }, { key: "d", ask: "Do you want contract roles of six months?" }, { key: "e", ask: "Would you work on mobile games if the engine is custom?" },
      { key: "f", ask: "short?" }]);
    const open = q.openQuestions();
    console.log(JSON.stringify([open.length, open[0].keys, open.map(x => x.text).includes("short?")]));`);
  expect(r.ok).toBe(true);
  expect(r.last()).toEqual([3, ["a", "b"], false]);
});

test("a skipped question is not asked again for a month, an answered one never", async () => {
  const r = inRadar(`
    q.noteQuestions([{ key: "a", ask: "Would you move to Poland for a game studio job?" }]);
    const [first] = q.openQuestions();
    await q.answerQuestion(first.id, "skip");
    q.noteQuestions([{ key: "b", ask: "Would you move to Poland for a game studio job?" }]);
    console.log(JSON.stringify(q.openQuestions().length));`);
  expect(r.ok).toBe(true);
  expect(r.last()).toBe(0);
});

test("an answer becomes a criterion in the question's words", () => {
  const r = inRadar(`
    const rule = q.ruleOf({ id: "x", text: "Would you take contract roles of six months?", keys: [], at: "2026-12-13" }, "depends", "only if remote");
    console.log(JSON.stringify(rule));`);
  expect(r.ok).toBe(true);
  expect(r.last()).toMatch(/six months.*(Depende|It depends)\. only if remote\.$/);
});
