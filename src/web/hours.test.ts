import { expect, test } from "bun:test";
import { pick } from "./pick";

// The window's own code for which day's hours a date follows, taken from 02-core.js as it is.
const src = await Bun.file(new URL("./02-core.js", import.meta.url)).text();
const hoursOf: (day: string, A: any) => string = new Function(
  pick(src, ["DAYS", "parseYmd", "addDaysYmd", "wdOfYmd", "WORKDAYS", "hoursOf"]) + "\nreturn hoursOf;",
)();

const A = {
  windows: {
    mon: ["07:00-08:45"],
    tue: ["07:00-08:45"],
    wed: ["08:00-21:00"],
    thu: ["07:00-08:45"],
    fri: ["16:00-22:00"],
    sat: ["10:00-14:00"],
    sun: [],
  },
  offWeek: ["wed", "fri"],
  daysOff: ["2026-12-08"],
};

test("a day off follows Saturday's hours", () => {
  expect(hoursOf("2026-12-08", A)).toBe("sat");
});
test("in a week with a day off, the remote Wednesday and the early Friday are normal workdays", () => {
  expect([hoursOf("2026-12-09", A), hoursOf("2026-12-11", A), hoursOf("2026-12-10", A)]).toEqual(["mon", "mon", "thu"]);
});
test("other weeks keep their own hours, and nothing changes without the setting", () => {
  expect([hoursOf("2026-12-16", A), hoursOf("2026-12-18", A)]).toEqual(["wed", "fri"]);
  expect(hoursOf("2026-12-09", { ...A, offWeek: [] })).toBe("wed");
  expect(hoursOf("2026-12-09", { windows: A.windows })).toBe("wed");
});
test("a day off on a weekend does not change the week", () => {
  expect(hoursOf("2026-12-09", { ...A, daysOff: ["2026-12-12"] })).toBe("wed");
});
