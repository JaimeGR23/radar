import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// What the chat keeps between conversations, in a data folder of its own (Radar reads its folder when it loads).
test("a fact told to the chat is kept with its date, once, until its last day, and goes with every message", async () => {
  const dir = mkdtempSync(join(tmpdir(), "radar-facts-"));
  mkdirSync(join(dir, "radar"));
  writeFileSync(
    join(dir, "radar", "settings.json"),
    JSON.stringify({
      chatFacts: [
        { text: "Trip to Lyon", at: "2020-01-01", until: "2020-01-05" },
        { text: "Prefers calls in the evening", at: "2026-12-01" },
      ],
    }),
  );
  const code = `
    const s = await import(${JSON.stringify(join(import.meta.dir, "settings.ts"))});
    const a = await import(${JSON.stringify(join(import.meta.dir, "assistant.ts"))});
    const out = {};
    out.start = s.readChatFacts().map(f => f.text);
    s.chatFacts({ add: "  Monday 2026-12-21:   day off, not working ", until: "2026-12-21" });
    out.again = s.chatFacts({ add: "monday 2026-12-21: day off, not working", until: "2026-12-21" }).facts.length;
    out.bad = s.chatFacts({ add: "Has no end", until: "next week" }).facts.find(f => f.text === "Has no end");
    out.kept = s.readChatFacts("2026-12-21").map(f => f.text);
    out.after = s.readChatFacts("2026-12-22").map(f => f.text);
    out.removed = s.chatFacts({ remove: "Has no end" }).facts.map(f => f.text);
    out.data = a.withData("hello", {}, "").text;
    console.log(JSON.stringify(out));`;
  const p = Bun.spawnSync([process.execPath, "-e", code], { env: { ...process.env, RADAR_DIR: dir }, cwd: import.meta.dir });
  const out = JSON.parse(p.stdout.toString().trim().split("\n").pop()!);
  const saved = JSON.parse(readFileSync(join(dir, "radar", "settings.json"), "utf8")).chatFacts;
  rmSync(dir, { recursive: true, force: true });
  expect(out.start).toEqual(["Prefers calls in the evening"]); // the trip's last day is past
  expect(out.again).toBe(2); // the same fact told twice is kept once, in its newest words
  expect(out.bad.until).toBeUndefined(); // only a real date ends a fact
  expect(out.kept).toContain("monday 2026-12-21: day off, not working");
  expect(out.after).not.toContain("monday 2026-12-21: day off, not working");
  expect(out.removed).toEqual(["Prefers calls in the evening", "monday 2026-12-21: day off, not working"]);
  expect(saved.some((f: any) => f.text === "Trip to Lyon")).toBe(false); // dropped at the first change
  expect(out.data).toContain("Things they told you before");
  expect(out.data).toMatch(/- monday 2026-12-21: day off, not working \(told \d{4}-\d{2}-\d{2}, until 2026-12-21\)/);
});
