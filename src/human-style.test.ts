import { expect, test } from "bun:test";
import { HUMAN_STYLE } from "./human-style";

test("every prompt that writes in the person's name carries the style rules", async () => {
  for (const f of ["mail.ts", "follow-ups.ts", "chats.ts", "assistant.ts"])
    expect(await Bun.file(`${import.meta.dir}/${f}`).text()).toContain("HUMAN_STYLE");
  expect(HUMAN_STYLE).toContain("I hope you're doing well");
  expect(HUMAN_STYLE).not.toMatch(/\{\{|undefined/);
});
