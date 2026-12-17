import { describe, expect, test } from "bun:test";
import { addNotices, chatApp, checkExport, isLinkedinMessage, linkedinNotice, parseMessagesCsv, type Chat } from "./chats";
import { parseCsv } from "./store";

// Made-up people: the shape is the one of LinkedIn's real "just messaged you" email.
const BODY = `You have 1 new message

.....................................

Ana P. (Acme Games - Global Talent Acquisition Partner)
(https://cz.linkedin.com/in/ana-perez-12ab)

View message: https://www.linkedin.com/comm/messaging/thread/2-QUJDREVGR0g=?lipi=urn%3Ali&midToken=AQ&otpToken=SECRET123&trk=eml

.....................................
This email was intended for Someone (Engineer)
Unsubscribe: https://www.linkedin.com/comm/mypreferences/u/emailunsub?otpToken=SECRET123`;
const FROM = '"Ana P. via LinkedIn" <messaging-digest-noreply@linkedin.com>';

describe("LinkedIn message emails", () => {
  test("only messages count", () => {
    expect(isLinkedinMessage(FROM, "Ana just messaged you")).toBe(true);
    expect(isLinkedinMessage("LinkedIn <messages-noreply@linkedin.com>", "Ana te ha enviado un mensaje")).toBe(true);
    expect(isLinkedinMessage("LinkedIn <messages-noreply@linkedin.com>", "48 people visited your profile")).toBe(false);
    expect(isLinkedinMessage("Bo <invitations@linkedin.com>", "I want to connect")).toBe(false);
    expect(isLinkedinMessage("LinkedIn <jobs-noreply@linkedin.com>", "Jaime, apply now to C++ Developer")).toBe(false);
    expect(isLinkedinMessage("Ana <ana@acme.com>", "Ana just messaged you")).toBe(false);
  });
  test("who, where and the clean link, never the login token", () => {
    const n = linkedinNotice(FROM, "Ana just messaged you", BODY, "2026-12-08T08:34:35.000Z")!;
    expect(n).toMatchObject({
      id: "2-QUJDREVGR0g=",
      name: "Ana P.",
      headline: "Acme Games - Global Talent Acquisition Partner",
      profile: "https://www.linkedin.com/in/ana-perez-12ab",
      url: "https://www.linkedin.com/messaging/thread/2-QUJDREVGR0g=/",
      at: "2026-12-08T08:34:35.000Z",
    });
    expect(JSON.stringify(n)).not.toContain("SECRET");
    expect(linkedinNotice(FROM, "Ana just messaged you", "You have 1 new message", "2026-12-08T08:34:35.000Z")).toBeNull();
  });
  test("an encoded thread link and a sender without a headline", () => {
    const n = linkedinNotice(
      FROM,
      "Ana just messaged you",
      "Ana\nView message: https://www.linkedin.com/comm/messaging/thread/2-QUJD%3D%3D?x=1",
      "2026-12-08T08:00:00.000Z",
    )!;
    expect(n.id).toBe("2-QUJD==");
    expect(n.name).toBe("Ana P.");
    expect(n.headline).toBe("");
    expect(n.profile).toBe("");
  });
});

const rows = [
  { key: "a", company: "onearc", sector: "Defence training (Acme Games OneArc)", notes: "", status: "rejected", date: "2026-10-01" },
  { key: "b", company: "Acme Games", sector: "", notes: "", status: "interview", date: "2026-11-06" },
  { key: "c", company: "Beta", sector: "", notes: "Recruiter: Carla Ruiz", status: "applied", date: "2026-11-10" },
  { key: "d", company: "AB", sector: "", notes: "", status: "applied", date: "2026-11-10" },
];
describe("which application", () => {
  test("the company in the headline, open applications first", () => {
    expect(chatApp({ name: "Ana P.", headline: "Acme Games - Talent Partner" }, rows)).toBe("b");
  });
  test("the person's name written in the application", () => {
    expect(chatApp({ name: "Carla Ruiz", headline: "Recruiter" }, rows)).toBe("c");
  });
  test("skills in a headline are not its company", () => {
    expect(chatApp({ name: "Jo Bo", headline: "Game Programmer | C++ | Unreal Engine & Acme Games" }, rows)).toBeNull();
    expect(chatApp({ name: "Jo Bo", headline: "Talent Partner at Acme Games | Hiring" }, rows)).toBe("b");
    expect(chatApp({ name: "Jo Bo", headline: "Reclutadora en Beta Labs" }, rows)).toBe("c");
  });
  test("nothing clear, nothing linked", () => {
    expect(chatApp({ name: "Zed", headline: "Recruiter at Gamma Labs" }, rows)).toBeNull();
    expect(chatApp({ name: "Zed", headline: "Lab manager" }, rows)).toBeNull(); // "AB" is too short to trust
  });
});

