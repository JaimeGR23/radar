/** Interview reminders. The system's scheduler starts Radar at the right minute, so they arrive with the window closed. */
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { notify, scheduleAt } from "./alerts";
import { COMPILED, SELF } from "./root";
import { DATA_DIR, inLang, readEvents, readJson, readTracker, rowKeys, writeJson } from "./store";
import { readPractice } from "./practice";

export type Reminders = { on: boolean; leads: number[] };
const SETTINGS = () => join(DATA_DIR, "settings.json"),
  STATE = () => join(DATA_DIR, "reminders.json");
export const readReminders = (): Reminders => ({ on: true, leads: [1440, 60], ...readJson<any>(SETTINGS(), {}).reminders });
const timed = (events: any[]) =>
  events.filter(e => e.start && ["interview", "test", "call"].includes(e.kind) && (e.status ?? "scheduled") === "scheduled");

/** The minutes at which Radar has to wake up, soonest first. */
export function wakeTimes(events: any[], r: Reminders, now: number): number[] {
  if (!r.on) return [];
  return [
    ...new Set(
      timed(events)
        .flatMap(e => r.leads.map(l => Date.parse(e.start) - l * 60000))
        .filter(t => t > now + 30000),
    ),
  ]
    .sort((a, b) => a - b)
    .slice(0, 40); // Windows allows 48 per task
}
/** What has to be said now. If the computer was off and several are late, only the latest one is worth saying. */
export function due(events: any[], r: Reminders, sent: Record<string, number>, now: number): { event: any; ids: string[] }[] {
  if (!r.on) return [];
  return timed(events).flatMap(e => {
    const start = Date.parse(e.start),
      late = r.leads.filter(l => now >= start - l * 60000 - 60000 && now < start).map(l => `${e.id}@${e.start}@${l}`),
      fresh = late.filter(id => !sent[id]);
    const nearest = `${e.id}@${e.start}@${Math.min(...r.leads.filter(l => now >= start - l * 60000 - 60000))}`;
    return fresh.includes(nearest) ? [{ event: e, ids: late }] : [];
  });
}
let last = "",
  syncing: Promise<void> = Promise.resolve();
/** Keeps the system's scheduler in step with the calendar. Cheap when nothing has changed. */
export function syncReminders(): Promise<void> {
  if (!COMPILED) return Promise.resolve();
  return (syncing = syncing
    .then(async () => {
      const times = wakeTimes(readEvents(), readReminders(), Date.now()),
        plan = `${SELF.join(" ")}|${times.join()}`;
      if (plan === last || plan === readJson<any>(STATE(), {}).plan) {
        last = plan;
        return;
      }
      if (!times.length && !readJson<any>(STATE(), {}).plan) {
        last = plan;
        return;
      } // never scheduled anything: nothing to remove
      await scheduleAt(times.map(t => new Date(t)));
      last = plan;
      writeJson(STATE(), { ...readJson<any>(STATE(), {}), plan });
    })
    .catch(e => console.error("reminders:", e?.message)));
}
/** Interviews also change from outside the window (Claude Code, another program). */
export function watchReminders() {
  let seen = "";
  const look = () => {
    const m = [join(DATA_DIR, "events.json"), SETTINGS()].map(f => (existsSync(f) ? statSync(f).mtimeMs : 0)).join();
    if (m !== seen) {
      seen = m;
      syncReminders();
    }
  };
  look();
  setInterval(look, 60000);
}
export function reminderText(e: any, now: number): { title: string; text: string; link?: string } {
  const s = readJson<any>(SETTINGS(), {}),
    en = s.language === "en",
    zone = s.timezone || undefined,
    start = new Date(e.start),
    f = (d: Date, o: object) => new Intl.DateTimeFormat(en ? "en-GB" : "es-ES", { timeZone: zone, ...o }).format(d);
  const day = (d: Date) => f(d, { dateStyle: "short" }),
    hour = f(start, { hour: "2-digit", minute: "2-digit" }),
    mins = Math.max(1, Math.round((start.getTime() - now) / 60000));
  const when =
    mins <= 90
      ? en
        ? `In ${mins} min`
        : `En ${mins} min`
      : day(start) === day(new Date(now))
        ? en
          ? `Today at ${hour}`
          : `Hoy a las ${hour}`
        : en
          ? `Tomorrow at ${hour}`
          : `Mañana a las ${hour}`;
  const rows = readTracker().rows,
    company = rows[rowKeys(rows).indexOf(e.appKey)]?.company,
    study = readPractice()
      .topics.filter(t => !t.done)
      .sort((a, b) => b.times - a.times)
      .slice(0, 3)
      .map(t => t.title);
  return {
    title: `${when}: ${e.title || company || (en ? "interview" : "entrevista")}`,
    text: [
      [mins <= 90 ? hour : "", e.where, e.with].filter(Boolean).join(" · "),
      study.length ? `${en ? "Review" : "Repasa"}: ${study.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
    link: /^https:\/\//.test(e.link ?? "") ? e.link : undefined,
  };
}
export async function runReminders() {
  const now = Date.now(),
    state = readJson<any>(STATE(), {}),
    sent: Record<string, number> = Object.fromEntries(Object.entries<number>(state.sent ?? {}).filter(([, t]) => now - t < 7 * 864e5));
  for (const { event, ids } of due(readEvents(), readReminders(), sent, now)) {
    const m = reminderText(event, now);
    try {
      await notify(m.title, m.text, m.link ? { label: inLang("Entrar en la reunión", "Join the meeting"), url: m.link } : undefined);
      for (const id of ids) sent[id] = now;
    } catch (e: any) {
      console.error("reminder:", e?.message);
    }
  }
  writeJson(STATE(), { ...readJson<any>(STATE(), {}), sent });
  await syncReminders();
}
