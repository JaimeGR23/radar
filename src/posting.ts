/** Reads one job posting page: public recruiting APIs first, else the page itself if its robots.txt allows it. */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
export type PostingText = {
  text: string | null;
  location: string | null;
  closed: boolean;
  source: string;
  error?: string | null;
  /** The link now leads to another page of the same site (a board sends a removed posting to its search page). */
  moved?: boolean;
};
const MAX = 12000;
const UA = { "user-agent": "Mozilla/5.0 (compatible; Radar job search; personal use)", "accept-language": "en,es;q=0.8" };
/** Addresses of this computer or its local network, or reserved ones: a posting's link must never lead Radar there.
 *  IPv6 forms that carry an IPv4 address inside (mapped, compatible, NAT64, 6to4) are judged by that address, and
 *  Teredo, which tunnels to an address the guard cannot see, is refused (2026 audit). */
function private4(a: number, b: number, c: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224
  );
}
/** The eight 16-bit groups of an IPv6 address (with an IPv4 tail turned into two groups), or null if it is not one. */
function groups6(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/%.*$/, "");
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (v4) {
    const n = v4.slice(1).map(Number);
    if (n.some(x => x > 255)) return null;
    s = s.slice(0, v4.index) + ((n[0] << 8) | n[1]).toString(16) + ":" + ((n[2] << 8) | n[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [],
    tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const all = [...head, ...Array(fill).fill("0"), ...tail];
  if (all.length !== 8 || all.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return all.map(g => parseInt(g, 16));
}
export function privateAddress(ip: string): boolean {
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (v4) {
    const n = v4.slice(1).map(Number);
    return n.some(x => x > 255) || private4(n[0], n[1], n[2]);
  }
  const g = groups6(ip);
  if (!g) return true; // not an address Radar understands: never go there
  const inner = (hi: number, lo: number) => private4(hi >> 8, hi & 255, lo >> 8);
  if (g.slice(0, 6).every(x => x === 0)) return true; // ::, ::1 and IPv4-compatible ::a.b.c.d
  if (g.slice(0, 5).every(x => x === 0) && g[5] === 0xffff) return inner(g[6], g[7]); // ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return g[2] === 1 || inner(g[6], g[7]); // NAT64 (64:ff9b::/96), local NAT64 (64:ff9b:1::/48)
  if (g[0] === 0x2002) return inner(g[1], g[2]); // 6to4
  if (g[0] === 0x2001 && g[1] === 0) return true; // Teredo
  if (g[0] === 0x2001 && g[1] === 0xdb8) return true; // documentation
  return (g[0] & 0xfe00) === 0xfc00 || (g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xff00) === 0xff00; // unique local, link local, multicast
}
/** Only public https addresses: no localhost, no private networks, checked on every redirect. What remains (2026 audit,
 *  #76): the name is resolved here and again by fetch, so a host that answers a public address now and a private one a
 *  moment later still gets one GET through. Closing that needs fetch to connect to the address checked here, which
 *  Bun's fetch cannot do over https; the answer is only ever read as posting text. */
export async function publicUrl(url: string): Promise<boolean> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  const addresses = isIP(host)
    ? [host]
    : await lookup(host, { all: true }).then(
        a => a.map(x => x.address),
        () => [],
      );
  return addresses.length > 0 && !addresses.some(privateAddress);
}
const MAX_BYTES = 3_000_000;
async function get(url: string, ms = 20000): Promise<Response> {
  for (let hop = 0; hop < 6; hop++) {
    if (!(await publicUrl(url))) throw new Error("address not allowed");
    const r = await fetch(url, { headers: UA, redirect: "manual", signal: AbortSignal.timeout(ms) }),
      next = r.headers.get("location");
    if (r.status < 300 || r.status >= 400 || !next) return r;
    url = new URL(next, url).href;
  }
  throw new Error("too many redirects");
}
/** A public page's HTML (same address checks as postings), or "" when it does not answer. */
export async function readPage(url: string): Promise<string> {
  const r = await get(url);
  return r.ok ? readText(r) : "";
}
/** The body as text, cut at a few megabytes: a posting is never bigger. */
async function readText(r: Response): Promise<string> {
  const reader = r.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }
  const all = Buffer.concat(parts).subarray(0, MAX_BYTES),
    charset = /charset="?([\w-]+)/i.exec(r.headers.get("content-type") ?? "")?.[1];
  try {
    return new TextDecoder((charset ?? "utf-8") as any).decode(all); // older sites still answer in windows-1252
  } catch {
    return new TextDecoder().decode(all);
  }
}
const decoded = (s: string) => {
  try {
    return decodeURIComponent(s).toLowerCase();
  } catch {
    return s.toLowerCase();
  }
};
/** What names the posting in its link: its longest number, else the last part of its path. */
function postingKey(u: URL): string | null {
  const query = [...u.searchParams].filter(([k]) => !/^(utm_|trk|ref|src|source)/i.test(k)).map(([, v]) => v);
  const nums = [u.pathname, ...query].flatMap(s => decoded(s).match(/\d{5,}/g) ?? []).sort((a, b) => b.length - a.length);
  if (nums[0]) return nums[0];
  const last = decoded(u.pathname).split("/").filter(Boolean).pop() ?? "";
  return last.length >= 4 ? last : null;
}
/** A posting link that led to another page of the same site, one that no longer names the posting: what a board does
 *  with a posting it removed (2026-12-21: germantechjobs sent a removed posting to its C++ search page). A page on
 *  another site (a sign-in, an applicant system) is not judged here. */
export function movedAway(from: string, to: string): boolean {
  let a: URL, b: URL;
  try {
    a = new URL(from);
    b = new URL(to);
  } catch {
    return false;
  }
  const host = (u: URL) => u.hostname.toLowerCase().replace(/^www\./, "");
  if (a.href === b.href || host(a) !== host(b)) return false;
  const key = postingKey(a);
  return !!key && !decoded(b.pathname + b.search).includes(key);
}
/** Whether a posting link still leads to the posting, with one request: for the moment before it is opened. */
export async function checkLink(url: string, ms = 5000): Promise<"open" | "gone" | "unknown"> {
  try {
    const r = await get(url, ms);
    r.body?.cancel().catch(() => {});
    if ([404, 410].includes(r.status) || movedAway(url, r.url)) return "gone";
    return r.ok ? "open" : "unknown";
  } catch {
    return "unknown";
  }
}
class Gone extends Error {}
async function getJson(url: string): Promise<any> {
  const r = await get(url);
  if ([404, 410].includes(r.status)) throw new Gone("closed");
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return JSON.parse(await readText(r));
}
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const cp = (n: number) => {
  try {
    return String.fromCodePoint(n);
  } catch {
    return "";
  }
};
const unescapeHtml = (s: string) =>
  s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, x, n) => (d ? cp(+d) : x ? cp(parseInt(x, 16)) : (ENT[n.toLowerCase()] ?? m)));