const notice = (id: string, at: string) => ({
  id,
  name: "Ana P.",
  headline: "Acme Games - Partner",
  profile: "https://www.linkedin.com/in/ana",
  url: `https://www.linkedin.com/messaging/thread/${id}/`,
  at,
});
describe("chats", () => {
  test("several emails of one conversation are one chat; a new one reopens it", () => {
    let chats = addNotices([], [notice("t1", "2026-12-07T07:00:00.000Z"), notice("t1", "2026-12-07T10:00:00.000Z")], () => "b");
    expect(chats).toHaveLength(1);
    expect(chats[0]).toMatchObject({ count: 2, at: "2026-12-07T10:00:00.000Z", first: "2026-12-07T07:00:00.000Z", appKey: "b" });
    chats = addNotices([{ ...chats[0], done: true, appKey: "x" }], [notice("t1", "2026-12-08T09:00:00.000Z")], () => "b");
    expect(chats[0]).toMatchObject({ count: 3, done: false, appKey: "x" }); // the person's own choice of application stays
    expect(addNotices(chats, [notice("t1", "2026-12-08T09:00:00.000Z")], () => null)[0].count).toBe(3); // the same email twice
  });
});

const CSV = `CONVERSATION ID,CONVERSATION TITLE,FROM,SENDER PROFILE URL,TO,RECIPIENT PROFILE URLS,DATE,SUBJECT,CONTENT,FOLDER
t1,,Ana P.,https://www.linkedin.com/in/ana,Me,https://www.linkedin.com/in/me,2026-12-07 07:00:00 UTC,,"Hi! Are you open to a role?",INBOX
t1,,Me,https://www.linkedin.com/in/me,Ana P.,https://www.linkedin.com/in/ana,2026-12-07 08:00:00 UTC,,Yes,INBOX
t1,,Ana P.,https://www.linkedin.com/in/ana,Me,https://www.linkedin.com/in/me,2026-12-07 10:00:00 UTC,,"<p>Great, call on Friday?</p>",INBOX
zz,,Bo,https://www.linkedin.com/in/bo,Me,https://www.linkedin.com/in/me,2026-12-01 10:00:00 UTC,,Hello,INBOX
`;
describe("LinkedIn's messages.csv", () => {
  const msgs = parseMessagesCsv(parseCsv(CSV));
  test("reads it", () => {
    expect(msgs).toHaveLength(4);
    expect(msgs[2]).toMatchObject({
      conv: "t1",
      from: "Ana P.",
      profile: "https://www.linkedin.com/in/ana",
      at: "2026-12-07T10:00:00.000Z",
      text: "Great, call on Friday?",
    });
    expect(() => parseMessagesCsv(parseCsv("a,b\n1,2"))).toThrow();
  });
  const base = addNotices([], [notice("t1", "2026-12-07T10:00:00.000Z")], () => null)[0];
  test("what they pasted matches", () => {
    const r = checkExport([{ ...base, text: "Ana P. 7:00\nHi! Are you open to a role?\nYou: Yes\nAna: Great, call on Friday?" }], msgs);
    expect(r.matched).toBe(1);
    expect(r.chats[0].check).toBe("same");
    expect(r.chats[0].export).toHaveLength(3);
  });
  test("they pasted less, or nothing; matched by profile when the id differs", () => {
    expect(checkExport([{ ...base, text: "Hi! Are you open to a role?" }], msgs).chats[0].check).toBe("more");
    const r = checkExport([{ ...base, id: "other-format" } as Chat], msgs);
    expect(r.matched).toBe(1);
    expect(r.chats[0].check).toBeNull();
    expect(r.chats[0].export![0].text).toBe("Hi! Are you open to a role?");
  });
});

