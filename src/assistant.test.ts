import { expect, test } from "bun:test";
import { dataBlock } from "./assistant";

const parts = (free: string, apps = 3) => [
  "Topics still empty: none.",
  `Active applications (${apps}):\n- key=a | Acme | Dev | applied`,
  `Availability (Europe/Madrid): mon 09:00-18:00.\nFree start windows, next 14 days: ${free}`,
  "Recent journal notes (1 of 1):\n- 2026-12-10: called Acme",
];

test("the first message of a conversation carries all the data", () => {
  const r = dataBlock(parts("12-11 10:00-12:00"));
  for (const p of parts("12-11 10:00-12:00")) expect(r.text).toContain(p);
  expect(r.told.since).toBe(0);
});

test("later messages carry only the parts that changed", () => {
  const first = dataBlock(parts("12-11 10:00-12:00")).told;
  expect(dataBlock(parts("12-11 10:00-12:00"), first).text).toBe("Data: the same as before.");
  const moved = dataBlock(parts("12-11 10:15-12:00"), first);
  expect(moved.text).toContain("only the parts that changed");
  expect(moved.text).toContain("12-11 10:15-12:00");
  expect(moved.text).not.toContain("Acme | Dev");
  expect(moved.text).not.toContain("called Acme");
  // a part is known by its name, not its numbers: one more application is a change of that part, not a new part
  const more = dataBlock(parts("12-11 10:00-12:00", 4), first);
  expect(more.text).toContain("Active applications (4)");
  expect(more.text).not.toContain("none now");
});

test("a part that is gone is said, and the whole data goes again every ten messages", () => {
  let t = dataBlock(parts("x")).told;
  const gone = dataBlock(parts("x").slice(0, 3), t);
  expect(gone.text).toContain("Recent journal notes: none now.");
  for (let i = 0; i < 10; i++) t = dataBlock(parts("x"), t).told;
  const again = dataBlock(parts("x"), t);
  expect(again.told.since).toBe(0);
  expect(again.text).toContain("called Acme");
});

test("one question without tools goes without the prompt cache; a task with tools keeps it", () => {
  const { claudeEnv } = require("./claude");
  expect(claudeEnv().DISABLE_PROMPT_CACHING).toBe("1");
  expect(claudeEnv(["WebSearch"]).DISABLE_PROMPT_CACHING).toBe(process.env.DISABLE_PROMPT_CACHING);
  expect(claudeEnv([], true).DISABLE_PROMPT_CACHING).toBe(process.env.DISABLE_PROMPT_CACHING); // the same long instructions again soon
});
