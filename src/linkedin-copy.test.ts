import { describe, expect, test } from "bun:test";
import { mergeMsgs, parseCopy } from "./linkedin-copy";

const NOW = new Date(2026, 11, 8, 11, 0); // Tuesday 8 Dec 2026
const p2 = (n: number) => String(n).padStart(2, "0"),
  local = (s: string | undefined) => {
    if (!s) return "";
    const d = new Date(s);
    return `${"Sun Mon Tue Wed Thu Fri Sat".split(" ")[d.getDay()]} ${d.getDate()} ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[d.getMonth()]}, ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  }; // the same on every system
const LUCIA = `
Lucía Ferrer
(Lu)
1st degree connection · 1st
Consultora en Ventas Norte
Monday
Lucía Ferrer sent the following message at 8:19 AM
View Lucía’s profile Lucía Ferrer
Lucía Ferrer (Lu) 8:19 AM

Hola Sam, espero que estés bien. Quería saber si buscáis proveedores ahora mismo. Igual te puedo ayudar.
Sam Ortega sent the following message at 8:45 AM
View Sam’s profile Sam Ortega
Sam Ortega
(He/Him) 8:45 AM

Buenos días Lucía, ahora mismo no necesitamos nada, un saludo
Lucía Ferrer sent the following messages at 10:55 AM
View Lucía’s profile Lucía Ferrer
Lucía Ferrer (Lu) 10:55 AM

Te escribía por nuestro servicio de ventas. ¿Te paso un vídeo?
Seen by Lucía Ferrer at 10:55 AM.
    Reply to conversation with “Thanks Lucía” Thanks Lucía
    Reply to conversation with “👍” 👍
Maximize compose field
Send`;
const TOM = `Sam Ortega
(He/Him) 9:49 PM

Hi Tom, I applied for Tools Programmer. Is the role still open? Thanks! Sam Ortega
Tom B. sent the following message at 11:56 PM
View Tom’s profile Tom B.
Tom B.
11:56 PM

Hi Sam, I’ll call you tomorrow to arrange an interview. Thanks 
Monday
Sam Ortega sent the following message at 8:45 AM
View Sam’s profile Sam Ortega
Sam Ortega
(He/Him) 8:45 AM

Thanks! Just in case I don’t pick up. I might be in my working hours.
Today
Tom B. sent the following messages at 9:18 AM
View Tom’s profile Tom B.
Tom B.
9:18 AM

Hi Sam, 

Can you be free for an online interview on Monday at 12.30pm ?`;

describe("what is copied from a LinkedIn chat", () => {
  test("a hand selection: only the messages, who wrote each and when", () => {
    const m = parseCopy(LUCIA, "Lucía Ferrer", NOW)!;
    expect(m.map(x => [x.me, x.text.slice(0, 20), local(x.at)])).toEqual([
      [false, "Hola Sam, espero que", "Mon 7 Dec, 08:19"],
      [true, "Buenos días Lucía, a", "Mon 7 Dec, 08:45"],
      [false, "Te escribía por nues", "Mon 7 Dec, 10:55"],
    ]);
    expect(m[2].text).toBe("Te escribía por nuestro servicio de ventas. ¿Te paso un vídeo?");
  });
  test("a selection that starts in the middle, with no day for the first ones", () => {
    const m = parseCopy(TOM, "Tom B.", NOW)!;
    expect(m.map(x => [x.me, x.time ?? local(x.at)])).toEqual([
      [true, "9:49 PM"],
      [false, "11:56 PM"],
      [true, "Mon 7 Dec, 08:45"],
      [false, "Tue 8 Dec, 09:18"],
    ]);
    expect(m[3].text).toBe("Hi Sam,\n\nCan you be free for an online interview on Monday at 12.30pm ?");
    expect(m[1].text).toBe("Hi Sam, I’ll call you tomorrow to arrange an interview. Thanks");
  });
  test("LinkedIn in Spanish, dates and 24-hour times", () => {
    const m = parseCopy(
      "7 dic\nMarta Gil ha enviado el siguiente mensaje a las 18:05\nVer el perfil de Marta Gil Marta Gil\nMarta Gil 18:05\n\n¿Hablamos?\nHoy\nSam Ortega ha enviado el siguiente mensaje a las 9:00\nVer el perfil de Sam Ortega Sam Ortega\nSam Ortega 9:00\n\nClaro",
      "Marta Gil",
      NOW,
    )!;
    expect(m.map(x => [x.me, x.text, local(x.at)])).toEqual([
      [false, "¿Hablamos?", "Mon 7 Dec, 18:05"],
      [true, "Claro", "Tue 8 Dec, 09:00"],
    ]);
  });
  test("a message that is only an emoji stays; text that is not a LinkedIn chat is not read as one", () => {
    expect(
      parseCopy("Iván Mora sent the following message at 10:00 AM\nIván Mora\n10:00 AM\n\n👍", "Iván Mora", NOW)!.map(x => x.text),
    ).toEqual(["👍"]);
    expect(parseCopy("hola, ¿qué tal? nos vemos a las 12:30", "Ana", NOW)).toBeNull();
  });
  test("the whole window: the list of conversations on the left is not part of the chat", () => {
    const list = `Messaging
Conversation List
    Tom B.
    Tom B.
    9:18 AM
    9:18 AM

    Tom: Can you talk on Monday?
    . Press return to go to conversation details
    Lucía Ferrer
    Lucía Ferrer
    Dec 7

    Lucía: Te escribía
    . Active conversation . Press return to go to conversation details
    Load more conversations
`;
    expect(parseCopy(list + LUCIA, "Lucía Ferrer", NOW)!.map(x => x.text.slice(0, 8))).toEqual(["Hola Sam", "Buenos d", "Te escri"]);
    expect(parseCopy(list.replace("    Load more conversations\n", "") + LUCIA, "Lucía Ferrer", NOW)!.length).toBe(3);
  });
  test("pasting again where the first paste had no days: new ones in their place, old ones get their day", () => {
    const old = [
      { from: "Sam", me: true, text: "Hola", time: "8:45 AM" },
      { from: "Ana", me: false, text: "¿Te paso un vídeo?", time: "10:55 AM" },
    ];
    const now = parseCopy(
      `Monday
Ana sent the following message at 8:19 AM
Ana
8:19 AM

Buenas
Sam sent the following message at 8:45 AM
Sam
8:45 AM

Hola
Ana sent the following message at 10:55 AM
Ana
10:55 AM

¿Te paso un vídeo?`,
      "Ana",
      NOW,
    )!;
    const all = mergeMsgs(old, now);
    expect(all.map(x => [x.text, local(x.at)])).toEqual([
      ["Buenas", "Mon 7 Dec, 08:19"],
      ["Hola", "Mon 7 Dec, 08:45"],
      ["¿Te paso un vídeo?", "Mon 7 Dec, 10:55"],
    ]);
    expect(mergeMsgs(old, [{ from: "Ana", me: false, text: "¿Y bien?" }]).map(x => x.text)).toEqual([
      "Hola",
      "¿Te paso un vídeo?",
      "¿Y bien?",
    ]);
  });
  test("pasting again adds only the new messages", () => {
    const a = parseCopy(LUCIA, "Lucía Ferrer", NOW)!;
    const b = parseCopy(
      "Today\nLucía Ferrer sent the following message at 9:00 AM\nLucía Ferrer (Lu) 9:00 AM\n\n¿Lo has visto?",
      "Lucía Ferrer",
      NOW,
    )!;
    const all = mergeMsgs(a, [...a.slice(1), ...b]);
    expect(all.map(x => x.text.slice(0, 10))).toEqual(["Hola Sam, ", "Buenos día", "Te escribí", "¿Lo has vi"]);
  });
});

test("an answer marked as sent goes after the messages without a day", () => {
  const old = [{ from: "Ana", me: false, text: "¿Hablamos el lunes?", time: "9:18 AM" }];
  expect(
    mergeMsgs(old, [{ from: "Sam", me: true, text: "Claro, a las 19:00", at: "2026-12-08T12:00:00.000Z" }]).map(m => [m.me, m.text]),
  ).toEqual([
    [false, "¿Hablamos el lunes?"],
    [true, "Claro, a las 19:00"],
  ]);
});

describe("reactions in a selection", () => {
  test("the reaction button and its count are not part of the message", () => {
    const m = parseCopy(
      `Today\nTom B. sent the following message at 2:20 PM\nTom B.\n2:20 PM\nHey,\n\nWe will leave it as is\n\nRemove reaction\n👍\n1\n👍 1`,
      "Tom B.",
      NOW,
    )!;
    expect(m.map(x => x.text)).toEqual(["Hey,\n\nWe will leave it as is"]);
  });
});