describe("mail check", () => {
  test("LinkedIn message emails leave the batch that goes to Claude", () => {
    const { chatNotices } = require("./chats");
    const mails = [
      { from: FROM, subject: "Ana just messaged you", text: BODY, at: "2026-12-08T08:34:35.000Z" },
      { from: "Bo <bo@acme.com>", subject: "Entrevista", text: "Hola", at: "2026-12-08T09:00:00.000Z" },
      { from: FROM, subject: "Ana just messaged you", text: "no link", at: "2026-12-08T09:10:00.000Z" },
    ];
    const [notices, rest] = chatNotices(mails);
    expect(notices.map((n: any) => n.id)).toEqual(["2-QUJDREVGR0g="]);
    expect(rest.map((m: any) => m.from)).toEqual(["Bo <bo@acme.com>"]);
  });
});

describe("first look", () => {
  test("old messages found the first time are already read", () => {
    const { firstLook } = require("./chats");
    const now = Date.parse("2026-12-08T12:00:00.000Z"),
      chats = addNotices([], [notice("old", "2026-10-20T10:00:00.000Z"), notice("new", "2026-12-01T10:00:00.000Z")], () => null);
    expect(firstLook(chats, now).map((c: Chat) => [c.id, c.done])).toEqual([
      ["new", false],
      ["old", true],
    ]);
  });
});

describe("pasting again after the export", () => {
  test("the check follows the new text, also when the export writes the full name", () => {
    const { recheck } = require("./chats");
    const msgs = parseMessagesCsv(parseCsv(CSV.replace(/Ana P\./g, "Ana Pérez García")));
    const c = checkExport([{ ...addNotices([], [notice("t1", "2026-12-07T10:00:00.000Z")], () => null)[0], text: "x" }], msgs).chats[0];
    expect(recheck({ ...c, text: "Hi! Are you open to a role?" })).toBe("more");
    expect(recheck({ ...c, text: "Hi! Are you open to a role? Great, call on Friday?" })).toBe("same");
    expect(recheck({ ...c, text: undefined })).toBeNull();
  });
});

describe("dismissing a chat", () => {
  test("it goes completely; if they write again it is a new chat", () => {
    const { withoutChat } = require("./chats");
    const chats = addNotices([], [notice("t1", "2026-12-07T10:00:00.000Z"), notice("t2", "2026-12-07T11:00:00.000Z")], () => null);
    const left = withoutChat(chats, "t1");
    expect(left.map((c: Chat) => c.id)).toEqual(["t2"]);
    expect(addNotices(left, [notice("t1", "2026-12-09T10:00:00.000Z")], () => null).find(c => c.id === "t1")).toMatchObject({
      count: 1,
      first: "2026-12-09T10:00:00.000Z",
    });
  });
  test("undo brings back only a well-formed chat", () => {
    const { cleanChat } = require("./chats");
    const c = { ...addNotices([], [notice("t1", "2026-12-07T10:00:00.000Z")], () => "b")[0], text: "hola 12345678Z" };
    expect(cleanChat(c)).toMatchObject({
      id: "t1",
      name: "Ana P.",
      appKey: "b",
      text: "hola ⟦DNI⟧",
      url: "https://www.linkedin.com/messaging/thread/t1/",
    });
    expect(cleanChat({ ...c, url: "https://evil.example/x" }).url).toBe("https://www.linkedin.com/messaging/thread/t1/");
    expect(cleanChat({ ...c, id: "../../x" })).toBeNull();
    expect(cleanChat(null)).toBeNull();
  });
});

