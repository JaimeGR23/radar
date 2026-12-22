/** The same job advertised twice: several sites, the employer and its agency, or one advert repeated by an aggregator. */
const fold = (s: any) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const words = (s: any) =>
  fold(s)
    .replace(
      /\((?:(?:[a-z]|nb)\s*[/|*,]\s*)+(?:[a-z]|nb)\)|[([](?:all genders?|gn|mwd|fmd|remote)[)\]]|(?<![\p{L}\p{N}])(?:[mwfdxh]\s*[/|*]\s*)+[mwfdxh](?![\p{L}\p{N}+#])/gu,
      " ",
    )
    .match(/[\p{L}\p{N}+#]+/gu) ?? []; // "(m/w/d)" says nothing about the job
const LEGAL = new Set([
  "inc",
  "ltd",
  "llc",
  "gmbh",
  "sl",
  "sa",
  "slu",
  "ab",
  "bv",
  "ag",
  "plc",
  "the",
  "group",
  "grupo",
  "studio",
  "studios",
  "entertainment",
  "games",
]);
const WIDE = new Set(["", "remote", "remoto", "remota", "worldwide", "europe", "europa", "european union", "union europea", "emea"]);
for (const lang of ["en", "es", "de", "fr", "pt", "it"]) {
  const names = new Intl.DisplayNames(lang, { type: "region", fallback: "none" });
  for (let a = 65; a < 91; a++)
    for (let b = 65; b < 91; b++) {
      const n = names.of(String.fromCharCode(a, b));
      if (n) WIDE.add(fold(n));
    }
}
const oneTown = (place: string) => {
  const t = place
    .replace(/\(.*?\)|·.*$/g, "")
    .split(",")[0]
    .replace(/\b(greater|metropolitan|area|city|province)\b/g, "")
    .trim();
  return WIDE.has(t) ? "" : t;
};
/** What a function answers for a text, kept: the same few thousand titles and places are compared again and again. */
function kept<T>(fn: (text: string) => T): (text: any) => T {
  const had = new Map<string, T>();
  return text => {
    const k = String(text ?? "");
    let v = had.get(k);
    if (v === undefined) {
      if (had.size > 50000) had.clear();
      had.set(k, (v = fn(k)));
    }
    return v;
  };
}
/** The towns of a posting ("Berlin; Paris" has two); none when it only says a country, or remote. */
const townsIn = kept(place => {
  const all = fold(place)
    .split(/\s*[;|]\s*/)
    .map(oneTown);
  return all.every(Boolean) ? all : [];
});
const companyWords = kept(c => {
  const w = words(c);
  return w.filter(p => !LEGAL.has(p)).join(" ") || w.join(" ");
});
/** A company's name with nothing between its letters ("Qube Research & Technologies", "Quberesearchandtechnologies"). */
const companyKey = kept(c =>
  companyWords(c)
    .replace(/ (and|und|et|y) /g, " ")
    .replace(/ /g, "")
    .replace(/and/g, ""),
);
function sameCompany(a: string, b: string) {
  const [x, y] = [companyWords(a), companyWords(b)].sort((p, q) => p.length - q.length);
  return (x.length > 2 && ` ${y} `.includes(` ${x} `)) || (companyKey(a).length > 3 && companyKey(a) === companyKey(b));
}
/** A short summary of a text: two adverts with nearly the same words get nearly the same numbers. */
export function print(text: string): number[] {
  const w = words(text.slice(0, 8000));
  if (w.length < 60) return [];
  const min = new Array(24).fill(0xffffffff);
  for (let i = 0; i + 4 <= w.length; i++) {
    const s = w.slice(i, i + 4).join(" ");
    for (let k = 0; k < min.length; k++) {
      const h = Bun.hash.xxHash32(s, k);
      if (h < min[k]) min[k] = h;
    }
  }
  return min;
}
export const alike = (a?: number[], b?: number[]) => !!a?.length && !!b?.length && a.filter((x, i) => x === b[i]).length >= a.length * 0.4;
/** A title's words in any order, whole and without its last part ("... - Musterstadt"), which may be only the town. */
const titleParts = kept(title => {
  const key = (t: string) => words(t).sort().join(" "),
    m = /^(.*\S)(?:\s+[-–—|·]\s+|,\s+|\s+in\s+|\s*\()([^,|·()]+)\)?\s*$/i.exec(title);
  return { whole: key(title), base: m ? key(m[1]) : "", tail: m ? fold(m[2]).trim() : "" };
});
/** The job a title names. Some employers post one job once per town and write the town in the title: it is left out when
 *  it is the posting's own town or one of `towns` (other towns where that company has postings). */
export function titleKey(j: any, towns?: Set<string>): string {
  const t = titleParts(j.title);
  return t.base && (townsIn(j.location).includes(t.tail) || towns?.has(t.tail)) ? t.base : t.whole;
}
/** Each company's towns, from every stored posting: what tells a town from a speciality at the end of a title. */
export type Towns = (company: any) => Set<string> | undefined;
export function companyTowns(seen: Record<string, any>): Towns {
  const by = new Map<string, Set<string>>();
  for (const v of Object.values(seen)) {
    const k = companyKey(v.company);
    if (!k) continue;
    let s = by.get(k);
    if (!s) by.set(k, (s = new Set()));
    for (const t of townsIn(v.location)) s.add(t);
  }
  return c => by.get(companyKey(c));
}
/** Same title and place. With another company name, many different employers look like this: then the text decides. */
export function maybeSame(a: any, b: any) {
  if (titleKey(a) !== titleKey(b)) return false;
  const x = townsIn(a.location),
    y = townsIn(b.location);
  return !x.length || !y.length || x.some(t => y.includes(t));
}
export const sameAd = (a: any, b: any) => maybeSame(a, b) && (sameCompany(a.company, b.company) || alike(a.print, b.print));
/** One company's job, in whatever town. */
export const sameRole = (a: any, b: any, towns?: Towns) =>
  !!companyKey(a.company) &&
  companyKey(a.company) === companyKey(b.company) &&
  titleKey(a, towns?.(a.company)) === titleKey(b, towns?.(b.company));

/** The postings that are a copy of a better one in the list, each with the one that stays: the same advert, or the same
 *  company's same job in another town. */
export function copies(jobs: any[], towns: Towns = companyTowns(jobs as any)): Map<any, any> {
  const rank = (j: any) => (j.status === "applied" || j.tracked ? 1000 : 0) + (j.alerted ? 500 : 0) + (Number(j.rank_score) || 0),
    out = new Map<any, any>(),
    stay = new Map<string, any[]>();
  for (const j of [...jobs].sort((a, b) => rank(b) - rank(a))) {
    const k = titleKey(j, towns(j.company));
    if (!k) continue;
    const same = stay.get(k) ?? [],
      first = same.find(o => sameAd(o, j) || sameRole(o, j, towns));
    if (first) out.set(j, first);
    else stay.set(k, [...same, j]);
  }
  return out;
}
/** The postings to hide because a better copy of them is in the list. */
export const repeated = (jobs: any[]): Set<any> => new Set(copies(jobs).keys());

/** Whether a posting is a copy of one the person dismissed since `since`: found on another site or posted again, it has
 *  another key, and came back to the list (2026-12-23). Another town's is not a copy. */
export function dismissedBefore(seen: Record<string, any>, since: string): (j: any) => boolean {
  const by = new Map<string, any[]>();
  for (const v of Object.values<any>(seen)) {
    // dismissed by them, or a copy that went with one they dismissed ("was")
    if (v.status !== "skipped" || !(v.human === "dismissed" || v.was) || (v.human_at ?? v.first_seen ?? "") < since) continue;
    const k = titleKey(v);
    by.set(k, [...(by.get(k) ?? []), v]);
  }
  return j => (by.get(titleKey(j)) ?? []).some(v => v !== j && sameAd(v, j));
}
