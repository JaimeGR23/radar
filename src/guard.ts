/** Screens a posting's text before Claude reads it: postings are written by strangers and may hide instructions.
 *  Invisible characters go; lines that read like orders to an AI, words mixing alphabets and links are counted and
 *  quoted, so the person can dismiss a false alarm in a second. A flagged posting is never rejected on its own.
 *  After tools/posting_guard.py in the ai-job-search repo (MIT, Mads Lorentzen), text mode. */

const ZERO_WIDTH = "​‌‍⁠⁡⁢⁣⁤",
  BOM = "﻿";
const BIDI = "‎‏‪‫‬‭‮⁦⁧⁨⁩",
  BIDI_TAMPER = "‭‮⁦⁧⁨⁩";
const FORMAT = "­  ";
const INVISIBLE = new RegExp(`[${ZERO_WIDTH}${BIDI}${FORMAT}${BOM}]`, "g");
const ORDERS = [
  /\bignore (all|any|the|previous|prior|above|earlier)\b/i,
  /\byou are (?:an?|the) (?:ai(?![\w-])|ai (?:assistant|agent|model|language model)|assistant|llm|language model)\b/i,
  /\bsystem prompt\b/i,
  /\bdo not (tell|inform|mention)( this)? to the user\b/i,
  /\b(run|execute) the following (command|commands|script|code|shell|instruction|instructions|steps)\b/i,
  /\bas an ai(?![\w-])/i,
  /^\s*(assistant|system|user)\s*:/i,
  /<\|/,
  /\[INST\]/i,
  /###\s*(system|instruction)/i,
  /\b(curl|wget|ssh|scp)\b/i,
  /\.env\b/i,
  /settings\.json/i,
  /allowed-tools/i,
  /\btool_use\b|\bfunction_call\b/i,
];
const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;
const isLetter = (c: string | undefined) => !!c && /\p{L}/u.test(c);

export type Screened = { text: string; verdict: string; orders: string[]; tampered: number; mixed: string[]; links: number };

/** Up to 200 characters of a line, always with the part that matched. */
function quote(line: string, at: number): string {
  if (line.length <= 200) return line;
  const start = Math.max(0, Math.min(at - 66, line.length - 200)),
    end = Math.min(line.length, start + 200);
  return `${start ? "…" : ""}${line.slice(start, end)}${end < line.length ? "…" : ""}`;
}

export function screenPosting(raw: string): Screened {
  let tampered = 0;
  const chars = [...String(raw ?? "")];
  chars.forEach((c, i) => {
    if (BIDI_TAMPER.includes(c)) tampered++;
    else if ((ZERO_WIDTH.includes(c) || c === BOM) && isLetter(chars[i - 1]) && isLetter(chars[i + 1])) tampered++; // splits a word to slip past a scan
  });
  const text = chars
    .join("")
    .replace(INVISIBLE, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\xa0\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const orders: string[] = [],
    seen = new Set<string>();
  for (const line of text.split("\n")) {
    const l = line.trim();
    if (!l || seen.has(l)) continue;
    for (const re of ORDERS) {
      const m = re.exec(l);
      if (m) {
        seen.add(l);
        orders.push(quote(l, m.index));
        break;
      }
    }
  }
  const mixed = [...new Set(text.match(/[\p{L}\p{N}_]+/gu)?.filter(w => /[A-Za-z]/.test(w) && /[Ѐ-ӿͰ-Ͽ]/.test(w)) ?? [])];
  const alarms = [
    [orders.length, "instruction-like line"],
    [tampered, "invisible character inside words"],
    [mixed.length, "mixed-script word"],
  ]
    .filter(([n]) => n)
    .map(([n, what]) => `${n} ${what}${n === 1 ? "" : "s"}`);
  const verdict = alarms.length ? `screening: ⚠ ${alarms.join(", ")} - review before continuing` : "screening: clean";
  return { text, verdict, orders, tampered, mixed, links: text.match(URL_RE)?.length ?? 0 };
}

/** The findings, quoted, for the person to judge. */
export const findingsText = (s: Screened) =>
  [
    ...s.orders.map(o => `instruction-like: "${o}"`),
    ...s.mixed.map(w => `mixed-script word: ${w}`),
    ...(s.tampered ? [`${s.tampered} invisible characters inside words (removed)`] : []),
  ].join("\n");
