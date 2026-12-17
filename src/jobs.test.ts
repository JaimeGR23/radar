import { describe, expect, test } from "bun:test";
import { storeFound } from "./jobs";
import { LINK_NOISE, canonUrl, classifyPosting, makeJobKey, matcher } from "./seen";
// @ts-ignore: read as text, not as a module
import CORE from "./web/02-core.js" with { type: "text" };
import { pick } from "./web/pick";

// What a search brings and how it lands in the store: the step that decides whether a posting reaches the list.
describe("storing what a search found", () => {
  const cfg: any = { include: "\\b(graphics|rendering|engine)\\b", exclude: "senior|lead" };
  const found = (portal: string, label: string, r: any) => ({ portal, label, r });

  test("a new posting the filter keeps goes on the list; one it does not keep is dropped, not lost", () => {
    const seen: Record<string, any> = {};
    const out = storeFound(
      seen,
      [
        found("linkedin", "LinkedIn · graphics", {
          title: "Graphics Programmer",
          company: "Studio",
          url: "https://www.linkedin.com/jobs/view/111111111",
          location: "Madrid, Spain",
          date: "2026-12-09",
        }),
        found("linkedin", "LinkedIn · graphics", {
          title: "Accountant",
          company: "Bank",
          url: "https://www.linkedin.com/jobs/view/222222222",
          location: "Madrid, Spain",
        }),
      ],
      ["LinkedIn · graphics"],
      cfg,
      "2026-12-10",
    );
    const good = makeJobKey("Studio", "Graphics Programmer"),
      other = makeJobKey("Bank", "Accountant");
    expect(out.freshKeys).toEqual([good]);
    expect(out.dropped).toEqual([other]);
    expect(seen[good]).toMatchObject({
      status: "new",
      fit: "medium",
      first_seen: "2026-12-10",
      posted_date: "2026-12-09",
      source: "cli",
      portal: "linkedin-search",
      q: "LinkedIn · graphics",
    });
    expect(seen[other]).toMatchObject({ status: "skipped", fit: "low" });
    expect(out.perQuery["LinkedIn · graphics"]).toEqual({ raw: 2, stored: 2, relevant: 1 });
  });

  test("what is already stored is never touched: same link (tracking aside) or the same job under its key", () => {
    const key = makeJobKey("Studio", "Graphics Programmer");
    const seen: Record<string, any> = {
      [key]: {
        title: "Graphics Programmer",
        company: "Studio",
        url: "https://boards.greenhouse.io/studio/jobs/1",
        status: "applied",
        location: "Madrid, Spain",
      },
    };
    const before = JSON.stringify(seen);
    const out = storeFound(
      seen,
      [
        found("freehire", "freehire", {
          title: "Graphics Programmer (C++)",
          company: "Studio",
          url: "https://boards.greenhouse.io/studio/jobs/1?utm_source=freehire",
        }),
        found("linkedin", "LinkedIn", {
          title: "Graphics Programmer",
          company: "Studio",
          url: "https://www.linkedin.com/jobs/view/333333333",
          location: "Madrid, Spain",
        }),
      ],
      ["freehire", "LinkedIn"],
      cfg,
    );
    expect(JSON.stringify(seen)).toBe(before);
    expect(out).toMatchObject({ unique: 0, stored: 0, freshKeys: [], dropped: [] });
    expect(out.perQuery.freehire.raw).toBe(1);
  });

  test("the same title at the same company in another town is another job, with its own key", () => {
    const key = makeJobKey("Studio", "Graphics Programmer");
    const seen: Record<string, any> = {
      [key]: { title: "Graphics Programmer", company: "Studio", url: "https://example.com/a", location: "Madrid, Spain", status: "ranked" },
    };
    const out = storeFound(
      seen,
      [
        found("linkedin", "L", {
          title: "Graphics Programmer",
          company: "Studio",
          url: "https://example.com/b",
          location: "Barcelona, Spain",
        }),
      ],
      ["L"],
      cfg,
    );
    expect(out.freshKeys.length).toBe(1);
    expect(out.freshKeys[0]).not.toBe(key);
    expect(out.freshKeys[0].startsWith(key + "-")).toBe(true);
    expect(seen[key].status).toBe("ranked");
  });

  test("two copies of one posting in the same search are stored once", () => {
    const seen: Record<string, any> = {};
    const r = { title: "Rendering Engineer", company: "Studio", url: "https://jobs.lever.co/studio/0b2b7f4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b" };
    const out = storeFound(
      seen,
      [found("freehire", "a", r), found("linkedin", "b", { ...r, url: r.url + "?lever-source=LinkedIn" })],
      ["a", "b"],
      cfg,
    );
    expect(out.stored).toBe(1);
    expect(Object.keys(seen).length).toBe(1);
  });

  test("freehire postings without the employer's link get freehire's own page; with it, they keep freehire's id", () => {
    const seen: Record<string, any> = {};
    storeFound(
      seen,
      [
        found("freehire", "f", { id: "graphics-engineer-abc123", title: "Graphics Engineer", company: "A" }),
        found("freehire", "f", {
          id: "engine-programmer-def456",
          title: "Engine Programmer",
          company: "B",
          url: "https://boards.greenhouse.io/b/jobs/9",
        }),
      ],
      ["f"],
      cfg,
    );
    expect(seen[makeJobKey("A", "Graphics Engineer")]).toMatchObject({ url: "https://freehire.me/jobs/graphics-engineer-abc123" });
    expect(seen[makeJobKey("A", "Graphics Engineer")].freehire_id).toBeUndefined();
    expect(seen[makeJobKey("B", "Engine Programmer")]).toMatchObject({
      url: "https://boards.greenhouse.io/b/jobs/9",
      freehire_id: "engine-programmer-def456",
    });
  });

  test("EURES and remote boards keep the text they gave, only for postings on the list", () => {
    const seen: Record<string, any> = {};
    storeFound(
      seen,
      [
        found("eures", "E", {
          title: "Graphics developer",
          company: "X",
          url: "https://europa.eu/eures/portal/jv-se/jv-details/1",
          description: "the text",
        }),
        found("eures", "E", {
          title: "Cook",
          company: "Y",
          url: "https://europa.eu/eures/portal/jv-se/jv-details/2",
          description: "other",
        }),
      ],
      ["E"],
      cfg,
    );
    expect(seen[makeJobKey("X", "Graphics developer")].text).toBe("the text");
    expect(seen[makeJobKey("Y", "Cook")].text).toBeUndefined();
  });

  test("a result without a title is counted but not stored; a search label it did not know is counted too", () => {
    const seen: Record<string, any> = {};
    const out = storeFound(seen, [found("linkedin", "late page", { title: "", company: "A", url: "https://example.com/x" })], [], cfg);
    expect(out.stored).toBe(0);
    expect(out.perQuery["late page"]).toEqual({ raw: 1, stored: 0, relevant: 0 });
  });
});

