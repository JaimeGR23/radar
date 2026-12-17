/** Before Claude reads postings: what a script or a cheap model can settle, so the careful reading goes only where it is needed.
 *  Nothing here drops a posting on a guess: a repeat takes the verdict its twin got, and the cheap model only lets through. */
import { print, sameAd } from "./repeats";

/** Fields of a verdict that a repeat of the same advert can take over. */
export const VERDICT = [
  "rank_score",
  "rank_verdict",
  "rank_date",
  "rank_of",
  "rank_first",
  "strengths",
  "gaps",
  "radar_what",
  "radar_why",
  "radar_level",
  "radar_lang",
] as const;

/** Postings to judge split into the ones Claude has to read and the ones that repeat an advert already judged (`twin` is
 *  the key whose verdict they take). A twin counts only if it was judged with the same profile (`of`) in the last `days`. */
export function splitRepeats<T extends { key: string; title?: string; company?: string; location?: string | null; text?: string | null }>(
  items: T[],
  seen: Record<string, any>,
  of: string,
  days = 30,
): { read: T[]; copies: { item: T; twin: string }[]; inBatch: { item: T; twin: string }[] } {
  const since = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const judged = Object.entries<any>(seen).filter(
    ([, v]) => v.rank_verdict && v.rank_of === of && (v.rank_date ?? "") >= since && !v.rank_copied && !v.rank_human,
  );
  const byTitle = new Map<string, [string, any][]>();
  const tk = (j: any) =>
    String(j.title ?? "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}+#]+/gu, " ")
      .trim();
  for (const e of judged) {
    const k = tk(e[1]);
    byTitle.set(k, [...(byTitle.get(k) ?? []), e]);
  }
  const read: T[] = [],
    copies: { item: T; twin: string }[] = [],
    inBatch: { item: T; twin: string }[] = [];
  const firsts: { item: T; p: number[] }[] = [];
  for (const item of items) {
    const p = item.text ? print(item.text) : [],
      me = { ...item, print: p };
    const old = (byTitle.get(tk(item)) ?? []).find(([k, v]) => k !== item.key && sameAd(v, me));
    if (old) {
      copies.push({ item, twin: old[0] });
      continue;
    }
    const twin = firsts.find(f => sameAd({ ...f.item, print: f.p }, me));
    if (twin) {
      inBatch.push({ item, twin: twin.item.key });
      continue;
    }
    firsts.push({ item, p });
    read.push(item);
  }
  return { read, copies, inBatch };
}

/* ---------------- the cheap first look (Haiku): only "certainly not" is settled there ---------------- */
export function firstLookPrompt(
  batch: { key: string; title?: string; company?: string; location?: string | null; text?: string | null }[],
  lang = "English",
): string {
  return [
    "You do a FIRST look at job postings for the candidate whose profile and deal-breakers are in your system prompt. A careful reviewer reads every posting you let through, so letting a bad one through costs little and dropping a good one is the one real mistake.",
    'Answer "no" ONLY when the posting is certainly not for them for a reason stated in the text: a deal-breaker of theirs, a clearly different field or job (not the kind of work they look for at all), a lead/principal/manager role, or a language they do not speak required as a must. Years asked, a place that may be hard, a so-so match, missing text or any doubt: "read" (the careful reviewer weighs those).',
    `Reply with ONLY a JSON array: [{"key":"<key>","look":"no|read","why":"max 10 words, in ${lang}"}]`,
    "",
    ...batch.map(
      (j, i) =>
        `### Posting ${i + 1}\nkey: ${j.key}\ntitle: ${j.title}\ncompany: ${j.company}\nplace: ${j.location ?? "?"}\ntext:\n${j.text ? String(j.text).slice(0, 5000) : "(no text available)"}\n`,
    ),
  ].join("\n");
}

/* ---------------- titles the word filter dropped: a look at the title alone, to bring back what it should not have dropped ---------------- */
export function titleNetPrompt(list: { n: number; title: string; company: string; place: string }[]): string {
  return [
    "A word filter dropped these job postings by their title or place before anyone read them. Bring back the ones the candidate (profile and deal-breakers in your system prompt) might REALLY want to read: the kind of job they look for, a level they can get, a place where they can work. Be selective: most of these are rightly dropped. Bring one back only if a careful person would want to open it.",
    "Reply with ONLY a JSON array of the numbers to bring back, for example [3,17]. An empty array is a fine answer.",
    "",
    ...list.map(x => `${x.n}. ${x.title} | ${x.company} | ${x.place || "?"}`),
  ].join("\n");
}
/** Which dropped postings the title look may see: dropped by the word filter (not by Claude, not by the person), from this search. */
export const droppedByWords = (v: any) => v?.status === "skipped" && v.fit === "low" && !v.rank_date && v.source === "cli" && !v.human;
