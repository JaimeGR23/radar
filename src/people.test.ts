import { expect, test } from "bun:test";
import { companyName, detectBoard } from "./companies";
import { companyKey, contactMatcher, parseConnections } from "./contacts";
import { parseCsv } from "./store";
import { scrapeTasks } from "./jobs";

test("a careers address or page names its job board system", () => {
  expect(detectBoard("https://job-boards.greenhouse.io/appfire")).toEqual({ ats: "greenhouse", slug: "appfire" });
  expect(detectBoard('<script src="https://boards.greenhouse.io/embed/job_board/js?for=cabify"></script>')).toEqual({
    ats: "greenhouse",
    slug: "cabify",
  });
  expect(detectBoard("https://jobs.lever.co/dlocal?location=Spain")).toEqual({ ats: "lever", slug: "dlocal" });
  expect(detectBoard("https://jobs.eu.lever.co/qonto")).toEqual({ ats: "lever-eu", slug: "qonto" });
  expect(detectBoard("https://jobs.ashbyhq.com/brainly")).toEqual({ ats: "ashby", slug: "brainly" });
  expect(detectBoard("https://apply.workable.com/booksy-1/")).toEqual({ ats: "workable", slug: "booksy-1" });
  expect(detectBoard("https://apply.workable.com/j/B66AC84197")).toBeNull();
  expect(detectBoard("https://apiuxtech.na.teamtailor.com/jobs")).toEqual({ ats: "teamtailor", slug: "apiuxtech.na" });
  expect(detectBoard("https://sequra.recruitee.com/")).toEqual({ ats: "recruitee", slug: "sequra" });
  expect(detectBoard("https://holidaypirates.jobs.personio.de/")).toEqual({ ats: "personio", slug: "holidaypirates" });
  expect(detectBoard("https://11onze.breezy.hr/")).toEqual({ ats: "breezy", slug: "11onze" });
  expect(detectBoard("https://jobs.smartrecruiters.com/ecovadis")).toEqual({ ats: "smartrecruiters", slug: "ecovadis" });
  expect(detectBoard("https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite")).toEqual({
    ats: "workday",
    slug: "nvidia",
    host: "nvidia.wd5.myworkdayjobs.com",
    site: "NVIDIAExternalCareerSite",
  });
  expect(detectBoard("https://example.com/careers")).toBeNull();
  expect(companyName({ ats: "greenhouse", slug: "x" }, "Careers | Larian Studios")).toBe("Larian Studios");
  expect(companyName({ ats: "workable", slug: "booksy-1" }, null)).toBe("Booksy");
});

const CSV = `Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing."

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Ana,García,https://www.linkedin.com/in/ana,ana@x.com,Larian Studios,Rendering Programmer,01 Dec 2026
Ben,Smith,https://www.linkedin.com/in/ben,,"Ubisoft Barcelona, S.L.",Producer,02 Dec 2026
Cy,Lee,javascript:alert(1),,EA,Engineer,03 Dec 2026
No,Company,https://www.linkedin.com/in/no,,,,03 Dec 2026
`;

test("LinkedIn's Connections.csv: name, company, position, profile; never the email", () => {
  const c = parseConnections(parseCsv(CSV));
  expect(c.length).toBe(3);
  expect(c[0]).toEqual({
    name: "Ana García",
    company: "Larian Studios",
    position: "Rendering Programmer",
    url: "https://www.linkedin.com/in/ana",
  });
  expect(JSON.stringify(c)).not.toContain("ana@x.com");
  expect(c[2].url).toBe("");
  expect(() => parseConnections(parseCsv("a,b\n1,2"))).toThrow();
});

test("a posting's company finds the people who work there", () => {
  const who = contactMatcher(parseConnections(parseCsv(CSV)));
  expect(who("Larian Studios").map(x => x.name)).toEqual(["Ana García"]);
  expect(who("Ubisoft").map(x => x.name)).toEqual(["Ben Smith"]);
  expect(who("Ubisoft Barcelona SL").map(x => x.name)).toEqual(["Ben Smith"]);
  expect(who("EA").map(x => x.name)).toEqual(["Cy Lee"]);
  expect(who("EA Sports").length).toBe(0); // short names only match exactly
  expect(who("Larianne").length).toBe(0);
  expect(companyKey("The Knot Worldwide, Inc.")).toBe("knotworldwide");
});

test("my companies are searched with the job titles when there are any", () => {
  const t = scrapeTasks({ sources: { linkedin: { enabled: false, queries: ["graphics programmer"] } } } as any, 5);
  expect(t.some(x => x.label === "My companies")).toBe(false); // none added in the test data folder
});