describe("the word filter", () => {
  test("plain words match whole words, without accents or case", () => {
    const m = matcher("becario, programador");
    expect(m("Programador gráfico")).toBe(true);
    expect(m("BECARIO de verano")).toBe(true);
    expect(m("Programadores")).toBe(false);
  });
  test("with | or ( ) it is a regular expression", () =>
    expect(matcher("\\b(graphics|render\\w*)\\b")("Senior Rendering Engineer")).toBe(true));
  test("exclude wins; with no include everything passes; a remote place is never excluded by place", () => {
    expect(classifyPosting("Senior Graphics Programmer", null, { include: "graphics", exclude: "senior" })).toBe(false);
    expect(classifyPosting("Anything at all", null, {})).toBe(true);
    expect(classifyPosting("Graphics Programmer", "Remote, Spain", { include: "graphics", excludePlaces: "spain" })).toBe(true);
    expect(classifyPosting("Graphics Programmer", "Madrid, Spain", { include: "graphics", excludePlaces: "spain" })).toBe(false);
  });
  test("a game company's programming roles count when the person opted in", () => {
    expect(classifyPosting("Tools Programmer", null, { include: "graphics" }, "Larian Studios")).toBe(false);
    expect(classifyPosting("Tools Programmer", null, { include: "graphics", companyInclude: true }, "Larian Studios")).toBe(true);
    expect(classifyPosting("Accountant", null, { include: "graphics", companyInclude: true }, "Larian Studios")).toBe(false);
  });
});

