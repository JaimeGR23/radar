/** Alerts about new postings: by email or on screen, on a schedule. */
import { mailHost, notify, schedule, sendMail, unschedule } from "./alerts";
import { companyTowns, copies } from "./repeats";
import { COMPILED, SELF } from "./root";
import { HttpError, SETTINGS, inLang, readJson, today, writeJson } from "./store";
import { runScrape, scrape } from "./jobs";
import { OPEN_JOB, readSeen, writeSeen } from "./seen";
import { claudeReady } from "./claude";
import { dismissedMatcher, trackerMatcher, triage } from "./triage";

/* ---------------- alerts about new postings ---------------- */
type Alerts = { on: boolean; every: number; at: string; email?: string; last?: number; lastFound?: number; error?: string; exe?: string };
export const readAlerts = (): Alerts => ({ on: false, every: 24, at: "09:00", ...readJson<any>(SETTINGS, {}).alerts });
const writeAlerts = (a: Alerts) => writeJson(SETTINGS, { ...readJson<any>(SETTINGS, {}), alerts: a });
const VAULT = "Radar email";
const topNew = () => {
  const seen = readSeen().seen,
    all = Object.entries<any>(seen),
    towns = companyTowns(seen),
    mine = trackerMatcher(towns),
    gone = dismissedMatcher(),
    hide = copies(
      all.map(([, v]) => v).filter(v => OPEN_JOB.includes(v.status)),
      towns,
    );
  return all
    .filter(
      ([, v]) =>
        !v.alerted &&
        !hide.has(v) &&
        (claudeReady() ? v.status === "ranked" && v.rank_verdict === "interesting" : v.status === "new" && v.first_seen === today()) &&
        !mine(v.company, v.title, v.url, v.location) &&
        !gone(v),
    )
    .sort((a, b) => (b[1].rank_score ?? 0) - (a[1].rank_score ?? 0));
};
function markAlerted(keys = topNew().map(([k]) => k)) {
  const doc = readSeen();
  for (const k of keys) if (doc.seen[k]) doc.seen[k].alerted = true;
  writeSeen(doc);
}
export async function saveAlerts(b: any) {
  const cur = readAlerts(),
    next: Alerts = {
      ...cur,
      on: !!b.on,
      every: [6, 12, 24, 48, 72, 168].includes(Number(b.every)) ? Number(b.every) : cur.every,
      at: /^([01]\d|2[0-3]):[0-5]\d$/.test(b.at) ? b.at : cur.at,
      error: undefined,
      exe: SELF.join(" "),
    };
  if (b.email !== undefined) {
    const email = String(b.email).trim();
    if (cur.email && cur.email !== email) await Bun.secrets.delete({ service: VAULT, name: cur.email }).catch(() => {});
    next.email = email || undefined;
    if (email) {
      if (!mailHost(email))
        throw new HttpError(
          400,
          inLang(
            "El correo funciona con Gmail y Yahoo. Con otra dirección, usa las notificaciones.",
            "Email works with Gmail and Yahoo. With another address, use the notifications.",
          ),
        );
      if (b.pass) await Bun.secrets.set({ service: VAULT, name: email, value: String(b.pass).replace(/\s+/g, "") });
      else if (!(await Bun.secrets.get({ service: VAULT, name: email })))
        throw new HttpError(400, inLang("Falta la contraseña de aplicación.", "The app password is missing."));
    }
  }
  if (next.on) {
    await schedule(next.every, next.at);
    if (!cur.on) markAlerted();
  } else await unschedule();
  writeAlerts(next);
}
/** If Radar was moved to another folder, the system's scheduler must know. */
export async function keepSchedule() {
  const a = readAlerts();
  if (a.on && COMPILED && a.exe !== SELF.join(" ")) {
    await schedule(a.every, a.at);
    writeAlerts({ ...readAlerts(), exe: SELF.join(" ") });
  }
}
export async function tell(title: string, jobs: any[], a: Alerts) {
  await notify(
    title,
    jobs
      .slice(0, 3)
      .map(j => `${j.title} · ${j.company}`)
      .join("\n"),
  ).catch(() => {});
  if (!a.email) return;
  const pass = await Bun.secrets.get({ service: VAULT, name: a.email });
  if (!pass) throw new Error(inLang("Falta la contraseña de aplicación.", "The app password is missing."));
  const x = (s: any) => String(s ?? "").replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  await sendMail({
    host: mailHost(a.email)!,
    user: a.email,
    pass,
    subject: title,
    html: `<div style="font:15px/1.5 sans-serif;max-width:600px"><h2>${x(title)}</h2>${jobs
      .slice(0, 15)
      .map(
        j =>
          `<p><b>${/^https:/.test(j.url) ? `<a href="${x(j.url)}">${x(j.title)}</a>` : x(j.title)}</b><br>${x([j.company, j.location].filter(Boolean).join(" · "))}<br><span style="color:#555">${x(j.radar_why)}</span></p>`,
      )
      .join("")}<p style="color:#777">Radar</p></div>`,
  });
}
export let alerting = false;
export async function runAlerts(force = false) {
  const a = readAlerts(),
    en = readJson<any>(SETTINGS, {}).language === "en";
  if (alerting || (!force && (!a.on || (a.last && Date.now() - a.last < a.every * 0.9 * 3600e3)))) return;
  alerting = true;
  let error: string | undefined,
    found = 0;
  try {
    await runScrape();
    while (scrape.running || triage.running) await Bun.sleep(2000);
    if (scrape.failed) throw new Error(scrape.failed);
    const picked = topNew(),
      top = picked.map(([, v]) => v);
    found = top.length;
    // marked only once told: if the email fails, the next round tries these postings again
    if (found)
      await tell(
        en
          ? `${found} new posting${found > 1 ? "s" : ""} for you`
          : found > 1
            ? `${found} ofertas nuevas para ti`
            : "1 oferta nueva para ti",
        top,
        a,
      );
    if (found) markAlerted(picked.map(([k]) => k));
  } catch (e: any) {
    error = String(e?.message ?? e).slice(0, 200);
  } finally {
    alerting = false;
    writeAlerts({ ...readAlerts(), last: Date.now(), lastFound: found, error });
  }
}
