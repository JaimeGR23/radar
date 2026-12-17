import { describe, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { expiredApp, expiredThreads, searchCopy, seal, unseal } from "./mailcopy";

describe("the email copy", () => {
  test("only its key opens it", () => {
    const key = randomBytes(32),
      box = seal(key, '{"threads":{}}');
    expect(box.toString("utf8")).not.toContain("threads");
    expect(unseal(key, box)).toBe('{"threads":{}}');
    expect(() => unseal(randomBytes(32), box)).toThrow();
    const bad = Buffer.from(box);
    bad[bad.length - 1] ^= 1;
    expect(() => unseal(key, bad)).toThrow(); // changed on disk
  });

  const now = Date.parse("2026-12-20T12:00:00.000Z"),
    day = 864e5;
  const rows = [
    { key: "a", status: "rejected" },
    { key: "b", status: "rejected" },
    { key: "c", status: "interview" },
    { key: "d", status: "rejected" },
  ];
  const since = { a: new Date(now - 8 * day).toISOString(), b: new Date(now - 2 * day).toISOString(), d: "old" };
  test("a week after a rejection, what belongs to it goes", () => {
    expect(expiredApp("a", rows, since, now)).toBe(true);
    expect(expiredApp("b", rows, since, now)).toBe(false); // it may have been a mistake
    expect(expiredApp("c", rows, since, now)).toBe(false);
    expect(expiredApp("d", rows, since, now)).toBe(true); // rejected before the copy existed
    expect(expiredApp("zz", rows, since, now)).toBe(false);
  });
  test("emails of no application go after 60 days", () => {
    const t = (appKey: string | null, daysAgo: number) => ({
      appKey,
      savedAt: "",
      last: new Date(now - daysAgo * day).toISOString(),
      msgs: [],
    });
    const copy = { threads: { x: t("a", 1), y: t("c", 100), z: t(null, 61), w: t(null, 10), v: t("gone", 70) } };
    expect(expiredThreads(copy, rows, since, now).sort()).toEqual(["v", "x", "z"]);
  });
  test("search looks in the words, without accents or case", () => {
    const m = (text: string) => ({ at: "", from: "Ana <ana@acme.com>", mine: false, subject: "Entrevista", text });
    const copy = {
      threads: {
        x: { appKey: "c", savedAt: "", last: "", msgs: [m("La reunión será por Teams")] },
        y: { appKey: null, savedAt: "", last: "", msgs: [m("Salario: 45.000")] },
      },
    };
    expect(searchCopy(copy, "REUNION")).toEqual(["x"]);
    expect(searchCopy(copy, "acme")).toEqual(["x", "y"]);
    expect(searchCopy(copy, "zz")).toEqual([]);
    expect(searchCopy(copy, " ")).toEqual([]);
  });
});

test("an email linked to an application later follows that application", () => {
  const { linkThreads } = require("./mailcopy");
  const copy = {
    threads: {
      "me@x.com t1": { appKey: null, savedAt: "", last: "", msgs: [] },
      "me@x.com t2": { appKey: "c", savedAt: "", last: "", msgs: [] },
    },
  };
  expect(
    linkThreads(copy, [
      { box: "me@x.com", thread: "t1", appKey: "a" },
      { box: "me@x.com", thread: "t2", appKey: "c" },
    ]),
  ).toBe(true);
  expect(copy.threads["me@x.com t1"].appKey).toBe("a");
  expect(linkThreads(copy, [{ box: "me@x.com", thread: "t1", appKey: "a" }])).toBe(false);
});
