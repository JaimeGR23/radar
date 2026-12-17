/** Questions instead of doubts. When the triage leaves a posting "to look at calmly" because it cannot tell what the
 *  person wants (a kind of role, sector, place or condition their profile does not settle), it writes one general
 *  question for them. Alike questions become one. The answer becomes a criterion the triage follows from then on
 *  (settings.criteria, the same list rescues feed), and the postings that raised it are judged again.
 *  Kept in radar/questions.json. Imports nothing above store/seen: the triage calls in here. */
import { join } from "node:path";
import { DATA_DIR, HttpError, inLang, readJson, today, writeJson } from "./store";
import { foldText, sha6 } from "./seen";

export type Question = {
  id: string;
  text: string;
  keys: string[];
  at: string;
  answer?: "yes" | "no" | "depends" | "skip";
  note?: string;
  answeredAt?: string;
};
type Store = { open: Question[]; done: Question[] };
const FILE = () => join(DATA_DIR, "questions.json");
const read = (): Store => {
  const s = readJson<any>(FILE(), {});
  return { open: Array.isArray(s.open) ? s.open : [], done: Array.isArray(s.done) ? s.done : [] };
};
const OPEN_MAX = 8,
  SHOWN = 3,
  KEYS_MAX = 40;

/** The words that carry a question's meaning: folded, without the short ones. */
function gist(text: string): Set<string> {
  return new Set(
    foldText(text)
      .split(/[^a-z0-9+#]+/)
      .filter(w => w.length >= 4)
      .map(w => (w.length > 6 ? w.slice(0, -2) : w)),
  );
}
/** Two questions ask the same when most of their words are shared. */
export function alike(a: string, b: string): boolean {
  const x = gist(a),
    y = gist(b);
  if (!x.size || !y.size) return false;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / Math.min(x.size, y.size) >= 0.6;
}

/** The triage's doubts after a run: each joins an open question that asks the same, or opens a new one. A question
 *  already answered (or skipped in the last 30 days) is not asked again. */
export function noteQuestions(asks: { key: string; ask: string }[]): number {
  const s = read(),
    since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  let added = 0;
  for (const { key, ask } of asks) {
    const text = String(ask ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 240);
    if (text.length < 12 || !key) continue;
    if (s.done.some(q => alike(q.text, text) && (q.answer !== "skip" || (q.answeredAt ?? "") >= since))) continue;
    const q = s.open.find(x => alike(x.text, text));
    if (q) {
      if (!q.keys.includes(key) && q.keys.length < KEYS_MAX) q.keys.push(key);
      continue;
    }
    if (s.open.length >= OPEN_MAX) continue;
    s.open.push({ id: sha6(text + Date.now() + Math.random()), text, keys: [key], at: today() });
    added++;
  }
  writeJson(FILE(), s);
  return added;
}
/** The questions the window shows: the ones more postings raised first. */
export const openQuestions = (): Question[] =>
  read()
    .open.slice()
    .sort((a, b) => b.keys.length - a.keys.length)
    .slice(0, SHOWN);

/** The criterion an answer becomes, in the words of the question. */
export function ruleOf(q: Question, answer: string, note: string): string {
  const said = answer === "yes" ? inLang("Sí", "Yes") : answer === "no" ? inLang("No", "No") : inLang("Depende", "It depends");
  return inLang(
    `A la pregunta «${q.text}» respondieron: ${said}${note ? `. ${note}` : ""}.`,
    `Asked "${q.text}", they answered: ${said}${note ? `. ${note}` : ""}.`,
  ).slice(0, 300);
}
export async function answerQuestion(id: string, answer: string, note = ""): Promise<{ rule: string | null; judging: number }> {
  if (!["yes", "no", "depends", "skip"].includes(answer)) throw new HttpError(400, "Unknown answer");
  const s = read(),
    i = s.open.findIndex(q => q.id === id);
  if (i < 0) throw new HttpError(404, inLang("Esa pregunta ya no está abierta.", "That question is no longer open."));
  const [q] = s.open.splice(i, 1);
  note = String(note ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
  s.done = [...s.done, { ...q, answer: answer as Question["answer"], note: note || undefined, answeredAt: today() }].slice(-100);
  writeJson(FILE(), s);
  if (answer === "skip") return { rule: null, judging: 0 };
  const rule = ruleOf(q, answer, note);
  // loaded here, not above: the triage itself calls into this file
  const { applyCriteria } = await import("./criteria");
  applyCriteria([{ kind: "rule", text: rule }], "question");
  const { runTriage } = await import("./triage");
  await runTriage("keys", q.keys).catch(() => {});
  return { rule, judging: q.keys.length };
}