export function stripHtml(s: string): string {
  return unescapeHtml(
    String(s ?? "")
      .replace(/<(script|style|noscript|nav|footer|header|svg)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\r\f\v ]+/g, " ")
    .replace(/\n\s*\n+/g, "\n\n")
    .trim();
}
async function fromAts(url: string): Promise<{ text: string; location: string | null } | null> {
  let m = /^https:\/\/(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/([\w-]+)\/jobs\/(\d+)/.exec(url);
  if (m) {
    const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`);
    return { text: stripHtml(unescapeHtml(d.content ?? "")), location: d.location?.name ?? null };
  }
  m = /^https:\/\/jobs(\.eu)?\.lever\.co\/([\w.-]+)\/([0-9a-f-]{36})/.exec(url);
  if (m) {
    const d = await getJson(`https://api${m[1] ?? ""}.lever.co/v0/postings/${m[2]}/${m[3]}`);
    return {
      text: [d.descriptionPlain, ...(d.lists ?? []).map((l: any) => `${l.text}\n${stripHtml(l.content)}`), d.additionalPlain]
        .filter(Boolean)
        .join("\n\n"),
      location: d.categories?.location ?? null,
    };
  }
  m = /^https:\/\/jobs\.ashbyhq\.com\/([\w.-]+)\/([0-9a-f-]{36})/.exec(url);
  if (m) {
    const j = ((await getJson(`https://api.ashbyhq.com/posting-api/job-board/${m[1]}`)).jobs ?? []).find((x: any) => x.id === m![2]);
    if (!j) throw new Gone("closed");
    return { text: j.descriptionPlain ?? stripHtml(j.descriptionHtml), location: `${j.isRemote ? "Remote · " : ""}${j.location ?? ""}` };
  }
  m = /^https:\/\/(?:jobs|careers)\.smartrecruiters\.com\/([\w-]+)\/(\d+)/.exec(url);
  if (m) {
    const d = await getJson(`https://api.smartrecruiters.com/v1/companies/${m[1]}/postings/${m[2]}`);
    return {
      text: Object.values<any>(d.jobAd?.sections ?? {})
        .map(s => stripHtml(s?.text ?? ""))
        .join("\n\n")
        .trim(),
      location: [d.location?.city, d.location?.country?.toUpperCase()].filter(Boolean).join(", ") || null,
    };
  }
  m = /^https:\/\/europa\.eu\/eures\/portal\/jv-se\/jv-details\/([\w=-]+)/.exec(url);
  if (m) {
    const d = await getJson(`https://europa.eu/eures/api/jv-searchengine/public/jv/id/${m[1]}?lang=es`),
      v: any = Object.values(d.jvProfiles ?? {})[0];
    return { text: stripHtml(v?.description ?? ""), location: null };
  }
  return null;
}
/** robots.txt for the "*" agent: the longest matching rule wins, Allow wins ties. */
export function robotsAllows(txt: string, path: string): boolean {
  let applies = false,
    inAgents = false,
    best = -1,
    ok = true;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(raw);
    if (!m) continue;
    const k = m[1].toLowerCase(),
      v = m[2].trim();
    if (k === "user-agent") {
      if (!inAgents) applies = false;
      inAgents = true;
      if (v === "*") applies = true;
      continue;
    }
    inAgents = false;
    if (!applies || !v) continue;
    const re = new RegExp("^" + v.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"));
    if (re.test(path) && (v.length > best || (v.length === best && k === "allow"))) {
      best = v.length;
      ok = k === "allow";
    }
  }
  return ok;
}
async function allowed(url: string): Promise<boolean> {
  const u = new URL(url),
    r = await get(`${u.origin}/robots.txt`, 10000);
  if (r.status >= 500) return false;
  return !r.ok || robotsAllows(await readText(r), u.pathname + u.search);
}
function findPosting(n: any): any {
  if (Array.isArray(n)) {
    for (const x of n) {
      const r = findPosting(x);
      if (r) return r;
    }
    return null;
  }
  if (!n || typeof n !== "object") return null;
  if ([n["@type"]].flat().includes("JobPosting")) return n;
  return findPosting(n["@graph"]) ?? findPosting(n.mainEntity);
}
export async function readPosting(url: string): Promise<PostingText> {
  const fail = (error: string, closed = false): PostingText => ({ text: null, location: null, closed, source: "web", error });
  try {
    const ats = await fromAts(url);
    if (ats) return { text: ats.text.slice(0, MAX) || null, location: ats.location, closed: false, source: "ats-api" };
    if (!(await allowed(url))) return fail("robots.txt");
    const r = await get(url);
    if (movedAway(url, r.url)) {
      r.body?.cancel().catch(() => {});
      return { ...fail("moved"), moved: true }; // the page it leads to now is not the posting: its text is not the posting's
    }
    if (!r.ok) return fail(`HTTP ${r.status}`, [404, 410].includes(r.status));
    if (r.url !== url && new URL(r.url).host !== new URL(url).host && !(await allowed(r.url))) return fail("robots.txt");
    const html = await readText(r);
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      let jp: any;
      try {
        jp = findPosting(JSON.parse(m[1]));
      } catch {
        continue;
      }
      const text = jp && stripHtml(unescapeHtml(jp.description ?? ""));
      if (!text) continue;
      const a = [jp.jobLocation].flat()[0]?.address,
        country = a?.addressCountry?.name ?? a?.addressCountry;
      const place = typeof a === "string" ? a : [a?.addressLocality, country].filter(Boolean).join(", ");
      return {
        text: text.slice(0, MAX),
        location: [/TELECOMMUTE/i.test(jp.jobLocationType ?? "") ? "Remote" : "", place].filter(Boolean).join(" · ") || null,
        closed: false,
        source: "jsonld",
      };
    }
    const text = stripHtml(html);
    return text.length < 300 ? fail("almost no text") : { text: text.slice(0, MAX), location: null, closed: false, source: "page" };
  } catch (e: any) {
    return fail(String(e?.message ?? e), e instanceof Gone);
  }
}
