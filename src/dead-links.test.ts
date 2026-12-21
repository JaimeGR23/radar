import { expect, test } from "bun:test";
import { roleOf } from "./jobs";
import { movedAway } from "./posting";

// 2026-12-21: a germantechjobs posting had been removed, and its link sent the person to the board's C++ search page.
test("a link that now leads to another page of the same site, one that no longer names the posting, has moved", () => {
  const gtj = "https://germantechjobs.de/jobs/Beispiel-Spiele-GmbH-C-Game-Developer-mwd---Musterstadt";
  expect(movedAway(gtj, "https://germantechjobs.de/jobs/C++/all")).toBe(true);
  expect(movedAway("https://jobs.example.com/careers?gh_jid=4567890", "https://jobs.example.com/careers")).toBe(true);
  expect(movedAway("https://example.com/jobs/1234567-graphics-programmer", "https://www.example.com/jobs")).toBe(true);
});

test("a redirect that still names the posting, or leads to another site, is not judged as moved", () => {
  // the number stays: a new title in the address, the board's new host name, a trailing slash, a language
  expect(movedAway("https://example.com/jobs/1234567-old-title", "https://example.com/jobs/1234567-new-title")).toBe(false);
  expect(movedAway("https://example.com/jobs/graphics-programmer", "https://example.com/en/jobs/graphics-programmer/")).toBe(false);
  expect(movedAway("http://example.com/jobs/graphics-programmer", "https://example.com/jobs/graphics-programmer")).toBe(false);
  // a sign-in page of the same site that keeps where it came from
  expect(movedAway("https://example.com/jobs/4567890", "https://example.com/login?next=%2Fjobs%2F4567890")).toBe(false);
  // another site: an applicant system or a sign-in, not judged here
  expect(movedAway("https://boards.greenhouse.io/acme/jobs/4567890", "https://job-boards.greenhouse.io/acme/jobs/4567890")).toBe(false);
  expect(movedAway("https://example.com/jobs/4567890", "https://login.example.org/")).toBe(false);
  // tracking numbers say nothing about the posting
  expect(movedAway("https://example.com/careers/graphics?utm_campaign=2026120", "https://example.com/careers/graphics")).toBe(false);
  // nothing that names the posting: never judged
  expect(movedAway("https://example.com/", "https://example.com/careers")).toBe(false);
});

test("the town a board adds to a title is left out, so the same job posted for another town is found", () => {
  const role = roleOf("C++ Game Developer (m|w|d) - Musterstadt", "Musterstadt");
  expect(roleOf("C++ Game Developer (m|w|d) - Beispielheim", "Beispielheim")).toBe(role);
  expect(roleOf("C++ Game Developer (m|w|d) - Neustadt am Fluss", "Neustadt am Fluss, Germany")).toBe(role);
  expect(roleOf("C++ Game Developer (m w d)", "Beispielheim am Fluss")).toBe(role);
  // another job, or a word of the title that is not the town, stays
  expect(roleOf("Softwareentwickler Spiele C++ (m|w|d)", "Beispielheim am Fluss")).not.toBe(role);
  expect(roleOf("Engine Programmer - Rendering", "Berlin")).toBe("engine programmer rendering");
});
