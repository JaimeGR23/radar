import { expect, test } from "bun:test";
import { parseSites, sitesFor, sitesPrompt } from "./sites";

const P = ["linkedin", "eures", "tecnoempleo"];

test("the advice keeps only real web addresses and portals Radar knows", () => {
  const r = parseSites(
    `Here it is: {"portals":{"linkedin":true,"eures":true,"tecnoempleo":false,"indeed":true},
    "sites":[{"name":"InfoJobs","url":"https://www.infojobs.net/jobsearch/search-results/list.xhtml?keyword=TCAE","why":"most TCAE postings in Spain"},
    {"name":"Bad","url":"javascript:alert(1)"},{"name":"Nothing","url":"not a url"},
    {"name":"LinkedIn","url":"https://www.linkedin.com/jobs","auto":"linkedin"},{"name":"Fake","url":"https://x.example","auto":"indeed"}]}`,
    P,
  );
  expect(r.portals).toEqual({ linkedin: true, eures: true, tecnoempleo: false });
  expect(r.sites.map(s => s.name)).toEqual(["InfoJobs", "LinkedIn", "Fake"]);
  expect(r.sites[1].auto).toBe("linkedin");
  expect(r.sites[2].auto).toBeUndefined();
});

test("Radar is never left with nothing to search", () => {
  expect(parseSites(`{"portals":{"linkedin":false,"eures":false},"sites":[]}`, P).portals).toEqual({ linkedin: true, eures: true });
});

test("no answer is an error, not an empty list", () => {
  expect(() => parseSites("sorry", P)).toThrow();
});

test("at most 8 sites", () => {
  const sites = Array.from({ length: 12 }, (_, i) => ({ name: `S${i}`, url: `https://s${i}.example/` }));
  expect(parseSites(JSON.stringify({ portals: { linkedin: true }, sites }), P).sites).toHaveLength(8);
});

test("the same job and place in another order or case is the same advice", () => {
  expect(sitesFor(["TCAE", "Auxiliar"], ["Valencia, Spain"], false)).toBe(sitesFor(["auxiliar ", "tcae"], ["valencia, spain"], false));
  expect(sitesFor(["TCAE"], ["Valencia"], false)).not.toBe(sitesFor(["TCAE"], ["Valencia"], true));
});

test("the prompt lists every portal", () => {
  const p = sitesPrompt(["TCAE"], ["Valencia, Spain"], false, "Spanish", P);
  for (const k of P) expect(p).toContain(`[${k}]`);
});
