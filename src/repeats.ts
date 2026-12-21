/** The same job advertised twice: several sites, the employer and its agency, or one advert repeated by an aggregator. */
const fold = (s: any) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const words = (s: any) =>
  fold(s)
    .replace(/\((?:[a-z]\s*[/|*]\s*)+[a-z]\)/g, " ")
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
const town = (place: any) => {
  const t = fold(place)
    .replace(/\(.*?\)|·.*$/g, "")
    .split(",")[0]
    .replace(/\b(greater|metropolitan|area|city|province)\b/g, "")
    .trim();
  return WIDE.has(t) ? "" : t;
};
function sameCompany(a: string, b: string) {
  const [x, y] = [a, b]
    .map(c => {
      const w = words(c);
      return w.filter(p => !LEGAL.has(p)).join(" ") || w.join(" ");
    })
    .sort((p, q) => p.length - q.length);
  return x.length > 2 && ` ${y} `.includes(` ${x} `);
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
export const titleKey = (j: any) => words(j.title).join(" ");
/** Same title and place. With another company name, many different employers look like this: then the text decides. */
export const maybeSame = (a: any, b: any) =>
  titleKey(a) === titleKey(b) && (!town(a.location) || !town(b.location) || town(a.location) === town(b.location));
export const sameAd = (a: any, b: any) => maybeSame(a, b) && (sameCompany(a.company, b.company) || alike(a.print, b.print));

/** The postings to hide because a better copy of them is in the list. */
export function repeated(jobs: any[]): Set<any> {
  const rank = (j: any) => (j.status === "applied" || j.tracked ? 1000 : 0) + (j.alerted ? 500 : 0) + (Number(j.rank_score) || 0),
    hide = new Set<any>(),
    kept = new Map<string, any[]>();
  for (const j of [...jobs].sort((a, b) => rank(b) - rank(a))) {
    const k = titleKey(j),
      same = kept.get(k) ?? [];
    if (!k) continue;
    if (same.some(o => sameAd(o, j))) hide.add(j);
    else kept.set(k, [...same, j]);
  }
  return hide;
}
