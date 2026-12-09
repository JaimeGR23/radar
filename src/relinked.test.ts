import { expect, test } from "bun:test";
import { relinked } from "./jobs";

// 2026-12-09: a posting read on freehire's page was then pointed at himalayas.app, which refuses readers. Without
// freehire's id it could never be read again, and the chat said it had no access to it.
test("a posting moved from freehire's page to the employer's link keeps freehire's id", () => {
  const e: any = { url: "https://freehire.me/jobs/junior-c-dev-abstract-aqggsue5" };
  relinked(e, e.url, { text: null, link: "https://himalayas.app/companies/x/jobs/junior" });
  expect(e.freehire_id).toBe("junior-c-dev-abstract-aqggsue5");
});

test("an id already kept, a link that stays on freehire, or another site: nothing changes", () => {
  const kept: any = { freehire_id: "old-id-123456" };
  relinked(kept, "https://freehire.me/jobs/new-id-123456", { text: null, link: "https://jobs.example.com/1" });
  expect(kept.freehire_id).toBe("old-id-123456");
  const same: any = {};
  relinked(same, "https://freehire.me/jobs/abc-def-123", { text: null, link: "https://freehire.me/jobs/abc-def-123?x=1" });
  expect(same.freehire_id).toBeUndefined();
  const other: any = {};
  relinked(other, "https://boards.example.com/jobs/1", { text: null, link: "https://jobs.example.com/1" });
  expect(other.freehire_id).toBeUndefined();
});
