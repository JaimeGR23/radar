import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { USER_AGENT, boardDay, countriesOf, loadBoard, placeFits, readListings, titleMatches } from "../portals/gamesjobsindex/src/board";

const doc = (titles: string[]) => ({
  _meta: { schema_version: 1 },
  records: titles.map((t, i) => ({
    id: `x:${i}`,
    title: t,
    company: "Made-up Studio",
    source_url: `https://jobs.example.com/${i}`,
    location: "Madrid",
    country: "ES",
    remote: false,
    first_seen: "2026-12-09T07:31:26Z",
  })),
});

test("the board day turns at 08:00 UK time", () => {
  expect(boardDay(new Date("2026-12-09T07:59:00Z"))).toBe("2026-12-08");
  expect(boardDay(new Date("2026-12-09T08:01:00Z"))).toBe("2026-12-09");
  expect(boardDay(new Date("2026-07-09T07:01:00Z"))).toBe("2026-07-09"); // summer: 08:01 in London
});

test("reads only what it needs and warns on a new schema", () => {
  const r = readListings({
    _meta: { schema_version: 2 },
    records: [
      { title: "Engine Programmer", source_url: "https://a.example/1", country: "pl", workplace: "remote", posted_at: "2026-12-01" },
      { title: "No link" },
    ],
  });
  expect(r.rows).toHaveLength(1);
  expect(r.rows[0]).toMatchObject({ title: "Engine Programmer", country: "PL", remote: true, date: "2026-12-01" });
  expect(r.warning).toContain("schema_version is 2");
  expect(() => readListings({ jobs: [] })).toThrow();
});

test("places: EU, a country, and postings without a country", () => {
  const c = countriesOf(["European Union", "Switzerland", "Oslo, Norway"]);
  expect(c.has("ES") && c.has("CH") && c.has("NO")).toBe(true);
  expect(c.has("US") || c.has("GB")).toBe(false);
  const l = { id: "", title: "", company: "", location: null, url: "", date: null, remote: true };
  expect(placeFits({ ...l, country: "US" }, c)).toBe(false);
  expect(placeFits({ ...l, country: null }, c)).toBe(true);
  expect(placeFits({ ...l, country: "US" }, new Set())).toBe(true);
  expect(countriesOf(["Valencia, España"]).has("ES")).toBe(true);
});

test("titles: every word of one query, any order", () => {
  expect(titleMatches("Programmer, Engine (m/f/d)", ["engine programmer"])).toBe(true);
  expect(titleMatches("Gameplay Programmer", ["engine programmer", "graphics"])).toBe(false);
  expect(titleMatches("C++ Programmer", ["c++"])).toBe(true);
});

test("asks at most once a board day, politely, and keeps the copy when unchanged or unreachable", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gji-")),
    calls: { headers: Record<string, string> }[] = [];
  const reply = (status: number, body?: any) =>
    (async (_u: any, init: any) => {
      calls.push(init);
      return new Response(body ? JSON.stringify(body) : null, {
        status,
        headers: { etag: '"v1"', "last-modified": "Wed, 09 Dec 2026 07:31:00 GMT" },
      });
    }) as any;
  const morning = new Date("2026-12-09T09:00:00Z");
  expect((await loadBoard(dir, morning, reply(200, doc(["Engine Programmer"])))).from).toBe("fresh");
  expect(calls[0].headers["User-Agent"]).toBe(USER_AGENT);
  expect(USER_AGENT).toMatch(/^Radar\/\d+\.\d+\.\d+ \(\+https:\/\/github\.com\/JaimeGR23\/radar\)$/);
  expect((await loadBoard(dir, new Date("2026-12-09T20:00:00Z"), reply(500))).from).toBe("cache"); // same board day: no request
  expect(calls).toHaveLength(1);
  const next = new Date("2026-12-10T09:00:00Z");
  expect((await loadBoard(dir, next, reply(304))).from).toBe("unchanged");
  expect(calls[1].headers["If-None-Match"]).toBe('"v1"');
  expect(calls[1].headers["If-Modified-Since"]).toContain("2026");
  const r = await loadBoard(dir, new Date("2026-12-11T09:00:00Z"), (async () => {
    calls.push({ headers: {} });
    throw new Error("offline");
  }) as any);
  expect(r.from).toBe("stale");
  expect(r.doc.records).toHaveLength(1);
  const tried = calls.length; // down this morning: later searches that day use the copy without asking again
  const later = await loadBoard(dir, new Date("2026-12-11T15:00:00Z"), reply(200, doc(["Other"])));
  expect(later.from).toBe("stale");
  expect(later.warning).toContain("earlier today");
  expect(calls.length).toBe(tried);
  const day4 = new Date("2026-12-13T09:00:00Z"),
    slow = (async () => {
      calls.push({ headers: {} });
      await Bun.sleep(100);
      return new Response(null, { status: 304 });
    }) as any,
    before = calls.length;
  const both = await Promise.all([loadBoard(dir, day4, slow), loadBoard(dir, day4, slow)]); // two searches at once: one request
  expect(calls.length - before).toBe(1);
  expect(both.map(b => b.from).sort()).toEqual(["cache", "unchanged"]);
  await loadBoard(dir, new Date("2026-12-12T09:00:00Z"), reply(200, { broken: true })); // a file it cannot read keeps the good copy
  expect(JSON.parse(readFileSync(join(dir, "gamesjobsindex.json"), "utf8")).records).toHaveLength(1);
});

test("with no copy yet, a failure is tried again only after an hour", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gji-"));
  let n = 0;
  const down = (async () => {
      n++;
      throw new Error("offline");
    }) as any,
    up = (async () => {
      n++;
      return new Response(JSON.stringify(doc(["Engine Programmer"])), { status: 200 });
    }) as any;
  await expect(loadBoard(dir, new Date("2026-12-09T09:00:00Z"), down)).rejects.toThrow("offline");
  await expect(loadBoard(dir, new Date("2026-12-09T09:30:00Z"), up)).rejects.toThrow("an hour later");
  expect(n).toBe(1);
  expect((await loadBoard(dir, new Date("2026-12-09T10:05:00Z"), up)).from).toBe("fresh");
  expect(n).toBe(2);
});
