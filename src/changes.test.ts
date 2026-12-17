import { describe, expect, test } from "bun:test";
import { CHANGES, newsSince } from "./changes";
import { VERSION } from "./update";

const list = [
  { version: "1.15.0", es: ["c"], en: ["C"] },
  { version: "1.14.1", es: ["b"], en: ["B"] },
  { version: "1.14.0", es: ["a"], en: ["A"] },
];
describe("what is new", () => {
  test("every version after the one they saw, up to this one, newest first", () => {
    expect(newsSince("1.14.0", "1.15.0", list).map(x => x.version)).toEqual(["1.15.0", "1.14.1"]);
    expect(newsSince("1.12.1", "1.14.1", list).map(x => x.version)).toEqual(["1.14.1", "1.14.0"]);
    expect(newsSince("1.15.0", "1.15.0", list)).toEqual([]);
  });
  test("this version has its notes, in both languages", () => {
    // CI builds a fake 0.0.1 to test updating; every real version has its notes
    if (VERSION !== "0.0.1") {
      const mine = CHANGES.find(c => c.version === VERSION);
      expect(mine?.es.length ?? 0).toBeGreaterThan(0);
    }
    for (const c of CHANGES) expect(c.en.length).toBe(c.es.length);
  });
});
