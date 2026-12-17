/** Where to look for a job: before the first search for a kind of job, Claude looks up which job sites really carry
 *  it in that place (a nursing assistant in Valencia and a graphics programmer in Berlin use different sites). The
 *  ones Radar can search on its own are switched on or off; the others become links with the search already typed. */

export type Site = { name: string; url: string; why: string; auto?: string };
export type SitesDoc = { for: string; at: string; sites: Site[]; portals: Record<string, boolean> };

/** What the advice depends on: if any of it changes, the sites are chosen again. */
export const sitesFor = (jobs: string[], places: string[], remote: boolean) =>
  JSON.stringify([jobs.map(j => j.trim().toLowerCase()).sort(), places.map(p => p.trim().toLowerCase()).sort(), !!remote]);

export const PORTAL_INFO: Record<string, string> = {
  linkedin: "LinkedIn, every kind of job, every country",
  eures: "EURES: the public employment services of Europe (in Spain, SEPE and the regional ones), every trade",
  tecnoempleo: "Tecnoempleo: IT and software jobs in Spain only",
  freehire: "freehire: software and tech jobs, mostly remote or in tech hubs",
  "company-boards": "the careers pages of about 200 video game studios",
  workwithindies: "Work With Indies: independent video game studios",
  gamesjobsindex:
    "Games Jobs Index: the careers pages of about 1,000 video game studios worldwide, every trade in games (programming, art, design, production, QA, localisation); only for people who want to work in video games",
  "remote-boards":
    "remote-only job boards (Remote OK, Remotive, We Work Remotely, Working Nomads), mostly tech, marketing, support and design, plus companies that hire remotely on a Spanish contract (only for people in Spain)",
};

export function sitesPrompt(jobs: string[], places: string[], remote: boolean, language: "Spanish" | "English", portals: string[]): string {
  return [
    `Someone is looking for this work: ${jobs.join("; ")}.`,
    `Where: ${places.join("; ") || "(no place given)"}${remote ? ", remote also works" : ""}.`,
    "",
    "Find out, with a few web searches, which websites really carry the most and best postings for THIS kind of job in THIS place: big general job sites, sites for this trade or sector, public job boards and public exam lists (bolsas de empleo) when they matter for the trade, and the careers page of the two or three employers who hire the most people for it there. Prefer what people in that trade actually use; leave out sites that rarely have these postings.",
    "",
    "Radar can search these on its own (the key in brackets):",
    ...portals.map(k => `- [${k}] ${PORTAL_INFO[k] ?? k}`),
    "",
    `Reply with ONLY this JSON (${language} text, short):`,
    '{"portals":{"<every key above>":true|false},"sites":[{"name":"site name","url":"https://… the search results page with the job and place already filled in when the site allows it, else its jobs page","why":"max 15 words: what you find there for this job","auto":"<key above if Radar searches it on its own, else omit>"}]}',
    "Put the best site first. At most 8 sites. Turn a portal on only if it really carries this job in this place. Use only addresses you have seen in your searches; never invent one.",
  ].join("\n");
}

/** Claude's answer, kept only where it is safe and makes sense: web addresses only, portals Radar knows. */
export function parseSites(text: string, portals: string[]): { sites: Site[]; portals: Record<string, boolean> } {
  const m = String(text ?? "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude did not answer with the list of sites");
  const raw = JSON.parse(m[0]);
  const sites: Site[] = [];
  for (const s of Array.isArray(raw.sites) ? raw.sites : []) {
    let url: URL;
    try {
      url = new URL(String(s?.url ?? ""));
    } catch {
      continue;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue;
    const name = String(s?.name ?? url.hostname)
      .trim()
      .slice(0, 60)
      .trim();
    if (!name) continue;
    if (sites.some(x => new URL(x.url).hostname === url.hostname && x.name === name)) continue;
    const auto = portals.includes(s?.auto) ? s.auto : undefined;
    sites.push({
      name,
      url: url.href,
      why: String(s?.why ?? "")
        .trim()
        .slice(0, 160),
      ...(auto ? { auto } : {}),
    });
    if (sites.length >= 8) break;
  }
  const out: Record<string, boolean> = {};
  for (const k of portals) if (typeof raw.portals?.[k] === "boolean") out[k] = raw.portals[k];
  if (!Object.values(out).some(Boolean)) {
    if (portals.includes("linkedin")) out.linkedin = true;
    if (portals.includes("eures")) out.eures = true;
  } // never leave Radar with nothing to search
  return { sites, portals: out };
}
