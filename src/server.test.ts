import { describe, expect, test } from "bun:test";
import { placeCode } from "../portals/eures/src/cli";
import { topicsFromRepo } from "./profile";
import { parseCsv, rowKeys, STATUSES, toCsv } from "./server";

describe("tracker CSV", () => {
  test("round-trips quoted fields, commas, quotes and newlines", () => {
    const text = 'date,company,notes\n2026-01-02,"Acme, Inc.","said ""hi""\nsecond line"\n2026-01-03,Beta,plain\n';
    const rows = parseCsv(text);
    expect(rows).toEqual([["date", "company", "notes"], ["2026-01-02", "Acme, Inc.", 'said "hi"\nsecond line'], ["2026-01-03", "Beta", "plain"]]);
    expect(toCsv(rows)).toBe(text);
  });

  test("accepts CRLF and a BOM, and skips blank lines", () => {
    expect(parseCsv("﻿a,b\r\n1,2\r\n\r\n3,4")).toEqual([["a", "b"], ["1", "2"], ["3", "4"]]);
  });

  test("keeps empty trailing cells", () => {
    expect(parseCsv("a,b,c\n1,,\n")).toEqual([["a", "b", "c"], ["1", "", ""]]);
  });
});

describe("row keys", () => {
  test("are stable, case-insensitive and unique for duplicates", () => {
    const rows = [
      { date: "2026-01-02", company: "Acme", role: "Dev" },
      { date: "2026-01-02", company: "ACME ", role: "dev" },
      { date: "2026-01-03", company: "Beta", role: "QA" },
    ] as Record<string, string>[];
    expect(rowKeys(rows)).toEqual(["2026-01-02|acme|dev", "2026-01-02|acme|dev#2", "2026-01-03|beta|qa"]);
  });
});

test("status vocabulary is stable", () => {
  expect(STATUSES).toEqual(["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined", "withdrawn"]);
});

test("iCalendar export: timed + all-day events, skips pending/cancelled, escapes text", () => {
  const { eventsIcs } = require("./server");
  const ics: string = eventsIcs([
    { id: "a", title: "Acme, tech; round", start: "2026-11-25T09:15:00.000Z", end: "2026-11-25T10:15:00.000Z", status: "scheduled", where: "Teams" },
    { id: "b", title: "Follow-up", date: "2026-11-26", status: "scheduled" },
    { id: "c", title: "TBD", status: "pending" },
    { id: "d", title: "Gone", start: "2026-11-27T09:00:00Z", status: "cancelled" },
  ]);
  expect(ics).toContain("DTSTART:20261125T091500Z");
  expect(ics).toContain(String.raw`SUMMARY:Acme\, tech\; round`);
  expect(ics).toContain("DTSTART;VALUE=DATE:20261126");
  expect(ics).toContain("DTEND;VALUE=DATE:20261127");
  expect(ics).not.toContain("TBD");
  expect(ics).not.toContain("Gone");
  expect(ics.split("\r\n").every((l: string) => Buffer.byteLength(l) <= 75)).toBe(true);
});

describe("posting keys match tools/job_key.py", () => {
  // Expected values produced by python tools/job_key.py make_key().
  const { makeJobKey } = require("./server");
  test.each([
    ["AMD", "Senior Rendering Development Engineer.", "", "amd_senior-rendering-development-engineer"],
    ["Deloitte", "Junior Cybersecurity Analyst (OT/IoT)", "", "deloitte_junior-cybersecurity-analyst-ot-iot"],
    ["", "", "", "unknown-company_untitled-da39a3"],
  ])("%s / %s", (company, title, url, expected) => {
    expect(makeJobKey(company, title, url)).toBe(expected);
  });
});

describe("relevance filter", () => {
  const { classifyPosting } = require("./server");
  const cfg = { exclude: "senior, becario, c++" };
  test.each([
    ["Administrativo/a", true], ["Secretaria/o", true],
    ["Administrativa SENIOR", false], ["Becario administrativo", false], ["Programador C++", false],
  ])("plain words: %s", (title, expected) => { expect(classifyPosting(title, "Madrid", cfg)).toBe(expected); });
  test("regular expressions and places still work", () => {
    const re = { include: "\\b(graphics?|render(ing|er)?)\\b|(^|[^\\w])c\\+\\+", excludePlaces: "\\b(london|uk)\\b" };
    expect(classifyPosting("Software Engineer C++", "Madrid", re)).toBe(true);
    expect(classifyPosting("Data Engineer", "Madrid", re)).toBe(false);
    expect(classifyPosting("Graphics Programmer", "London", re)).toBe(false);
    expect(classifyPosting("Graphics Programmer", "Remote, UK", re)).toBe(true);
  });
});

test("robots.txt: longest rule wins, only the * group counts", () => {
  const { robotsAllows } = require("./posting");
  const txt = "User-agent: bad\nDisallow: /\n\nUser-agent: *\nDisallow: /jobs\nAllow: /jobs/public\n";
  expect(robotsAllows(txt, "/about")).toBe(true);
  expect(robotsAllows(txt, "/jobs/1")).toBe(false);
  expect(robotsAllows(txt, "/jobs/public/1")).toBe(true);
});

describe("profile", () => {
  test("a place becomes a EURES province or country", () => {
    expect(placeCode("Burjassot, Valencia, España")).toEqual({ country: "ES", province: "ES523" });
    expect(placeCode("Berlin, Germany")).toEqual({ country: "DE", province: null });
    expect(placeCode("Córdoba, Argentina")).toBeNull();
  });
  test("the original repo's profile is sorted into topics, without empty placeholders", () => {
    const t = topicsFromRepo(`### Identity
- **Location:** Vigo
- **Status:** looking
- **CV language:** [YOUR_CV_LANGUAGE]
### Deal-breakers
- nights
- Salary: 20k
### References
- someone
## Repo Structure
- no`);
    expect(t).toEqual({ basics: "- **Location:** Vigo", now: "- **Status:** looking", limits: "- nights", conditions: "- Salary: 20k" });
  });
});

test("the window's script has no syntax errors", async () => {
  const html = await Bun.file(import.meta.dir + "/index.html").text();
  expect(() => new Function(html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>")))).not.toThrow();
});
