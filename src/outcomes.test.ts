import { expect, test } from "bun:test";
import { outcomeOf } from "./outcomes";
import { deeperPage } from "./jobs";

const row = (status: string, date = "2026-11-01", notes = "") => ({ status, date, notes, company: "Studio", role: "Graphics Programmer" });

test("what came of an application: interview by status, event or note; rejection; silence after 30 days", () => {
  expect(outcomeOf(row("interview"), "k", [], "2026-12-10")).toBe("interview");
  expect(outcomeOf(row("applied"), "k", [{ appKey: "k", kind: "call" }], "2026-12-10")).toBe("interview");
  expect(outcomeOf(row("rejected", "2026-11-01", "Rejected after the technical interview"), "k", [], "2026-12-10")).toBe("interview");
  expect(outcomeOf(row("rejected"), "k", [], "2026-12-10")).toBe("rejected");
  expect(outcomeOf(row("applied", "2026-11-01"), "k", [], "2026-12-10")).toBe("silent");
  expect(outcomeOf(row("applied", "2026-11-20"), "k", [], "2026-12-10")).toBe("waiting");
  expect(outcomeOf(row("applied"), "k", [{ appKey: "other", kind: "interview" }], "2026-11-15")).toBe("waiting");
});

const cfg: any = { include: "\\b(graphics|rendering|engine)\\b" };
const task = (page?: number) => ({
  portal: "linkedin",
  serial: true,
  label: "LinkedIn · graphics · EU",
  args: [
    "search",
    "-q",
    "graphics",
    "-l",
    "European Union",
    "--jobage",
    "3",
    ...(page ? ["--page", String(page)] : []),
    "--format",
    "json",
  ],
});
const full = (good: number) =>
  [...Array(10)].map((_, i) => ({ title: i < good ? "Graphics Programmer" : "Accountant", url: `https://example.com/${i}` }));

test("a full LinkedIn page with new postings worth reading asks for the next page, once, up to page 3", () => {
  const planned = new Set<string>();
  const next = deeperPage(task(1), full(3), cfg, new Set(), planned)!;
  expect(next.args.slice(next.args.indexOf("--page"), next.args.indexOf("--page") + 2)).toEqual(["--page", "2"]);
  expect(deeperPage(task(1), full(3), cfg, new Set(), planned)).toBeNull(); // already planned
  const noPage = deeperPage(task(), full(3), cfg, new Set(), new Set())!;
  expect(noPage.args.slice(-4)).toEqual(["--page", "2", "--format", "json"]);
  expect(deeperPage(task(3), full(5), cfg, new Set(), new Set())).toBeNull();
});

test("no next page for a short page, for a page with little worth reading, or with only postings already seen", () => {
  expect(deeperPage(task(1), full(3).slice(0, 9), cfg, new Set(), new Set())).toBeNull();
  expect(deeperPage(task(1), full(1), cfg, new Set(), new Set())).toBeNull();
  const known = new Set(["https://example.com/0", "https://example.com/1", "https://example.com/2"]);
  expect(deeperPage(task(1), full(3), cfg, known, new Set())).toBeNull();
  expect(deeperPage({ ...task(1), portal: "freehire" }, full(5), cfg, new Set(), new Set())).toBeNull();
});
