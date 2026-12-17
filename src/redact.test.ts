import { describe, expect, test } from "bun:test";
import { redact } from "./redact.js";

// Made-up numbers that pass their checks, and lookalikes that do not.
describe("very personal data is hidden", () => {
  test("DNI and NIE, only when the letter is right", () => {
    expect(redact("Mi DNI es 12345678Z, gracias")).toBe("Mi DNI es ⟦DNI⟧, gracias");
    expect(redact("DNI: 12.345.678-z")).toBe("DNI: ⟦DNI⟧");
    expect(redact("Ref 12345678A")).toBe("Ref 12345678A");
    expect(redact("NIE X1234567L y X-1234567-L")).toBe("NIE ⟦NIE⟧ y ⟦NIE⟧");
    expect(redact("X1234567A")).toBe("X1234567A");
  });
  test("IBAN, cards and social security numbers, only when their check passes", () => {
    expect(redact("IBAN: ES91 2100 0418 4502 0005 1332.")).toBe("IBAN: ⟦IBAN⟧.");
    expect(redact("ES9121000418450200051332")).toBe("⟦IBAN⟧");
    expect(redact("ES91 2100 0418 4502 0005 1333")).toBe("ES91 2100 0418 4502 0005 1333");
    expect(redact("Tarjeta 4111 1111 1111 1111 caduca")).toBe("Tarjeta ⟦CARD⟧ caduca");
    expect(redact("4111-1111-1111-1112")).toBe("4111-1111-1111-1112");
    expect(redact("NSS 28 12345678 40 y 28/12345678/40")).toBe("NSS ⟦SSN⟧ y ⟦SSN⟧");
    expect(redact("281234567841")).toBe("281234567841");
  });
  test("passport numbers after their word", () => {
    expect(redact("Pasaporte nº PAA123456 vigente")).toBe("Pasaporte nº ⟦PASSPORT⟧ vigente");
    expect(redact("passport number: XDC123456")).toBe("passport number: ⟦PASSPORT⟧");
    expect(redact("Bring your passport to the interview")).toBe("Bring your passport to the interview");
  });
  test("passwords and access codes after their word", () => {
    expect(redact("Tu contraseña temporal: Hj8#kd92")).toBe("Tu contraseña temporal: ⟦PASSWORD⟧");
    expect(redact("Password: hunter2!")).toBe("Password: ⟦PASSWORD⟧");
    expect(redact("Tu código de verificación es 482913.")).toBe("Tu código de verificación es ⟦CODE⟧.");
    expect(redact("Your verification code: 482913")).toBe("Your verification code: ⟦CODE⟧");
    expect(redact("Enter code 7781 to sign in")).toBe("Enter code ⟦CODE⟧ to sign in");
    expect(redact("Forgot your password? Reset it here")).toBe("Forgot your password? Reset it here");
  });
  test("links keep working without their secret part", () => {
    expect(redact("View: https://www.linkedin.com/comm/messaging/thread/2-AB==?lipi=x&otpToken=ZGY0&trk=eml")).toBe(
      "View: https://www.linkedin.com/comm/messaging/thread/2-AB==?lipi=x&trk=eml",
    );
    expect(redact("https://x.com/reset?token=abc123")).toBe("https://x.com/reset");
    expect(redact("Join https://us02web.zoom.us/j/8812345678?pwd=QWErty12")).toBe("Join https://us02web.zoom.us/j/8812345678?pwd=QWErty12");
    expect(redact("https://x.com/a/4111111111111111/b")).toBe("https://x.com/a/4111111111111111/b");
  });
  test("what is useful stays", () => {
    const keep =
      "Llámame al +34 600 123 456 o escribe a ana@acme.com. Entrevista el 2026-12-16 a las 13:00, salario 45.000 €, oficina en Calle Mayor 12, pedido 1234567890123.";
    expect(redact(keep)).toBe(keep);
    expect(redact("")).toBe("");
    expect(redact(undefined as any)).toBe("");
  });
});

describe("where it applies", () => {
  test("the text of an email, so Claude, the screen and the copy never get it", () => {
    const { mailText } = require("./mail");
    expect(mailText("Content-Type: text/plain\r\n\r\nAdjunto mi DNI 12345678Z y mi IBAN ES9121000418450200051332.")).toBe(
      "Adjunto mi DNI ⟦DNI⟧ y mi IBAN ⟦IBAN⟧.",
    );
  });
  test("pasted LinkedIn chats and LinkedIn's export", () => {
    const { parseMessagesCsv } = require("./chats"),
      { parseCsv } = require("./store");
    const csv =
      "CONVERSATION ID,FROM,SENDER PROFILE URL,DATE,CONTENT\nt1,Ana,https://www.linkedin.com/in/ana,2026-12-07 07:00:00 UTC,Mi DNI es 12345678Z\n";
    expect(parseMessagesCsv(parseCsv(csv))[0].text).toBe("Mi DNI es ⟦DNI⟧");
  });
});

describe("found on a real mailbox", () => {
  test("a phone number that happens to pass the card check stays", () => {
    expect(redact("T +1 4111 1111 1111 1111")).toBe("T +1 4111 1111 1111 1111");
    expect(redact("<tel:+41111111111111111>")).toBe("<tel:+41111111111111111>");
    expect(redact("Call 411 111 111 111 1111")).toBe("Call 411 111 111 111 1111"); // phone-like groups
    expect(redact("Card 4111111111111111")).toBe("Card ⟦CARD⟧");
  });
  test("the passcode of an interview meeting stays: it is needed to join", () => {
    expect(redact("Microsoft Teams meeting\nMeeting ID: 312 555 123 45\nPasscode: Ab3dEf")).toBe(
      "Microsoft Teams meeting\nMeeting ID: 312 555 123 45\nPasscode: Ab3dEf",
    );
    expect(redact("Zoom: código de acceso 482913")).toBe("Zoom: código de acceso 482913");
    expect(redact("Your login code: 482913")).toBe("Your login code: ⟦CODE⟧");
  });
});
test("an interview link's passcode stays (Huawei-style invitation)", () => {
  expect(redact("Interview Time: 15:00\nInterview Link: https://x.zoom.us/j/1 Passcode: 482913")).toBe(
    "Interview Time: 15:00\nInterview Link: https://x.zoom.us/j/1 Passcode: 482913",
  );
});
