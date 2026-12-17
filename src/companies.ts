/** Companies the person adds by pasting their careers page: Radar finds which job board system (ATS) the page uses,
 *  checks that its public list answers, and from then on reads that list on every search. */

export type Board = { ats: string; slug: string; host?: string; site?: string };
export type MyCompany = Board & { name: string; sector: string; added: string };

const RULES: [RegExp, (m: RegExpMatchArray) => Board | null][] = [
  [/boards-api\.greenhouse\.io\/v1\/boards\/([\w-]+)/i, m => ({ ats: "greenhouse", slug: m[1] })],
  [/greenhouse\.io\/embed\/job_board(?:\/js)?\?for=([\w-]+)/i, m => ({ ats: "greenhouse", slug: m[1] })],
  [/(?:job-)?boards(?:\.eu)?\.greenhouse\.io\/([\w-]+)/i, m => (m[1] === "embed" ? null : { ats: "greenhouse", slug: m[1] })],
  [/jobs\.eu\.lever\.co\/([\w.-]+)/i, m => ({ ats: "lever-eu", slug: m[1] })],
  [/jobs\.lever\.co\/([\w.-]+)/i, m => ({ ats: "lever", slug: m[1] })],
  [/jobs\.ashbyhq\.com\/([\w.%-]+)/i, m => (m[1] === "api" ? null : { ats: "ashby", slug: decodeURIComponent(m[1]) })],
  [/apply\.workable\.com\/(?!api\b|j\/)([\w-]+)/i, m => ({ ats: "workable", slug: m[1] })],
  [/(?:jobs|careers)\.smartrecruiters\.com\/([\w-]+)/i, m => ({ ats: "smartrecruiters", slug: m[1] })],
  [/([\w-]+(?:\.[a-z]{2})?)\.teamtailor\.com/i, m => (/^(www|app|cdn|assets)$/.test(m[1]) ? null : { ats: "teamtailor", slug: m[1] })],
  [/([\w-]+)\.recruitee\.com/i, m => (/^(www|app|cdn|assets)$/.test(m[1]) ? null : { ats: "recruitee", slug: m[1] })],
  [/([\w-]+)\.jobs\.personio\.(?:de|com)/i, m => ({ ats: "personio", slug: m[1] })],
  [/([\w-]+)\.breezy\.hr/i, m => (/^(www|app|assets)$/.test(m[1]) ? null : { ats: "breezy", slug: m[1] })],
  [
    /([\w-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([\w-]+)/,
    m => ({ ats: "workday", slug: m[1], host: `${m[1]}.${m[2]}.myworkdayjobs.com`, site: m[3] }),
  ],
];

/** The first job board system named in an address or in a page's HTML. */
export function detectBoard(text: string): Board | null {
  const s = String(text ?? "");
  for (const [re, make] of RULES) {
    for (const m of s.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
      const b = make(m);
      if (b) return b;
    }
  }
  return null;
}

/** A readable name: the page title without "Careers"/"Jobs", else the board's slug. */
export function companyName(board: Board, title?: string | null): string {
  const t = String(title ?? "")
    .replace(/\s+/g, " ")
    .split(/\s[|–—·-]\s/)
    .map(x =>
      x
        .replace(/\b(careers?|jobs?|job board|open positions|empleo|trabaja con nosotros|join us|work with us|vacantes)\b/gi, "")
        .replace(/^\W+|\W+$/g, "")
        .trim(),
    )
    .filter(x => x.length > 1)[0];
  if (t && t.length <= 40) return t;
  return (
    board.slug
      .replace(/[-_.]+/g, " ")
      .replace(/\d+$/, "")
      .trim()
      .replace(/\b\w/g, c => c.toUpperCase()) || board.slug
  );
}

export const sameBoard = (a: Board, b: Board) =>
  a.ats === b.ats && a.slug.toLowerCase() === b.slug.toLowerCase() && (a.site ?? "") === (b.site ?? "");
