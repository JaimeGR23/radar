import { describe, expect, test } from "bun:test";
import { companyTowns, copies, dismissedBefore, print, repeated, sameAd, titleKey } from "./repeats";
import { trackedMatcher } from "./triage";

const ad = (title: string, company: string, location: string | null, rest = {}) => ({
  title,
  company,
  location,
  status: "ranked",
  ...rest,
});

describe("the same job written another way", () => {
  test("gender marks, word order and the town at the end of the title say nothing about the job", () => {
    const k = (title: string, location = "") => titleKey({ title, location });
    expect(k("C++ Engineer (m|w|d)")).toBe(k("C++ Engineer (all genders)"));
    expect(k("Développeur C++ H/F")).toBe(k("Développeur C++"));
    expect(k("AI Developer - Python")).toBe(k("Python Developer – AI"));
    expect(k("C++ Engineer (m|w|d) - Musterstadt", "Musterstadt, Germany")).toBe(k("C++ Engineer"));
    expect(k("C++ Engineer - Rendering", "Musterstadt, Germany")).not.toBe(k("C++ Engineer")); // not a town: another job
    expect(k("C++ Engineer")).not.toBe(k("C# Engineer"));
  });
  test("one job posted once per town is one card, which says where else it is", () => {
    const a = ad("C++ Engineer (m|w|d) - Altdorf", "Muster GmbH", "Altdorf", { rank_score: 70 }),
      b = ad("C++ Engineer (m|w|d) - Neudorf", "Muster GmbH", "Neudorf", { rank_score: 60 }),
      c = ad("C++ Engineer", "Muster", "Bergdorf; Altdorf"),
      other = ad("C++ Engineer", "Someone Else", "Neudorf"),
      lead = ad("Lead C++ Engineer", "Muster GmbH", "Altdorf");
    const m = copies([b, c, a, other, lead]);
    expect(m.get(b)).toBe(a);
    expect(m.get(c)).toBe(a);
    expect(m.size).toBe(2);
    expect(repeated([b, c, a, other, lead])).toEqual(new Set([b, c]));
  });
  test("several towns in one posting match any of them; a company written together is the same company", () => {
    expect(sameAd(ad("Engineer", "Acme", "Berlin; London; Paris"), ad("Engineer", "Acme", "Paris, France"))).toBe(true);
    expect(sameAd(ad("Engineer", "Acme", "Berlin; London"), ad("Engineer", "Acme", "Paris, France"))).toBe(false);
    expect(sameAd(ad("Engineer", "Musterresearchandtechnologies", "Oslo"), ad("Engineer", "Muster Research & Technologies", "Oslo"))).toBe(
      true,
    );
  });
});

test("a copy of a posting they dismissed does not come back, unless it is another town's or an old dismissal", () => {
  const seen = {
    a: ad("Engineer (m/w/d)", "Muster GmbH", "Altdorf", { status: "skipped", human: "dismissed", human_at: "2026-12-10" }),
    b: ad("Tester", "Muster GmbH", "Altdorf", { status: "skipped", human: "dismissed", human_at: "2026-01-10" }),
    c: ad("Engineer", "Muster GmbH", "Neudorf", { status: "skipped", rank_verdict: "skip" }), // Claude's, not theirs
  };
  const gone = dismissedBefore(seen, "2026-09-24");
  expect(gone(ad("Engineer", "Muster", "Altdorf, Germany"))).toBe(true);
  expect(gone(ad("Engineer", "Muster", "Neudorf"))).toBe(false);
  expect(gone(ad("Tester", "Muster", "Altdorf"))).toBe(false);
});

test("a job applied to in one town is known in the others, and a longer title is another job", () => {
  const seen = {
      a: ad("C++ Engineer (m|w|d) - Altdorf", "Muster GmbH", "Altdorf"),
      b: ad("C++ Engineer (m|w|d) - Neudorf", "Muster GmbH", "Neudorf"),
    },
    mine = trackedMatcher([{ company: "Muster GmbH", role: "C++ Engineer (m|w|d) - Altdorf" }], companyTowns(seen));
  expect(mine("Muster GmbH", "C++ Engineer (m|w|d) - Neudorf", "", "Neudorf")).toBe(true);
  expect(mine("Muster GmbH", "C++ Engineer", "", "Bergdorf")).toBe(true);
  expect(mine("Muster GmbH", "C++ Engineer - Rendering", "", "Neudorf")).toBe(false);
  expect(mine("Another", "C++ Engineer (m|w|d) - Neudorf", "", "Neudorf")).toBe(false);
});

test("thousands of postings are compared in a moment", () => {
  const many = Array.from({ length: 4000 }, (_, i) => ad(`Engineer ${i % 900} (m/w/d)`, `Firm ${i % 700}`, `Town ${i % 50}`)),
    t = performance.now();
  copies(many);
  expect(performance.now() - t).toBeLessThan(1500);
  expect(print("short")).toEqual([]);
});

test("what Claude reads about an answer: what was said, what was confirmed and the text so far", () => {
  const { saidSoFar } = require("./mail");
  expect(saidSoFar({})).toBe("");
  const t = saidSoFar({
    talk: [
      { ask: "What do they want?", note: "A date." },
      { ask: "", note: "" },
    ],
    answers: [{ q: "Pay?", a: "" }],
    draft: "Hi Sam",
  });
  expect(t).toContain("The person: What do they want?\nYou: A date.");
  expect(t).toContain("leave it out");
  expect(t).toContain("# Current text of the answer\nHi Sam");
});
