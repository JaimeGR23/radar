/** Reads one job posting page: public recruiting APIs first, else the page itself if its robots.txt allows it. */
export type PostingText = { text: string | null; location: string | null; closed: boolean; source: string; error?: string | null };
const MAX = 12000;
const UA = { "user-agent": "Mozilla/5.0 (compatible; Radar job search; personal use)", "accept-language": "en,es;q=0.8" };
const get = (url: string, ms = 20000) => fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(ms) });
class Gone extends Error {}
async function getJson(url: string): Promise<any> {
  const r = await get(url);
  if ([404, 410].includes(r.status)) throw new Gone("closed");
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const cp = (n: number) => { try { return String.fromCodePoint(n); } catch { return ""; } };
const unescapeHtml = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, x, n) => d ? cp(+d) : x ? cp(parseInt(x, 16)) : ENT[n.toLowerCase()] ?? m);
export function stripHtml(s: string): string {
  return unescapeHtml(String(s ?? "").replace(/<(script|style|noscript|nav|footer|header|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\r\f\v ]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim();
}
async function fromAts(url: string): Promise<{ text: string; location: string | null } | null> {
  let m = /^https:\/\/(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/([\w-]+)\/jobs\/(\d+)/.exec(url);
  if (m) { const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${m[1]}/jobs/${m[2]}`); return { text: stripHtml(unescapeHtml(d.content ?? "")), location: d.location?.name ?? null }; }
  m = /^https:\/\/jobs(\.eu)?\.lever\.co\/([\w.-]+)\/([0-9a-f-]{36})/.exec(url);
  if (m) {
    const d = await getJson(`https://api${m[1] ?? ""}.lever.co/v0/postings/${m[2]}/${m[3]}`);
    return { text: [d.descriptionPlain, ...(d.lists ?? []).map((l: any) => `${l.text}\n${stripHtml(l.content)}`), d.additionalPlain].filter(Boolean).join("\n\n"), location: d.categories?.location ?? null };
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
    return { text: Object.values<any>(d.jobAd?.sections ?? {}).map(s => stripHtml(s?.text ?? "")).join("\n\n").trim(), location: [d.location?.city, d.location?.country?.toUpperCase()].filter(Boolean).join(", ") || null };
  }
  m = /^https:\/\/europa\.eu\/eures\/portal\/jv-se\/jv-details\/([\w=-]+)/.exec(url);
  if (m) { const d = await getJson(`https://europa.eu/eures/api/jv-searchengine/public/jv/id/${m[1]}?lang=es`), v: any = Object.values(d.jvProfiles ?? {})[0]; return { text: stripHtml(v?.description ?? ""), location: null }; }
  return null;
}
/** robots.txt for the "*" agent: the longest matching rule wins, Allow wins ties. */
export function robotsAllows(txt: string, path: string): boolean {
  let applies = false, inAgents = false, best = -1, ok = true;
  for (const raw of txt.split(/\r?\n/)) {
    const m = /^\s*(user-agent|allow|disallow)\s*:\s*([^#]*)/i.exec(raw); if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === "user-agent") { if (!inAgents) applies = false; inAgents = true; if (v === "*") applies = true; continue; }
    inAgents = false; if (!applies || !v) continue;
    const re = new RegExp("^" + v.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*"));
    if (re.test(path) && (v.length > best || (v.length === best && k === "allow"))) { best = v.length; ok = k === "allow"; }
  }
  return ok;
}
async function allowed(url: string): Promise<boolean> {
  const u = new URL(url), r = await get(`${u.origin}/robots.txt`, 10000);
  if (r.status >= 500) return false;
  return !r.ok || robotsAllows(await r.text(), u.pathname + u.search);
}
function findPosting(n: any): any {
  if (Array.isArray(n)) { for (const x of n) { const r = findPosting(x); if (r) return r; } return null; }
  if (!n || typeof n !== "object") return null;
  if ([n["@type"]].flat().includes("JobPosting")) return n;
  return findPosting(n["@graph"]) ?? findPosting(n.mainEntity);
}
export async function readPosting(url: string): Promise<PostingText> {
  const fail = (error: string, closed = false): PostingText => ({ text: null, location: null, closed, source: "web", error });
  try {
    const ats = await fromAts(url);
    if (ats) return { text: ats.text.slice(0, MAX) || null, location: ats.location, closed: false, source: "ats-api" };
    if (!await allowed(url)) return fail("robots.txt");
    const r = await get(url);
    if (!r.ok) return fail(`HTTP ${r.status}`, [404, 410].includes(r.status));
    if (r.url !== url && new URL(r.url).host !== new URL(url).host && !await allowed(r.url)) return fail("robots.txt");
    const html = await r.text();
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
      let jp: any; try { jp = findPosting(JSON.parse(m[1])); } catch { continue; }
      const text = jp && stripHtml(unescapeHtml(jp.description ?? "")); if (!text) continue;
      const a = [jp.jobLocation].flat()[0]?.address, country = a?.addressCountry?.name ?? a?.addressCountry;
      const place = typeof a === "string" ? a : [a?.addressLocality, country].filter(Boolean).join(", ");
      return { text: text.slice(0, MAX), location: [/TELECOMMUTE/i.test(jp.jobLocationType ?? "") ? "Remote" : "", place].filter(Boolean).join(" · ") || null, closed: false, source: "jsonld" };
    }
    const text = stripHtml(html);
    return text.length < 300 ? fail("almost no text") : { text: text.slice(0, MAX), location: null, closed: false, source: "page" };
  } catch (e: any) { return fail(String(e?.message ?? e), e instanceof Gone); }
}
