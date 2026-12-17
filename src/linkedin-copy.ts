/** What a person copies from a LinkedIn chat, by hand or the whole window, turned into messages: who wrote each, when, and
 *  the text. LinkedIn writes every message the same way ("Ana sent the following message at 8:19 AM", the name and the time
 *  again, then the text); everything else (menus, "View profile", "Seen by", quick replies) is dropped. Nothing leaves the computer. */
export type Msg = { from: string; me: boolean; text: string; at?: string; time?: string }; // at: when the day is known; time: only the hour

const TIME = String.raw`(\d{1,2})[:.](\d{2})\s*([AaPp]\.?\s?[Mm]\.?)?`;
const HEADER = new RegExp(
  String.raw`^(.{1,80}?) (?:sent the following messages? at|ha enviado (?:el siguiente mensaje|los siguientes mensajes) a las|envi[oó] (?:el siguiente mensaje|los siguientes mensajes) a las) ${TIME}\.?$`,
  "i",
);
const PARTICLE = /^(de|del|la|las|los|van|von|da|di|du|le|y|e|el|bin|al)$/;
const nameLike = (s: string) => {
  const w = s
    .replace(/\s*\([^)]{0,40}\)\s*$/, "")
    .trim()
    .split(/\s+/);
  return (
    s.length <= 70 &&
    w.length >= 1 &&
    w.length <= 6 &&
    w.every(x => /^[\p{Lu}][\p{L}.'’-]*$/u.test(x) || PARTICLE.test(x)) &&
    /\p{L}/u.test(w[0])
  );
};
/** "8:45 AM", "(He/Him) 8:45 AM", "Lucía Ferrer (Lu) 8:19 AM": the name (if any) and the time. */
function timeLine(s: string): { name: string; time: string } | null {
  const m = new RegExp(String.raw`^(.*?)\s*${TIME}$`).exec(s);
  if (!m) return null;
  const pre = m[1].trim();
  if (pre && !/^\([^)]{0,40}\)$/.test(pre) && !nameLike(pre)) return null;
  return { name: /^\(/.test(pre) ? "" : pre.replace(/\s*\([^)]*\)$/, ""), time: s.slice(m[1].length).trim() };
}
const VIEW = /^(View .{1,60}[’']s? profile|Ver (el )?perfil de)\b/i;
const NOISE =
  /^(Seen by|Visto por|Reply to conversation with|Responder a la conversaci[oó]n con|\d+(st|nd|rd|th) degree connection|Contacto de \d|Status is|Estado:|Press return|Open the options list|Abrir la lista de opciones|React|Reaccionar|Remove reaction|Quitar reacci[oó]n|Eliminar reacci[oó]n)\b/i;
const END =
  /^(Maximize compose field|Maximizar el campo|Write a message|Escribe un mensaje|Attach an? (image|file)|Adjuntar|Open GIF Keyboard|Open Emoji Keyboard|Open send options|LinkedIn Corporation ©)/i;
const LIST = /Press return to go to conversation details|Pulsa Intro para ir a los detalles/i,
  LIST_END = /^(Load more conversations|Cargar más conversaciones)$/i;
const ONLY_EMOJI = /^[\p{Extended_Pictographic}‍️\u{1F3FB}-\u{1F3FF}\s\d]+$/u;

const MONTHS = ["jan|ene", "feb", "mar", "apr|abr", "may", "jun", "jul", "aug|ago", "sep|set", "oct", "nov", "dec|dic"];
const month = (s: string) => MONTHS.findIndex(m => new RegExp(`^(${m})`, "i").test(s));
const WEEK = [
  "sunday|domingo",
  "monday|lunes",
  "tuesday|martes",
  "wednesday|mi[eé]rcoles",
  "thursday|jueves",
  "friday|viernes",
  "saturday|s[aá]bado",
];
/** A day heading ("Today", "Monday", "Dec 7", "7 dic"), as a date, or null when the line is not one. */
function dayLine(s: string, now: Date): Date | null {
  const t = s.trim().replace(/\.$/, ""),
    d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (/^(today|hoy)$/i.test(t)) return d0;
  if (/^(yesterday|ayer)$/i.test(t)) return new Date(d0.getTime() - 864e5);
  const w = WEEK.findIndex(x => new RegExp(`^(${x})$`, "i").test(t));
  if (w >= 0) {
    const back = (d0.getDay() - w + 7) % 7 || 7;
    return new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() - back);
  }
  const a = /^([A-Za-zé]{3,10})\.? (\d{1,2})(?:, (\d{4}))?$/.exec(t),
    b = /^(\d{1,2})(?: de)? ([A-Za-zé]{3,10})\.?(?:,? (?:de )?(\d{4}))?$/.exec(t);
  const [mo, day, yr] = a ? [month(a[1]), +a[2], a[3]] : b ? [month(b[2]), +b[1], b[3]] : [-1, 0, undefined];
  if (mo < 0 || day < 1 || day > 31) return null;
  let d = new Date(yr ? +yr : now.getFullYear(), mo, day);
  if (!yr && d > now) d = new Date(now.getFullYear() - 1, mo, day);
  return d;
}
const clock = (t: string) => {
  const m = new RegExp(TIME).exec(t)!;
  let h = +m[1];
  const pm = m[3] && /p/i.test(m[3]);
  if (m[3]) h = (h % 12) + (pm ? 12 : 0);
  return [h, +m[2]];
};
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export const sameName = (a: string, b: string) => {
  const x = fold(a),
    y = fold(b);
  return !!x && !!y && (x === y || x.startsWith(y) || y.startsWith(x));
};

/** The messages in a copied LinkedIn chat, oldest first; null when the text is not a LinkedIn chat. `other`: who the person talks to. */
export function parseCopy(text: string, other: string, now = new Date()): Msg[] | null {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(l => l.replace(/\s+$/, "").replace(/^\s+/, ""));
  const out: (Msg & { body: string[] })[] = [];
  const known = new Set<string>([other]);
  let day: Date | null = null,
    cur: (Msg & { body: string[] }) | null = null,
    started = false;
  const next = (i: number) => {
    for (let j = i + 1; j < lines.length; j++) if (lines[j]) return j;
    return -1;
  };
  const start = (from: string, time: string) => {
    const [h, m] = clock(time),
      at = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).toISOString() : undefined;
    known.add(from);
    cur = { from, me: !sameName(from, other), text: "", ...(at ? { at } : { time }), body: [] };
    out.push(cur);
    started = false;
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (END.test(l)) break;
    // the list of conversations on the left (whole window copied): its previews are not messages of this chat
    if (LIST.test(l)) {
      if (cur && out[out.length - 1] === cur) out.pop();
      cur = null;
      continue;
    }
    if (LIST_END.test(l)) {
      out.length = 0;
      cur = null;
      day = null;
      continue;
    }
    const hd = HEADER.exec(l);
    if (hd) {
      start(hd[1].trim(), l.slice(l.length - new RegExp(`${TIME}\\.?$`).exec(l)![0].length).replace(/\.$/, ""));
      continue;
    }
    const j = next(i),
      nl = j >= 0 ? lines[j] : "";
    const d = l ? dayLine(l, now) : null;
    if (d && (j < 0 || HEADER.test(nl) || (nameLike(nl) && !!timeLine(lines[next(j)] ?? "")))) {
      day = d;
      continue;
    }
    // a name and, on the next line, the time: a message (in the middle of one, only from someone already seen)
    if (l && nameLike(l) && !timeLine(l) && timeLine(nl) && !timeLine(nl)!.name && (!cur || [...known].some(k => sameName(k, l)))) {
      if (cur && !started && sameName(cur.from, l)) {
        i = j;
        continue;
      } // "Tom B." then "11:56 PM" after the heading
      start(l.replace(/\s*\([^)]*\)$/, ""), timeLine(nl)!.time);
      i = j;
      continue;
    }
    if (!cur) continue; // before the first message: the name, the headline, "1st degree connection"
    if (!started) {
      // between the heading and the text: "View profile", the name again, the time
      if (!l || VIEW.test(l) || (sameName(l.replace(/\s*\([^)]*\)$/, ""), cur.from) && nameLike(l))) continue;
      const tl = timeLine(l);
      if (tl && (!tl.name || sameName(tl.name, cur.from))) continue;
      started = true;
    }
    if (NOISE.test(l)) continue;
    cur.body.push(l);
  }
  const msgs = out
    .map(({ body, ...m }) => {
      const real = body.some(b => b && !ONLY_EMOJI.test(b)),
        kept = real ? body.filter(b => !ONLY_EMOJI.test(b) || !b) : body;
      return {
        ...m,
        text: kept
          .join("\n")
          .replace(/\n{3,}/g, "\n\n")
          .trim()
          .slice(0, 5000),
      };
    })
    .filter(m => m.text);
  return msgs.length ? msgs : null;
}

const key = (m: Msg) => (m.me ? "1" : "0") + fold(m.text);
/** What was there and what was pasted now, without repeating a message: a new one goes next to its neighbours in the paste, and
 *  one pasted before without its day gets it. By date when every message has one. */
export function mergeMsgs(old: Msg[], add: Msg[]): Msg[] {
  const res = old.map(m => ({ ...m })),
    idx = (m: Msg) => res.findIndex(x => key(x) === key(m));
  let pos = -1;
  add.forEach((m, i) => {
    const j = idx(m);
    if (j >= 0) {
      if (!res[j].at && m.at) {
        res[j].at = m.at;
        delete res[j].time;
      }
      pos = j;
      return;
    }
    if (pos < 0) {
      const later = add
        .slice(i + 1)
        .map(idx)
        .find(k => k >= 0);
      pos = later === undefined ? res.length : later;
      res.splice(pos, 0, m);
      return;
    }
    res.splice(++pos, 0, m);
  });
  if (res.every(m => m.at)) res.sort((x, y) => x.at!.localeCompare(y.at!));
  return res.slice(-300);
}