describe("whose turn it is", () => {
  const { settle, turn } = require("./chats");
  const base = addNotices([], [notice("t1", "2026-12-07T10:00:00.000Z")], () => null)[0];
  test("a new notice waits to be pasted; the last message says whose turn", () => {
    expect(base.state).toBe("new");
    expect(turn({ msgs: [{ from: "Ana P.", me: false, text: "¿Hablamos?" }] })).toBe("reply");
    expect(
      turn({
        msgs: [
          { from: "Ana P.", me: false, text: "¿Hablamos?" },
          { from: "Sam", me: true, text: "Claro" },
        ],
      }),
    ).toBe("waiting");
  });
  test('a chat saved before: its text becomes messages, and "Done" with their question pending is the person\'s turn', () => {
    const old = {
      ...base,
      state: undefined,
      done: true,
      pastedAt: "2026-12-08T10:00:00.000Z",
      text: "Ana P. sent the following message at 9:18 AM\nAna P.\n9:18 AM\n\nCan you talk on Monday?",
    };
    const c = settle(old);
    expect(c.msgs.map((m: any) => [m.me, m.text])).toEqual([[false, "Can you talk on Monday?"]]);
    expect([c.text, c.state, c.done]).toEqual([undefined, "reply", false]);
    expect(settle({ ...base, state: undefined, done: true }).state).toBe("closed");
  });
  test("they write again: back to new, the old draft goes", () => {
    const c = addNotices([{ ...base, state: "waiting", draft: "x" }], [notice("t1", "2026-12-09T10:00:00.000Z")], () => null)[0];
    expect([c.state, c.draft, c.done]).toEqual(["new", undefined, false]);
  });
});

describe("a meeting agreed in a chat", () => {
  const { cleanMeeting } = require("./chats");
  const now = Date.parse("2026-12-08T12:00:00Z");
  test("a real date to come is kept, in UTC; none, a past one or nonsense is not", () => {
    expect(cleanMeeting({ start: "2026-12-16T10:30:00+01:00", minutes: 120, what: "interview" }, now)).toEqual({
      start: "2026-12-16T09:30:00.000Z",
      minutes: 120,
      what: "interview",
    });
    expect(cleanMeeting({ start: "", minutes: 0, what: "" }, now)).toBeNull();
    expect(cleanMeeting({ start: "2026-12-01T10:00:00Z", minutes: 60, what: "x" }, now)).toBeNull();
    expect(cleanMeeting({ start: "mañana", minutes: 60, what: "x" }, now)).toBeNull();
    expect(cleanMeeting({ start: "2026-12-16T10:30:00Z", minutes: 9999, what: "x" }, now).minutes).toBe(600);
  });
});

test("a message saved with LinkedIn's reaction button loses it", () => {
  const { settle } = require("./chats");
  const c = settle({
    id: "x",
    name: "Tom B.",
    state: "waiting",
    msgs: [{ from: "Tom B.", me: false, text: "Hey,\n\nWe will leave it as is\n\nRemove reaction" }],
  });
  expect(c.msgs[0].text).toBe("Hey,\n\nWe will leave it as is");
});

test("a chat added by hand takes LinkedIn's email when it comes, without a second chat", () => {
  const { addNotices } = require("./chats");
  const hand = {
    id: "hand-abc",
    name: "Sam Ortega",
    headline: "",
    profile: "",
    url: "",
    at: "2026-12-01T10:00:00.000Z",
    first: "2026-12-01T10:00:00.000Z",
    count: 0,
    appKey: null,
    state: "reply",
    msgs: [{ from: "Sam Ortega", me: false, text: "Hi" }],
  };
  const out = addNotices(
    [hand],
    [
      {
        id: "2-XYZ",
        name: "Sam Ortega",
        headline: "Recruiter",
        profile: "",
        url: "https://www.linkedin.com/messaging/thread/2-XYZ/",
        at: "2026-12-05T10:00:00.000Z",
      },
    ],
    () => null,
  );
  expect(out.length).toBe(1);
  expect(out[0]).toMatchObject({
    id: "2-XYZ",
    state: "new",
    headline: "Recruiter",
    url: "https://www.linkedin.com/messaging/thread/2-XYZ/",
  });
  expect(out[0].msgs.length).toBe(1);
});

describe("fixes from the audit", () => {
  const { cleanMeeting } = require("./chats");
  test("a meeting keeps nothing from before but what Claude read", () => {
    expect(
      cleanMeeting({ start: "2027-01-10T10:00:00Z", minutes: 30, what: "call", eventId: "ev-1" }, Date.parse("2027-01-01T00:00:00Z")),
    ).toEqual({ start: "2027-01-10T10:00:00.000Z", minutes: 30, what: "call" });
  });
});
