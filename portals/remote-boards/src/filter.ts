// Which remote postings fit: the title asked for, and an employer who can hire where the person lives.

import { EU_TERMS } from "../../company-boards/src/helpers.js";

export const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const words = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean);

/** A search ("graphics programmer") matches a title holding all its words, in any order; one search of the list is enough. */
export function titleMatches(title: string, queries: string[]): boolean {
  if (!queries.length) return true;
  const have = new Set(words(title));
  return queries.some(q => {
    const w = words(q);
    return w.length > 0 && w.every(x => have.has(x));
  });
}

const ANYWHERE = ["worldwide", "anywhere", "global", "international", "world"];
const REMOTE_WORDS = new Set([
  "100",
  "fully",
  "remote",
  "remoto",
  "remota",
  "wfh",
  "work",
  "from",
  "home",
  "first",
  "friendly",
  "only",
  "position",
  "teletrabajo",
]);
export const SPAIN = ["spain", "espana", "madrid", "barcelona", "valencia", "sevilla", "malaga", "bilbao", "zaragoza", "spanish"];
export const EUROPE = ["europe", "european union", "eu", "emea", "eea", "cet", "cest", "eur", "european"];

/** The words that say someone living in these places can be hired. */
export function eligibleTerms(from: string[]): string[] {
  const countries = from.map(p => fold(p.split(",").pop() ?? p).trim()).filter(Boolean);
  const t = new Set([...ANYWHERE, ...countries]);
  if (countries.some(c => SPAIN.includes(c))) SPAIN.forEach(x => t.add(x));
  if (countries.some(c => SPAIN.includes(c) || EU_TERMS.includes(c) || EUROPE.includes(c))) EUROPE.forEach(x => t.add(x));
  return [...t];
}

/** No place written means the board did not restrict it: kept, and Claude reads the text when it sorts. */
export function canApply(location: string | null, terms: string[]): boolean {
  if (!location || !terms.length) return true;
  const have = ` ${words(location).join(" ")} `;
  if (!have.split(" ").filter(w => w && !REMOTE_WORDS.has(w)).length) return true; // only "Remote": no country named
  return terms.some(t => have.includes(` ${t} `));
}

/** Postings of the Spanish-contract companies: only those open to Spain (or remote in Europe). */
export function openToSpain(location: string | null): boolean {
  const l = ` ${words(location ?? "").join(" ")} `;
  return SPAIN.some(x => l.includes(` ${x} `)) || (/ (remote|remoto|remota) /.test(l) && EUROPE.some(x => l.includes(` ${x} `)));
}