test("a link without what only tracks the visit; what says which posting it is stays", () => {
  expect(canonUrl("https://Jobs.Example.com/a/?utm_source=x&gh_jid=42&ref=y")).toBe("https://jobs.example.com/a?gh_jid=42");
  expect(canonUrl("not a url#frag")).toBe("not a url");
});

test("the window compares links exactly as the engine does", () => {
  const core = String(CORE);
  const noise = pick(core, ["LINK_NOISE"]),
    fn = pick(core, ["canonLinkOf"]);
  expect(String(new Function(`${noise}\nreturn LINK_NOISE;`)())).toBe(String(LINK_NOISE));
  const canonLink = new Function(`${noise}\n${fn}\nreturn canonLinkOf;`)();
  for (const u of [
    "https://stripe.com/jobs/search?gh_jid=8299649&utm_source=freehire.me",
    "https://Jobs.Example.com/a/?utm_source=x&gh_jid=42&ref=y",
    "https://x.com/p?b=2&a=1",
    "nonsense#x",
  ])
    expect(canonLink(u)).toBe(canonUrl(u));
});

test("every job site the search knows can run, and the window has a name for it in both languages", async () => {
  const { SCRAPE_PORTALS } = await import("./seen"),
    { PORTAL_CLIS } = await import("./portals");
  expect(Object.keys(PORTAL_CLIS).sort()).toEqual([...SCRAPE_PORTALS].sort());
  const line = pick(await Bun.file(import.meta.dir + "/web/04-postings.js").text(), ["PORTAL_NAMES"]);
  const [es, en] = line.match(/\{[^}]*\}/g) ?? [];
  for (const p of SCRAPE_PORTALS) for (const names of [es, en]) expect(names).toMatch(new RegExp(`[{,]\\s*"?${p}"?:\\s*"`));
});

test("the title filter: a two-level title is open at the lower level, and companies applied to before count as game companies", () => {
  const { classifyPosting, lowerLevel } = require("./seen");
  const cfg = { include: "\\b(graphics|rendering|engine)\\b", exclude: "\\b(senior|lead|backend)\\b", companyInclude: true };
  expect(lowerLevel("Mid/Senior Rendering Engineer")).toBe("Mid Rendering Engineer");
  expect(lowerLevel("Junior - Senior C++ Developer")).toBe("Junior C++ Developer");
  expect(classifyPosting("Mid/Senior Rendering Engineer", null, cfg)).toBe(true);
  expect(classifyPosting("Senior Rendering Engineer", null, cfg)).toBe(false);
  expect(classifyPosting("Senior/Lead Rendering Engineer", null, cfg)).toBe(false);
  // a programming title at a game company, named or applied to before
  expect(classifyPosting("Core Software Engineer", null, cfg, "Electronic Arts")).toBe(true);
  expect(classifyPosting("Software Eng II", null, cfg, "Sony Interactive Entertainment")).toBe(true);
  expect(classifyPosting("Software Engineer", null, cfg, "Northwind Labs GmbH")).toBe(false);
  expect(classifyPosting("Software Engineer", null, { ...cfg, gameCompanies: ["northwind labs"] }, "Northwind Labs GmbH")).toBe(true);
  expect(classifyPosting("Ingeniera de Software", null, { ...cfg, gameCompanies: ["northwind labs"] }, "Northwind Labs")).toBe(true);
  expect(classifyPosting("Accountant", null, { ...cfg, gameCompanies: ["northwind labs"] }, "Northwind Labs")).toBe(false);
  expect(
    classifyPosting("Software Engineer", null, { ...cfg, companyInclude: false, gameCompanies: ["northwind labs"] }, "Northwind Labs"),
  ).toBe(false);
  expect(classifyPosting("Software Engineer", null, cfg, "Valve Systems Inc")).toBe(false); // a valve maker is not Valve
});
