import { describe, expect, test } from "bun:test";
import { droppedByWords, splitRepeats } from "./sift";
import { withWord, withoutWord } from "./criteria";
import { matcher } from "./seen";

const advert = (extra: string) =>
  `We are a game studio making an open world action game. ${"You will write rendering code in C++ for our engine, work with artists and profile the GPU every frame. ".repeat(6)} ${extra}`;
describe("a posting that repeats an advert already judged", () => {
  const today = new Date().toISOString().slice(0, 10);
  const seen: any = {
    old: {
      title: "Graphics Programmer [Snowdrop]",
      company: "Massive Entertainment",
      location: "Malmö, Sweden",
      rank_verdict: "interesting",
      rank_of: "p1",
      rank_date: today,
    },
    agency: {
      title: "Graphics Programmer [Snowdrop]",
      company: "Game Companies",
      location: "Malmö, Sweden",
      rank_verdict: "maybe",
      rank_of: "p1",
      rank_date: today,
    },
  };
  test("same title, place and company: takes the verdict, no need to read it again", () => {
    const r = splitRepeats(
      [{ key: "new", title: "Graphics Programmer [Snowdrop]", company: "Massive Entertainment AB", location: "Malmö, Sweden", text: "x" }],
      seen,
      "p1",
    );
    expect(r.copies.map(c => c.twin)).toEqual(["old"]);
    expect(r.read.length).toBe(0);
  });
  test("a verdict given with another profile is not reused", () => {
    const r = splitRepeats(
      [{ key: "new", title: "Graphics Programmer [Snowdrop]", company: "Massive Entertainment", location: "Malmö", text: "x" }],
      seen,
      "p2",
    );
    expect(r.copies.length).toBe(0);
    expect(r.read.length).toBe(1);
  });
  test("another employer with the same title is read, unless the text is the same advert", () => {
    const other = splitRepeats(
      [{ key: "n2", title: "Graphics Programmer [Snowdrop]", company: "Ubisoft", location: "Malmö", text: "x" }],
      {},
      "p1",
    );
    expect(other.read.length).toBe(1);
  });
  test("two copies in the same batch: Claude reads one, the other waits for its verdict", () => {
    const r = splitRepeats(
      [
        { key: "a", title: "Engine Programmer", company: "Recruit Co", location: "Krakow", text: advert("Apply now.") },
        { key: "b", title: "Engine Programmer", company: "Another Agency", location: "Krakow", text: advert("Apply today!") },
        {
          key: "c",
          title: "Engine Programmer",
          company: "Different Studio",
          location: "Krakow",
          text: "Totally different words about a different job in accounting and spreadsheets. ".repeat(10),
        },
      ],
      {},
      "p1",
    );
    expect(r.read.map(x => x.key)).toEqual(["a", "c"]);
    expect(r.inBatch).toEqual([{ item: expect.objectContaining({ key: "b" }), twin: "a" }]);
  });
});

describe("the title look only sees what the word filter dropped", () => {
  test("word filter yes; Claude, the person or other sources no", () => {
    expect(droppedByWords({ status: "skipped", fit: "low", source: "cli" })).toBe(true);
    expect(droppedByWords({ status: "skipped", fit: "low", source: "cli", rank_date: "2026-12-01" })).toBe(false);
    expect(droppedByWords({ status: "skipped", fit: "medium", source: "cli" })).toBe(false);
    expect(droppedByWords({ status: "new", fit: "medium", source: "cli" })).toBe(false);
    expect(droppedByWords({ status: "skipped", fit: "low", source: "radar" })).toBe(false);
  });
});

describe("criteria: a word out of a filter, or in", () => {
  const re = "\\b(senior|sr\\.?|lead|intern|internship|qa)\\b";
  test("out of a regular expression, at the start, middle or end", () => {
    for (const w of ["senior", "intern", "qa"]) {
      const p = withoutWord(re, w);
      expect(matcher(p)(w)).toBe(false);
      expect(matcher(p)("lead")).toBe(true);
    }
    expect(matcher(withoutWord(re, "intern"))("internship")).toBe(true); // only that word
  });
  test("out of a regular expression, also at the top level, between \\b or escaped", () => {
    const p = withoutWord(withWord(re, "manager"), "manager");
    expect(p).toBe(re);
    expect(withoutWord("becario|lead", "becario")).toBe("lead");
    expect(withoutWord("(lead|c\\+\\+)", "c++")).toBe("(lead)");
  });
  test("a word that is not there leaves the filter as it was", () => expect(withoutWord(re, "manager")).toBe(re));
  test("out of a list of words", () => {
    const p = withoutWord("senior, becario, lead", "becario");
    expect(p).toBe("senior, lead");
  });
  test("in: the new word lets titles through", () => {
    const inc = "\\b(graphics?|render(ing|er)?)\\b|(^|[^\\w])c\\+\\+";
    const p = withWord(inc, "programmer");
    expect(matcher(p)("Junior Audio Programmer")).toBe(true);
    expect(matcher(p)("C++ developer")).toBe(true);
    expect(matcher(p)("Accountant")).toBe(false);
    expect(withWord("graphics, render", "audio")).toBe("graphics, render, audio");
  });
});
