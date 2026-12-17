import { expect, test } from "bun:test";
import { RECEIPT, findCode, matchReceipts, registrable } from "./mail-checks";

const app = (key: string, company: string, role: string, host = "", since = "2026-12-01") => ({ key, company, role, host, since });
const mail = (from: string, subject: string, text = "", at = "2026-12-05T10:00:00.000Z") => ({ from, subject, text, at });

test("registrable keeps the part a company owns", () => {
  expect(registrable("jobs.example.com")).toBe("example.com");
  expect(registrable("careers.example.co.uk")).toBe("example.co.uk");
  expect(registrable("example.de")).toBe("example.de");
});

test("receipt subjects in several languages, not job alerts", () => {
  for (const s of [
    "Thank you for applying to Nimbus Forge",
    "Hemos recibido tu candidatura",
    "Ihre Bewerbung bei Talwerk",
    "Votre candidature",
    "Application received: Engine Programmer",
  ])
    expect(RECEIPT.test(s)).toBe(true);
  expect(RECEIPT.test("10 new jobs for you")).toBe(false);
});

test("a receipt confirms the drafted application of the company it names", () => {
  const apps = [app("a1", "Nimbus Forge Games", "Graphics Programmer"), app("a2", "Talwerk GmbH", "C++ Developer", "jobs.talwerk.de")];
  const hits = matchReceipts(apps, [
    mail("Nimbus Forge <no-reply@greenhouse-mail.io>", "Thank you for applying to Nimbus Forge"),
    mail("Recruiting <jobs@talwerk.de>", "Ihre Bewerbung", "Vielen Dank für Ihre Bewerbung als C++ Developer"),
  ]);
  expect(hits.map(h => h.key).sort()).toEqual(["a1", "a2"]);
});

test("whole words only, rejections and older emails do not count", () => {
  const apps = [app("k", "King", "Engine Programmer"), app("n", "Nimbus Forge", "Tools Programmer", "", "2026-12-10")];
  expect(
    matchReceipts(apps, [
      mail("Talent <hello@lookingglass.example>", "Thanks for applying, we are looking forward"), // "king" inside "looking"
      mail("Nimbus Forge <jobs@nimbusforge.example>", "Your application", "Unfortunately we decided to move forward with other candidates"),
      mail("Nimbus Forge <jobs@nimbusforge.example>", "Your application", "", "2026-12-05T10:00:00.000Z"), // before the draft
    ]),
  ).toEqual([]);
});

test("one email that fits two roles at one company counts only with a clear winner", () => {
  const apps = [app("g", "Nimbus Forge", "Graphics Programmer"), app("t", "Nimbus Forge", "Tools Programmer")];
  expect(matchReceipts(apps, [mail("Nimbus Forge <jobs@nimbusforge.example>", "Your application")])).toEqual([]);
  expect(
    matchReceipts(apps, [mail("Nimbus Forge <jobs@nimbusforge.example>", "Your application: Tools Programmer")]).map(h => h.key),
  ).toEqual(["t"]);
});

test("sign-in codes come only from the form's site or a recruiting system writing for that company", () => {
  expect(
    findCode(
      mail("Nimbus <noreply@nimbusforge.example>", "Your verification code", "Your code is 482913"),
      "careers.nimbusforge.example",
      "Nimbus Forge",
    ),
  ).toEqual({ code: "482913", link: null });
  expect(
    findCode(
      mail(
        "Workday <noreply@myworkday.com>",
        "Verify your account",
        "Nimbus Forge careers: verify here https://nimbus.wd3.myworkday.com/verify?token=abc).",
      ),
      "nimbus.wd3.myworkday.com",
      "Nimbus Forge",
    ),
  ).toEqual({ code: null, link: "https://nimbus.wd3.myworkday.com/verify?token=abc" });
  expect(
    findCode(mail("Shop <deals@othershop.example>", "Your code", "Your code is 111111"), "careers.nimbusforge.example", "Nimbus Forge"),
  ).toBeNull();
  expect(
    findCode(
      mail("Workday <noreply@myworkday.com>", "Your code", "Talwerk: your code is 222222"),
      "nimbus.wd3.myworkday.com",
      "Nimbus Forge",
    ),
  ).toBeNull(); // another company's
});
