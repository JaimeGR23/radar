import { expect, test } from "bun:test";
import { NOTHING_WAITS, waitAlso } from "./triage";
import { onceFlags } from "./claude";

test("what is asked for during a triage waits: postings by key add up, the widest scope stays", () => {
  let w = waitAlso(NOTHING_WAITS, "keys", ["a", "b"]);
  w = waitAlso(w, "fresh");
  w = waitAlso(w, "keys", ["b", "c"]); // the same posting asked for twice is judged once
  w = waitAlso(w, "all");
  w = waitAlso(w, "fresh"); // narrower than what already waits
  expect(w).toEqual({ scope: "all", keys: ["a", "b", "c"] });
  expect(NOTHING_WAITS).toEqual({ scope: null, keys: [] }); // never changed in place
});

test("a one-off question keeps no copy on disk and its file tools see only the data folder", () => {
  // web tools are granted by name; file tools never are (a bare grant opens every file of the computer)
  expect(onceFlags(["WebSearch", "WebFetch", "Read"], "D:/data")).toEqual(["--tools", "WebSearch,WebFetch,Read", "--allowedTools", "WebSearch,WebFetch", "--add-dir", "D:/data", "--no-session-persistence"]);
  expect(onceFlags([], "D:/data")).toEqual(["--tools", "", "--no-session-persistence"]);
  expect(onceFlags(["WebSearch"], "D:/data")).toEqual(["--tools", "WebSearch", "--allowedTools", "WebSearch", "--no-session-persistence"]);
});
