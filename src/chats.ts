/** LinkedIn conversations, from the emails LinkedIn sends when someone writes ("Ana just messaged you").
 *  Radar never opens linkedin.com: LinkedIn's rules forbid automated access and could restrict the account.
 *  The email says who wrote and links the conversation; the person opens it, copies it and pastes it here.
 *  The pasted text is their own and stays on this computer. LinkedIn's own export (messages.csv) checks it later. */
import { companyKey } from "./contacts";

export type ExportMsg = { at: string; from: string; text: string };
export type Chat = {
  id: string; name: string; headline: string; profile: string; url: string; at: string; first: string; count: number; appKey: string | null;
  text?: string; pastedAt?: string; say?: string; done?: boolean; export?: ExportMsg[]; check?: "same" | "more" | null;
};
export type Notice = Pick<Chat, "id" | "name" | "headline" | "profile" | "url" | "at">;

const SENDERS = /^(messaging-digest-noreply|messages-noreply|inmail-hit-reply|hit-reply)@linkedin\.com$/i;
const SAYS = /messaged you|sent you a (new )?message|new messages?\b|te ha enviado un mensaje|te envi[oó] un mensaje|nuevo mensaje|mensajes? nuevos?|InMail/i;
const address = (from: string) => (/<([^>]+)>/.exec(from)?.[1] ?? from).trim().toLowerCase();
/** Decided from sender and subject: profile views, invitations and job alerts also come from LinkedIn. */
export const isLinkedinMessage = (from: string, subject: string) => SENDERS.test(address(from)) && SAYS.test(subject);

const slug = (url: string) => { const s = /linkedin\.com\/(?:comm\/)?in\/([^/?#\s)]+)/i.exec(url)?.[1]; try { return s ? decodeURIComponent(s).toLowerCase() : ""; } catch { return ""; } };
/** Who wrote and the conversation's link, without LinkedIn's tracking and login tokens. Null when the email links no conversation. */
export function linkedinNotice(from: string, subject: string, text: string, at: string): Notice | null {
  const t = /linkedin\.com\/(?:comm\/)?messaging\/thread\/([^/?#\s)]+)/i.exec(text)?.[1]; if (!t) return null;
  let id = t; try { id = decodeURIComponent(t); } catch {}
  if (!/^[\w=+.-]{1,200}$/.test(id)) return null;
  const who = /^[ \t]*([^\n()]{1,80}?)[ \t]*(?:\(([^\n]{0,200})\))?[ \t]*\n[ \t]*\(?(https:\/\/[\w.-]*linkedin\.com\/(?:comm\/)?in\/[^\s)]+)/m.exec(text);
  const shown = (/^"?(.*?)"?\s*</.exec(from)?.[1] ?? "").replace(/\s+(via|a través de) LinkedIn$/i, "").trim();
  const s = who ? slug(who[3]) : "";
  return { id, name: (who?.[1].trim() || shown || subject.replace(SAYS, "").trim()).slice(0, 80), headline: (who?.[2] ?? "").trim().slice(0, 200), profile: s ? `https://www.linkedin.com/in/${encodeURIComponent(s)}` : "", url: `https://www.linkedin.com/messaging/thread/${encodeURIComponent(id).replace(/%3D/g, "=")}/`, at };
}

type Row = { key: string; company: string; status?: string; date?: string; [k: string]: any };
const CLOSED = /^(rejected|hired|offer_declined|withdrawn|rechazad|descartad)/i;
const fold = (s: string) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** The application a chat is about: its company in the sender's headline, or the sender's name written in the application. Open ones first, then the newest. */
export function chatApp(c: { name: string; headline: string }, rows: Row[]): string | null {
  const head = companyKey(c.headline), name = fold(c.name).replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const hits = rows.filter(r => { const k = companyKey(r.company); return k.length >= 4 && head.includes(k) || name.split(" ").length > 1 && name.split(" ").every(w => w.length > 1) && fold(Object.values(r).join(" ")).includes(name); });
  hits.sort((a, b) => +CLOSED.test(a.status ?? "") - +CLOSED.test(b.status ?? "") || String(b.date ?? "").localeCompare(String(a.date ?? "")));
  return hits[0]?.key ?? null;
}

/** New emails into the chats: one chat per conversation; a newer email reopens it. The application the person chose stays. */
export function addNotices(chats: Chat[], notices: Notice[], appOf: (n: Notice) => string | null): Chat[] {
  const out = chats.map(c => ({ ...c }));
  for (const n of [...notices].sort((a, b) => a.at.localeCompare(b.at))) {
    const c = out.find(x => x.id === n.id);
    if (!c) { out.push({ ...n, first: n.at, count: 1, appKey: appOf(n), done: false }); continue; }
    if (n.at <= c.at) continue; // already counted
    Object.assign(c, { at: n.at, count: c.count + 1, done: false, name: n.name || c.name, headline: n.headline || c.headline, profile: n.profile || c.profile, appKey: c.appKey ?? appOf(n) });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

export type CsvMsg = { conv: string; from: string; profile: string; at: string; text: string };
const strip = (s: string) => s.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/[ \t]+/g, " ").trim();
/** LinkedIn's messages.csv: one row per message. */
export function parseMessagesCsv(rows: string[][]): CsvMsg[] {
  const at = rows.findIndex(r => r.some(c => /^conversation id$/i.test(c.trim())) && r.some(c => /^content$/i.test(c.trim())));
  if (at < 0) throw new Error("This is not LinkedIn's messages.csv");
  const head = rows[at].map(c => c.trim().toLowerCase()), col = (r: string[], n: string) => String(r[head.indexOf(n)] ?? "").trim();
  return rows.slice(at + 1).map(r => { const d = new Date(col(r, "date").replace(" UTC", "Z").replace(" ", "T")); return { conv: col(r, "conversation id"), from: col(r, "from"), profile: col(r, "sender profile url"), at: isNaN(+d) ? "" : d.toISOString(), text: strip(col(r, "content")).slice(0, 5000) }; })
    .filter(m => m.conv && m.text);
}

const bare = (s: string) => fold(s).replace(/[^a-z0-9]+/g, "");
/** The export next to each chat: by conversation, or by the sender's profile when the ids differ. "same" = every message the other person wrote is in what was pasted. */
export function checkExport(chats: Chat[], msgs: CsvMsg[]): { chats: Chat[]; matched: number } {
  let matched = 0;
  const out = chats.map(c => {
    const me = slug(c.profile), conv = msgs.some(m => m.conv === c.id) ? c.id : msgs.find(m => me && slug(m.profile) === me)?.conv;
    const mine = conv ? msgs.filter(m => m.conv === conv).sort((a, b) => a.at.localeCompare(b.at)) : []; if (!mine.length) return c;
    matched++;
    const theirs = mine.filter(m => me ? slug(m.profile) === me : m.from === c.name), pasted = bare(c.text ?? "");
    return { ...c, export: mine.slice(-200).map(m => ({ at: m.at, from: m.from, text: m.text })), check: c.text ? theirs.every(m => pasted.includes(bare(m.text))) ? "same" as const : "more" as const : null };
  });
  return { chats: out, matched };
}
