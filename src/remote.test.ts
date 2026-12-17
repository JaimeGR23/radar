import { expect, test } from "bun:test";
import { canApply, eligibleTerms, openToSpain, titleMatches } from "../portals/remote-boards/src/filter";
import COMPANIES_ES from "../portals/remote-boards/companies-es.json";

test("a search matches a title holding all its words, accents and order aside", () => {
  expect(titleMatches("Senior Graphics Programmer (Vulkan)", ["programmer graphics"])).toBe(true);
  expect(titleMatches("Diseñador gráfico", ["disenador grafico"])).toBe(true);
  expect(titleMatches("Gameplay Engineer", ["game engineer"])).toBe(false);
  expect(titleMatches("Anything", [])).toBe(true);
});

test("from Spain: worldwide, Europe and Spain stay; jobs only for other countries go", () => {
  const t = eligibleTerms(["Valencia, Valencia, Spain"]);
  for (const ok of ["Worldwide", "Anywhere in the World", "Europe, LATAM", "EMEA", "Spain", "Remote", "100% Remote", null])
    expect(canApply(ok, t)).toBe(true);
  for (const no of ["USA", "US Only", "Remote, Florida", "Canada Only", "Remote - US", "LATAM"]) expect(canApply(no, t)).toBe(false);
});

test("from Germany: Germany and Europe stay, Spain-only does not", () => {
  const t = eligibleTerms(["Berlin, Germany"]);
  expect(canApply("Germany", t)).toBe(true);
  expect(canApply("Europe", t)).toBe(true);
  expect(canApply("Spain", t)).toBe(false);
});

test("Spanish-contract companies: only postings open to Spain", () => {
  expect(openToSpain("Remote Spain")).toBe(true);
  expect(openToSpain("Madrid, Spain")).toBe(true);
  expect(openToSpain("Remote - Europe")).toBe(true);
  expect(openToSpain("Remote US")).toBe(false);
  expect(openToSpain("Amsterdam")).toBe(false);
  expect(COMPANIES_ES.companies.length).toBeGreaterThan(20);
  for (const c of COMPANIES_ES.companies)
    expect([
      "greenhouse",
      "lever",
      "lever-eu",
      "ashby",
      "smartrecruiters",
      "teamtailor",
      "recruitee",
      "personio",
      "breezy",
      "workable",
    ]).toContain(c.ats);
});

test("a search set for the European Union counts Europe-wide remote jobs", () => {
  const t = eligibleTerms(["European Union", "Switzerland", "Spain"]);
  expect(canApply("Europe", t)).toBe(true);
  expect(canApply("EMEA", t)).toBe(true);
  expect(canApply("USA", t)).toBe(false);
});
