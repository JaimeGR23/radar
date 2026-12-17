/** Two checks on the person's own mailbox, done on this computer without Claude: the "we got your application" email
 *  (an application still drafted becomes applied) and the sign-in code or link a site emails while a form is filled.
 *  They read the mailboxes connected in Radar (mail.ts); no email text is stored. */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./root";
import { CODE_SCRIPT, DATA_DIR, HttpError, normStatus, readTracker, rowKeys } from "./store";
import { markApplied } from "./apps";
import { mailboxReady, recentMail } from "./mail";

/* ---------------- matching (pure, tested in mail-checks.test.ts) ---------------- */
export const ATS_DOMAINS = [
  "myworkday.com",
  "workday.com",
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "smartrecruiters.com",
  "eightfold.ai",
  "ashbyhq.com",
  "teamtailor.com",
  "teamtailor-mail.com",
  "workable.com",
  "workablemail.com",
  "personio.de",
  "personio.com",
  "recruitee.com",
  "jobvite.com",
  "icims.com",
  "successfactors.com",
  "sapsf.com",
  "taleo.net",
  "oraclecloud.com",
  "breezy.hr",
  "bamboohr.com",
  "join.com",
  "softgarden.de",
  "dayforcehcm.com",
  "avature.net",
  "phenom.com",
  "hibob.com",
  "factorialhr.com",
  "bizneohr.com",
];
const GENERIC = new Set(
  "games game studio studios entertainment interactive group grupo gmbh ltd limited inc corp sa sl ab as bv srl spa the and technologies technology software systems solutions digital company labs ireland spain europe".split(
    " ",
  ),
);
const fold = (s: string) => (s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** example.co.uk -> example.co.uk, jobs.example.com -> example.com */
export function registrable(host: string): string {
  const p = fold(host).split(".").filter(Boolean);
  return p.length >= 3 && ["co", "com", "org", "net", "ac"].includes(p[p.length - 2]) && p[p.length - 1].length === 2
    ? p.slice(-3).join(".")
    : p.slice(-2).join(".");
}
const senderDomain = (from: string) => /@([\w.-]+)/.exec(from || "")?.[1].toLowerCase() ?? "";
const isAts = (domain: string) => ATS_DOMAINS.some(d => domain === d || domain.endsWith("." + d));
const companyWords = (company: string) =>
  fold(company)
    .split(/[^a-z0-9]+/)
    .filter(w => w.length >= 3 && !GENERIC.has(w));
const word = (w: string, s: string) => new RegExp(`(?<![a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(s); // "king" is not in "looking"

/** Subjects of "we got your application" emails, in the languages seen so far. */
export const RECEIPT =
  /thank(s| you) for (your )?(applying|application|interest)|application (received|submitted|confirmation)|received your application|your application|applying (to|for)|applied (to|for)|application for|hemos recibido|tu candidatura|su candidatura|gracias por (tu|su) (inter[eé]s|candidatura)|deine bewerbung|ihre bewerbung|bewerbung eingegangen|votre candidature|la tua candidatura|je sollicitatie/i;
const REJECTION =
  /unfortunately|not to move forward|other candidates|regret|lamentablemente|no seguir|no continuar|leider|malheureusement/i;
export type Receipt = { from: string; subject: string; at: string; text: string };
export type Drafted = { key: string; company: string; role: string; host: string; since: string };
/** Which drafted applications these receipts confirm. One email confirms one application: when it fits several
 *  (two roles at one company) only a clear winner on role words counts. */
export function matchReceipts(apps: Drafted[], mails: Receipt[]): { key: string; subject: string; date: string }[] {
  const hits = new Map<Receipt, { key: string; score: number }[]>();
  for (const a of apps) {
    const toks = companyWords(a.company),
      hostTok = a.host ? registrable(a.host).split(".")[0] : "";
    const names = [...(toks.length ? [toks.slice(0, 2).join(" ")] : []), ...(hostTok.length >= 4 ? [hostTok] : [])];
    const roleToks = (fold(a.role).match(/[a-z0-9+]+/g) ?? ([] as string[])).filter(w => w.length >= 4).slice(0, 6);
    let best: { m: Receipt; score: number } | null = null;
    for (const m of mails) {
      if (a.since && m.at.slice(0, 10) < a.since) continue;
      const head = fold(`${m.from} ${m.subject}`).replace(/[^a-z0-9+@.]+/g, " "),
        hay = `${head} ${fold(m.text).replace(/[^a-z0-9+@.]+/g, " ")}`;
      if (REJECTION.test(fold(`${m.subject} ${m.text}`))) continue; // a rejection is not the receipt (the mail check handles rejections)
      const roleHit = roleToks.filter(t => word(t, hay)).length;
      // the company named in the sender or the subject; named only in the text it also needs a word of the role
      if (!names.some(n => word(n, head)) && !(names.some(n => word(n, hay)) && roleHit)) continue;
      if (!best || 1 + roleHit > best.score) best = { m, score: 1 + roleHit };
    }
    if (best) hits.set(best.m, [...(hits.get(best.m) ?? []), { key: a.key, score: best.score }]);
  }
  const out: { key: string; subject: string; date: string }[] = [];
  for (const [m, list] of hits) {
    list.sort((x, y) => y.score - x.score);
    if (list.length > 1 && list[0].score === list[1].score) continue;
    out.push({ key: list[0].key, subject: m.subject.slice(0, 200), date: m.at.slice(0, 10) });
  }
  return out;
}

const CODE_RX = [
  /(?:code|c[oó]digo|passcode|one[- ]time|verification|verificaci[oó]n|pin|otp|token)[^\n\d]{0,40}?\b(\d{4,8})\b/i,
  /\b(\d{4,8})\b[^\n]{0,40}?(?:is your|es tu|es su)[^\n]{0,20}(?:code|c[oó]digo|passcode|pin)/i,
  /(?:code|c[oó]digo|passcode|verification)[^\n]{0,40}?\b([A-Z0-9]{6,8})\b/,
];
/** The sign-in code or link in an email from the form's own site, or from a recruiting system writing for that company. */
export function findCode(m: Receipt, host: string, company: string): { code: string | null; link: string | null } | null {
  // a form hosted by a recruiting system (nimbus.wd3.myworkday.com) is not that system's own site: the email must name the company
  const site = registrable(host),
    shared = isAts(site),
    dom = senderDomain(m.from);
  const toks = [...companyWords(company), shared ? fold(host).split(".")[0] : site.split(".")[0]].filter(t => t.length >= 3);
  const own = !shared && registrable(dom) === site,
    hay = fold(`${m.from} ${m.subject} ${m.text}`);
  if (!own && !(isAts(dom) && toks.some(t => word(t, hay)))) return null;
  let code: string | null = null;
  for (const rx of CODE_RX) {
    const k = rx.exec(`${m.subject}\n${m.text}`);
    if (k) {
      code = k[1];
      break;
    }
  }
  let link: string | null = null;
  for (const u of m.text.match(/https:\/\/[^\s"'<>()]+/g) ?? []) {
    const uh = /^https:\/\/([^/?#]+)/.exec(u)?.[1].toLowerCase() ?? "";
    if ((registrable(uh) === site || isAts(uh)) && /login|log-in|signin|sign-in|verify|magic|auth|confirm|token|activate/i.test(u)) {
      link = u.replace(/[).,;]+$/, "");
      break;
    }
  }
  return code || link ? { code, link } : null;
}

/* ---------------- the checks ---------------- */
/** Applications still "drafted" whose receipt has arrived get marked applied by themselves.
 *  At most once every 10 minutes unless forced. */
let receiptCheck: { at: number; result: any } = { at: 0, result: null };
export async function checkConfirmations(force = false): Promise<any> {
  if (!force && Date.now() - receiptCheck.at < 10 * 60000 && receiptCheck.result) return receiptCheck.result;
  receiptCheck.at = Date.now();
  if (!mailboxReady()) return (receiptCheck.result = { error: "no-mailbox", marked: [] });
  const { rows } = readTracker(),
    keys = rowKeys(rows);
  const apps: Drafted[] = rows
    .map((r, i) => ({ r, key: keys[i] }))
    .filter(x => normStatus(x.r.status) === "drafted")
    .map(({ r, key }) => {
      let host = "";
      try {
        host = r.source ? new URL(r.source).hostname : "";
      } catch {}
      return { key, company: r.company, role: r.role, host: /linkedin\.com$/.test(host) ? "" : host, since: r.date || "" };
    });
  if (!apps.length) return (receiptCheck.result = { marked: [] });
  let mails: Receipt[];
  try {
    mails = await recentMail({ minutes: 21 * 1440, max: 80, pick: (from, subject) => RECEIPT.test(subject) || isAts(senderDomain(from)) });
  } catch (e: any) {
    return (receiptCheck.result = { error: String(e?.message ?? e).slice(0, 160), marked: [] });
  }
  const marked: any[] = [];
  for (const hit of matchReceipts(apps, mails)) {
    const a = apps.find(x => x.key === hit.key);
    if (!a) continue;
    try {
      markApplied(a.key, `email confirmation ${hit.date}`);
      marked.push({ company: a.company, role: a.role, subject: hit.subject });
    } catch {}
  }
  return (receiptCheck.result = { marked });
}

/** The form a fill run is working on: the only site whose sign-in code it may ask for. */
let activeForm: { host: string; company: string; at: number; key: string } | null = null;
/** The run asks for the code with a small script Radar writes for each form: it holds a key that opens only
 *  /api/mail/code, only for that form's site, for 3 hours (the run never sees Radar's own secret). */
const SCRIPT = join(ROOT, CODE_SCRIPT);
export { CODE_SCRIPT };
export const codesReady = () => mailboxReady();
export function noteActiveForm(message: string, port: number) {
  const m = /^\/fill-form\s+(https:\/\/\S+)/.exec(message);
  if (!m) return;
  try {
    const key = randomBytes(18).toString("hex");
    activeForm = { host: new URL(m[1]).hostname, company: /--company\s+"([^"]*)"/.exec(message)?.[1] ?? "", at: Date.now(), key };
    mkdirSync(join(DATA_DIR, "cache", "fill"), { recursive: true });
    writeFileSync(
      SCRIPT,
      `// Written by Radar for one form: prints the sign-in code or link the form's site emailed in the last 15 minutes.
try {
  const r = await fetch("http://127.0.0.1:${port}/api/mail/code", { method: "POST", headers: { "content-type": "application/json", "x-radar": "1", "x-radar-form": "${key}" }, body: "{}" });
  console.log(JSON.stringify(await r.json()));
} catch (e) { console.log(JSON.stringify({ error: "Radar is not reachable: " + e })); }
`,
    );
  } catch {}
}
export const formKeyOk = (k: string | null) =>
  !!activeForm && !!k && k.length === activeForm.key.length && timingSafeEqual(Buffer.from(k), Buffer.from(activeForm.key));
export async function loginCode(): Promise<any> {
  if (!activeForm || Date.now() - activeForm.at > 3 * 3600e3) throw new HttpError(409, "No form is being filled right now");
  if (!mailboxReady()) return { error: "no-mailbox" };
  const { host, company } = activeForm,
    site = registrable(host);
  const mails = await recentMail({
    minutes: 15,
    max: 25,
    keepCodes: true,
    pick: from => {
      const d = senderDomain(from);
      return registrable(d) === site || isAts(d);
    },
  });
  for (const m of mails) {
    const f = findCode(m, host, company);
    if (f)
      return {
        ...f,
        from: m.from.slice(0, 120),
        subject: m.subject.slice(0, 200),
        ageMin: Math.round((Date.now() - Date.parse(m.at)) / 6000) / 10,
      };
  }
  return { code: null, link: null };
}
