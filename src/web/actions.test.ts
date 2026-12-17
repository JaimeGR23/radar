import { expect, test } from "bun:test";
import { between } from "./pick";
// Which chat actions apply at once, taken from 11-chat.js as it is.
const src = await Bun.file(new URL("./11-chat.js", import.meta.url)).text();
const body = between(src, "AUTO", "sortJobs2");
const { autoApply, readOthers } = new Function(body + "\nreturn { autoApply, readOthers };")();

test("asked for in a plain chat, the profile, the search and a rule are saved at once", () => {
  for (const type of ["set_profile", "set_search", "remember", "keep_fact", "set_availability", "run_search", "open_profile"])
    expect(autoApply({ type }, readOthers("I'd rather work from home", 0))).toBe(true);
});
test("after the answer read a posting or a page, changes to what Radar keeps wait for a click", () => {
  const read = readOthers("is this one good? https://jobs.example.com/1", 0);
  expect(read).toBe(true);
  expect(readOthers("tell me about Acme", 2)).toBe(true);
  for (const type of ["set_profile", "set_search", "remember", "keep_fact", "set_availability"])
    expect(autoApply({ type }, read)).toBe(false);
  for (const type of ["open_profile", "open_documents", "forget", "forget_fact", "sort_jobs"]) expect(autoApply({ type }, read)).toBe(true);
  expect(autoApply({ type: "set_status" }, false)).toBe(false); // never automatic
});
