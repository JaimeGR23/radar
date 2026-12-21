/* ---------------- constants & state ---------------- */
const STATUSES = ["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined", "withdrawn"];
const OPEN_ST = ["drafted", "applied", "interview", "offer"];
const KINDS = ["interview", "test", "call", "followup", "deadline", "other"];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const DEFAULT_AVAIL = {
  windows: {
    mon: ["09:00-18:00"],
    tue: ["09:00-18:00"],
    wed: ["09:00-18:00"],
    thu: ["09:00-18:00"],
    fri: ["09:00-18:00"],
    sat: [],
    sun: [],
  },
  fixed: {},
  bufferMin: 15,
  minNoticeHours: 12,
};
const TZ_CHOICES = [
  "Europe/London",
  "Europe/Dublin",
  "Europe/Lisbon",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Prague",
  "Europe/Stockholm",
  "Europe/Copenhagen",
  "Europe/Amsterdam",
  "Europe/Warsaw",
  "Europe/Bucharest",
  "Europe/Sofia",
  "Europe/Helsinki",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
];
const state = {
  apps: new Map(),
  events: new Map(),
  settings: {},
  avail: DEFAULT_AVAIL,
  profile: {},
  version: null,
  loaded: false,
  trackerFound: true,
  trackerUpdatedAt: null,
  view: "overview",
  lastMain: "overview",
  cal: { mode: "week", anchor: new Date() },
  q: "",
  sort: "date",
  showClosed: false,
  finder: null,
  appsMode: "board",
  filter: "open",
  tsort: { k: "date", d: -1 },
  jobs: [],
  jobsInfo: null,
  jobsLoaded: false,
  jobsMode: "top",
  jobFilter: "new",
  jobSort: "fit",
  scrape: null,
  fresh: new Set(),
  hq: "",
  hstatus: "all",
  hist: null,
  jq: "",
  search: null,
  notes: [],
  nq: "",
  ntag: null,
  nedit: null,
};
let TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const LOC = () => (LANG === "es" ? "es-ES" : "en-GB");

/* ---------------- utils ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safeUrl = u => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null);
/** A posting's link without what only tracks the visit, as the engine compares them (canonUrl in jobs.ts): what says which
 *  posting it is (?gh_jid=, ?jobId=) stays, so two postings on one careers page never look like the same one. */
const LINK_NOISE =
  /^(utm_.*|ref|refid|referrer|trk.*|tracking.*|src|source|origin|position|pagenum|page|lang|locale|gclid|fbclid|msclkid|mc_[a-z]+|_ga|si|from|campaign.*|sort|start|geoid|f_[a-z]+|keywords|location)$/i;
const linkMemo = new Map();
function canonLink(raw) {
  const k = String(raw ?? "");
  let c = linkMemo.get(k);
  if (c === undefined) {
    if (linkMemo.size > 20000) linkMemo.clear();
    linkMemo.set(k, (c = canonLinkOf(k)));
  }
  return c;
}
function canonLinkOf(raw) {
  let u;
  try {
    u = new URL(String(raw).trim());
  } catch {
    return String(raw ?? "").split("#")[0];
  }
  const q = new URLSearchParams([...u.searchParams].filter(([k]) => !LINK_NOISE.test(k)).sort(([a], [b]) => a.localeCompare(b))).toString();
  return `${u.origin.toLowerCase()}${u.pathname.replace(/\/+$/, "")}${q ? "?" + q : ""}`;
}
/** A link may lead to a web page, an email or a page of Radar's own: never to a script (javascript:, data:), whatever the data says. */
const LINK_OK = /^(https?:\/\/|mailto:|\/(?!\/)|#|\?)/i;
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "href" && !LINK_OK.test(String(v))) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
let toastEl = null;
function toast(msg, undo, label) {
  toastEl?.remove();
  const t = (toastEl = h(
    "div",
    { class: "toast", role: "status", popover: "manual" },
    h("span", { text: msg }),
    undo
      ? h(
          "button",
          {
            class: "lnk",
            onclick: () => {
              t.remove();
              undo();
            },
          },
          label || L2("Deshacer", "Undo"),
        )
      : null,
  ));
  document.body.append(t);
  liftToast();
  setTimeout(() => t.remove(), Math.max(undo ? 8000 : 2800, String(msg).length * 65));
}
function liftToast() {
  if (toastEl?.isConnected)
    try {
      toastEl.hidePopover();
      toastEl.showPopover();
    } catch {}
} // an open window would cover it
/** What went wrong, in their language: the table is src/say.js, shared with the server. */
const say = e => (LANG === "es" ? spanish(e || "") : String(e || ""));
function lsGet(k, d) {
  try {
    const v = localStorage.getItem(k);
    return v ? JSON.parse(v) : d;
  } catch {
    return d;
  }
}
function lsSet(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

/* ---------------- time zones ---------------- */
const dtfCache = new Map();
function dtf(tz) {
  if (!dtfCache.has(tz))
    dtfCache.set(
      tz,
      new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        weekday: "short",
      }),
    );
  return dtfCache.get(tz);
}
function partsIn(date, tz = TZ) {
  const p = {};
  for (const x of dtf(tz).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, mi: +p.minute, wd: p.weekday.slice(0, 3).toLowerCase() };
}
function tzOffsetMin(date, tz) {
  const p = partsIn(date, tz);
  return Math.round((Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Math.floor(date.getTime() / 60000) * 60000) / 60000);
}
function zoned(y, m, d, hh = 0, mm = 0, tz = TZ) {
  const g = Date.UTC(y, m - 1, d, hh, mm);
  let t = g - tzOffsetMin(new Date(g), tz) * 60000;
  t = g - tzOffsetMin(new Date(t), tz) * 60000;
  return new Date(t);
}
const ymd = (date, tz = TZ) => {
  const p = partsIn(date, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
};
const parseYmd = s => {
  const [y, m, d] = s.slice(0, 10).split("-").map(Number);
  return { y, m, d };
};
const addDaysYmd = (s, n) => {
  const { y, m, d } = parseYmd(s);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const wdOfYmd = s => {
  const { y, m, d } = parseYmd(s);
  return DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};
const hm = (date, tz = TZ) => {
  const p = partsIn(date, tz);
  return `${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`;
};
const fmtDay = (date, opts = {}, tz = TZ) =>
  new Intl.DateTimeFormat(LOC(), { timeZone: tz, weekday: "long", day: "numeric", month: "long", ...opts }).format(date);
const fmtShort = (date, tz = TZ) =>
  new Intl.DateTimeFormat(LOC(), { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(date);
function fmtYmd(s, opts = { weekday: "short", day: "numeric", month: "short" }) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(s || "")) return s || "—";
  const { y, m, d } = parseYmd(s);
  return new Intl.DateTimeFormat(LOC(), { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(y, m - 1, d)));
}
const dayName = wd =>
  new Intl.DateTimeFormat(LOC(), { timeZone: "UTC", weekday: "long" }).format(new Date(Date.UTC(2026, 0, 4 + DAYS.indexOf(wd))));
const toMin = s => {
  const [a, b] = s.split(":").map(Number);
  return a * 60 + b;
};
function parseRange(s) {
  const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})\s*(.*)$/.exec(String(s).trim());
  if (!m) return null;
  const a = toMin(m[1]),
    b = toMin(m[2]);
  return b > a && b <= 1440 ? { a, b, label: m[3] } : null;
}
const relTime = target => T("rel", target - Date.now());
const daysSince = s => {
  if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null;
  const { y, m, d } = parseYmd(s.slice(0, 10));
  return Math.floor((Date.now() - Date.UTC(y, m - 1, d)) / 86400000);
};
const todayYmd = () => ymd(new Date());
const tzCity = tz => tz.split("/").pop().replace(/_/g, " ");

/* ---------------- derived data ---------------- */
// No follow-up is due while the next interview is booked, or once there was contact on or after its date.
function followDue(a, evs) {
  if (!a.followUp || !["applied", "interview", "offer"].includes(a.status)) return false;
  return !evs.some(
    e =>
      e.appKey === a.key &&
      !e.virtual &&
      e.status !== "cancelled" &&
      (e.kind === "followup" ? e.status === "done" : ["interview", "test", "call"].includes(e.kind)) &&
      (e.start || e.date) &&
      ((e.status !== "done" && evEnd(e).getTime() >= Date.now()) || (e.date || ymd(evStart(e))) >= a.followUp),
  );
}
function followUpOf(notes) {
  let last = null;
  const re = /(Follow-up cleared)|Follow-up ~(\d{4}-\d{2}-\d{2})/gi;
  let m;
  while ((m = re.exec(notes || ""))) last = m[1] ? null : m[2];
  return last;
}
function datedNotes(notes) {
  const out = [];
  const re = /(\d{4}-\d{2}-\d{2}):\s*([\s\S]*?)(?=\s\d{4}-\d{2}-\d{2}:|$)/g;
  let m;
  while ((m = re.exec(notes || ""))) out.push({ date: m[1], text: m[2].trim() });
  return out;
}
const eventsList = () => [...state.events.values()];
const isTimed = e => !!e.start;
function evStart(e) {
  if (e.start) return new Date(e.start);
  if (e.date) {
    const { y, m, d } = parseYmd(e.date);
    return zoned(y, m, d, 9, 0);
  }
  return null;
}
function evEnd(e) {
  if (e.end) return new Date(e.end);
  if (e.start) return new Date(new Date(e.start).getTime() + 30 * 60000);
  if (e.date) {
    const { y, m, d } = parseYmd(e.date);
    return zoned(y, m, d, 23, 59);
  }
  return null;
}
const appOf = e => (e.appKey ? state.apps.get(e.appKey) : null);
const evLabel = e => e.title || appOf(e)?.company || T("k_" + (e.kind || "other"));
const upcoming = (from = Date.now()) =>
  eventsList()
    .filter(e => e.status !== "cancelled" && e.status !== "done" && (e.start || e.date) && (evEnd(e)?.getTime() ?? 0) >= from)
    .sort((a, b) => evStart(a) - evStart(b));
const stLabel = s => T("s_" + s);
function statusPill(s) {
  return h("span", { class: "pill st-" + s, text: stLabel(s) });
}

/* ---------------- availability & slots ---------------- */
function busyIntervals(buf) {
  return eventsList()
    .filter(e => isTimed(e) && e.status !== "cancelled")
    .map(e => [new Date(e.start).getTime() - buf * 60000, evEnd(e).getTime() + buf * 60000]);
}
/** Which day's hours a date follows. A day off (public holiday, vacation) follows Saturday's. In a week with a day off, the
 *  days in offWeek (e.g. a remote Wednesday, an early Friday) follow a normal workday's: some employers allow neither then. */
const WORKDAYS = ["mon", "tue", "wed", "thu", "fri"];
function hoursOf(day, A = state.avail) {
  const off = new Set(A.daysOff || []),
    wd = wdOfYmd(day);
  if (off.has(day)) return "sat";
  const as = (A.offWeek || []).filter(d => WORKDAYS.includes(d));
  if (!as.includes(wd)) return wd;
  const mon = addDaysYmd(day, -((DAYS.indexOf(wd) + 6) % 7));
  if (!WORKDAYS.some((_, i) => off.has(addDaysYmd(mon, i)))) return wd;
  return WORKDAYS.find(d => !as.includes(d) && (A.windows?.[d] || []).length) || wd;
}
function dayWindows(day) {
  const wd = hoursOf(day),
    { y, m, d } = parseYmd(day);
  return (state.avail.windows?.[wd] || [])
    .map(parseRange)
    .filter(Boolean)
    .map(r => [zoned(y, m, d, Math.floor(r.a / 60), r.a % 60).getTime(), zoned(y, m, d, Math.floor(r.b / 60), r.b % 60).getTime()]);
}
/** Fixed meetings follow the real weekday (a stand-up is still on in the office), and there are none on a day off. */
const fixedDay = day => ((state.avail.daysOff || []).includes(day) ? null : wdOfYmd(day));
function fixedBlocks(day) {
  const wd = fixedDay(day),
    { y, m, d } = parseYmd(day);
  return (state.avail.fixed?.[wd] || [])
    .map(parseRange)
    .filter(Boolean)
    .map(r => [zoned(y, m, d, Math.floor(r.a / 60), r.a % 60).getTime(), zoned(y, m, d, Math.floor(r.b / 60), r.b % 60).getTime()]);
}
/** Free intervals of one day: availability windows minus events (with buffer), fixed meetings and the notice period. */
function freeIntervals(
  day,
  { buf = state.avail.bufferMin ?? 15, notice = Date.now() + (state.avail.minNoticeHours ?? 12) * 3600000 } = {},
) {
  const blocks = [...busyIntervals(buf), ...fixedBlocks(day)],
    out = [];
  for (const [ws, we] of dayWindows(day)) {
    let free = [[Math.max(ws, notice), we]];
    for (const [bs, be] of blocks) {
      const nx = [];
      for (const [fs, fe] of free) {
        if (be <= fs || bs >= fe) {
          nx.push([fs, fe]);
          continue;
        }
        if (bs > fs) nx.push([fs, bs]);
        if (be < fe) nx.push([be, fe]);
      }
      free = nx;
    }
    for (const iv of free) if (iv[1] > iv[0]) out.push(iv);
  }
  return out;
}
function findSlots({ durationMin = 60, from, to }) {
  const res = [];
  let day = from;
  for (let i = 0; i < 62 && day <= to; i++, day = addDaysYmd(day, 1)) {
    for (let [fs, fe] of freeIntervals(day)) {
      const q = 15 * 60000;
      fs = Math.ceil(fs / q) * q;
      fe = Math.floor(fe / q) * q;
      const latest = fe - durationMin * 60000;
      if (latest >= fs) res.push({ day, earliest: new Date(fs), latest: new Date(latest) });
    }
  }
  return res;
}
function slotsText(slots, tz, dur) {
  if (!slots.length) return "";
  const zone = tz === TZ ? "my time" : `${tzCity(tz)} time`;
  const byDay = new Map();
  for (const s of slots) {
    const k = ymd(s.earliest, tz);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(s);
  }
  const lines = [`Here is my availability (${zone}), for a session of up to ${dur} minutes:`, ""];
  for (const [, list] of byDay) {
    const dn = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(list[0].earliest);
    lines.push(
      `- ${dn}: ${list
        .map(s => {
          const a = hm(s.earliest, tz),
            b = hm(s.latest, tz);
          return a === b ? `start at ${a}` : `start between ${a} and ${b}`;
        })
        .join(", or ")}`,
    );
  }
  return lines.join("\n");
}

/* ---------------- API ---------------- */
async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { "content-type": "application/json", "x-radar": "1", ...(opts.headers || {}) } }).catch(
    e => {
      throw new Error(say(e.message));
    },
  );
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(say(body.error || r.statusText));
  return body;
}
/** Opens a link in the person's browser. A posting whose link no longer leads to it (a board sends removed postings to
 *  its search page) opens where it is still published, and Radar says so. */
async function openLink(url) {
  let checking = false;
  const slow = setTimeout(() => {
    checking = true;
    toast(L2("Comprobando la oferta…", "Checking the posting…"));
  }, 1200);
  try {
    const r = await api("/api/open", { method: "POST", body: JSON.stringify({ url }) });
    clearTimeout(slow);
    const at = r.place ? ` (${r.place})` : "";
    if (r.note === "moved")
      toast(
        L2(
          `Ese enlace ya no llevaba a la oferta: la abro donde sigue publicada${at}.`,
          `That link no longer led to the posting: opening it where it is still published${at}.`,
        ),
      );
    else if (r.note === "copy")
      toast(
        L2(
          "Ese enlace ya no llevaba a la oferta: abro la copia de freehire.",
          "That link no longer led to the posting: opening freehire's copy.",
        ),
      );
    else if (r.note === "gone")
      toast(
        L2("Esta oferta ya no está publicada.", "This posting is no longer published."),
        () => api("/api/open", { method: "POST", body: JSON.stringify({ url, anyway: true }) }).catch(e => toast(e.message)),
        L2("Abrir igualmente", "Open anyway"),
      );
    else if (checking) toastEl?.remove();
  } catch (e) {
    clearTimeout(slow);
    toast(e.message);
  }
}
async function load() {
  try {
    const d = await api("/api/data");
    state.version = d.version;
    state.jobsVersion = d.jobsVersion;
    state.news = d.news || [];
    state.trackerFound = d.trackerFound;
    state.trackerUpdatedAt = d.trackerUpdatedAt;
    state.profile = d.profile || {};
    state.feat = d.features || {};
    for (const [c, on] of [
      ["no-ai", state.feat.claude],
      ["no-apply", state.feat.apply],
      ["no-fill", state.feat.fill],
    ])
      document.body.classList.toggle(c, !on);
    state.apps = new Map(d.apps.map(a => [a.key, { ...a, followUp: followUpOf(a.notes) }]));
    const evs = new Map((d.events || []).map(e => [e.id, e]));
    // Follow-up dates written in tracker notes ("Follow-up ~YYYY-MM-DD") show on the calendar too.
    for (const a of state.apps.values())
      if (
        (a.followDue = followDue(a, [...evs.values()])) &&
        ![...evs.values()].some(e => e.appKey === a.key && e.kind === "followup" && e.status !== "done")
      )
        evs.set("fu:" + a.key, {
          id: "fu:" + a.key,
          appKey: a.key,
          kind: "followup",
          status: "scheduled",
          date: a.followUp,
          title: `${a.company} · ${T("k_followup").toLowerCase()}`,
          virtual: true,
        });
    state.events = evs;
    state.notes = d.notes || [];
    state.mail = d.mail || { items: [], progress: {} };
    state.settings = d.settings || {};
    state.practice = d.practice || { topics: [], reviews: {}, mocks: [] };
    state.preps = d.preps || {};
    state.reminders = d.reminders || { on: false, leads: [] };
    state.search = d.search || {};
    state.topics = d.topics || [];
    state.portals = d.portals || {};
    state.sites = d.sites || null;
    state.myCompanies = d.myCompanies || [];
    state.contacts = d.contacts || 0;
    for (const k of ["docs", "salaries", "alerts", "app"]) state[k] = d[k] || {};
    state.photo = d.photo;
    state.cvEmail = d.cvEmail;
    state.untidy = d.untidy;
    state.oldFiles = d.oldFiles || 0;
    document.body.classList.toggle("own", !!state.feat.ownProfile);
    state.avail = { ...DEFAULT_AVAIL, ...(state.settings.availability || {}) };
    const newTz = state.settings.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    if (newTz !== TZ) {
      TZ = newTz;
      state.finder = null;
    }
    const wantLang =
      lsGet("radar.lang", null) || state.settings.language || ((navigator.language || "en").toLowerCase().startsWith("es") ? "es" : "en");
    if (wantLang !== LANG) {
      LANG = wantLang;
      applyI18n();
      renderChat();
    }
    if (!state.settings.language && !state.toldLang) {
      state.toldLang = true;
      api("/api/settings", posts({ language: LANG })).catch(() => {});
    } // so that Claude writes in the language of the window
    const ai = state.feat.connect?.state;
    if (ai !== state.aiWas) {
      const now = state.aiWas && ai === "ready";
      state.aiWas = ai;
      document.querySelectorAll(".connect").forEach(fillConnect);
      if (!chat.busy) renderChat();
      if (now) loadScrape();
    }
    state.loaded = true;
    updateSync();
    await loadJobs();
    renderAll();
    if (state.feat.setup && !state.asked) {
      state.asked = true;
      setView("profile");
    }
  } catch (e) {
    setSync("err", T("syncOff"));
  }
}
/** Every 3 s: anything changed loads it all again; only the postings changed (a search or a triage at work) loads just them. */
async function poll() {
  if (document.hidden) return;
  try {
    const r = await fetch("/api/version");
    const { version, jobs } = await r.json();
    setSync(state.loaded ? "ok" : "", null);
    if (version !== state.version) await load();
    else if (jobs && jobs !== state.jobsVersion && state.loaded) {
      state.jobsVersion = jobs;
      await loadJobs();
      renderAll();
    }
  } catch {
    setSync("err", T("syncOff"));
  }
}
function setSync(kind, text) {
  $("#sync-dot").className = "dot " + (kind || "");
  if (text != null) $("#sync-text").textContent = text;
}
async function restartRadar() {
  try {
    await api("/api/restart", posts({}));
    toast(L2("Reiniciando Radar…", "Restarting Radar…"));
  } catch (e) {
    toast(e.message);
  }
}
function updateSync() {
  setSync("ok", state.trackerUpdatedAt ? T("syncOk", relTime(state.trackerUpdatedAt)) : "");
  const v = $("#ver"),
    st = state.app?.update?.state;
  v.textContent =
    "v" +
    (state.app?.version || "") +
    (st === "latest"
      ? L2(" · al día", " · up to date")
      : st === "ready"
        ? state.app.restarts
          ? L2(" · actualizar", " · update")
          : L2(" · nueva lista", " · new one ready")
        : st === "downloading"
          ? L2(" · descargando", " · downloading")
          : "");
  v.title =
    st === "ready" && state.app.restarts
      ? L2("Reiniciar Radar con la versión nueva", "Restart Radar with the new version")
      : L2("Buscar una versión nueva", "Look for a new version");
  const b = $("#banner"),
    u = state.app?.update;
  b.hidden = !["ready", "move"].includes(u?.state);
  const now = state.app?.restarts;
  if (!b.hidden)
    b.replaceChildren(
      ...(u.state === "move"
        ? [
            L2(
              "Para que Radar se actualice solo, ciérralo y arrástralo a Aplicaciones.",
              "For Radar to update by itself, close it and drag it to Applications.",
            ),
          ]
        : [
            L2(`Radar ${u.version} ya está descargado. `, `Radar ${u.version} is downloaded. `),
            now
              ? h("button", { class: "btn small primary", onclick: restartRadar }, L2("Reiniciar y actualizar", "Restart and update"))
              : L2("Cierra Radar y vuelve a abrirlo para usarlo.", "Close Radar and open it again to use it."),
          ]),
    );
}
async function write(fn, msg) {
  try {
    await fn();
    if (msg) toast(msg);
    await load();
    return true;
  } catch (e) {
    toast(T("saveFail") + ": " + e.message);
    return false;
  }
}
/* applications whose "application received" email arrived are marked applied by the server; tell the user */
/** How much of their Claude plan is left, as Claude Code itself says it. Asking costs nothing. */
async function claudeUse() {
  const box = $("#ch-use");
  if (document.hidden || !state.feat?.claude) return;
  let U = [];
  try {
    U = (await api("/api/claude/usage")).usage;
  } catch {}
  box.hidden = !U.length;
  box.replaceChildren(
    ...U.map(u => {
      const left = 100 - u.used,
        at = u.resets ? new Date(u.resets) : null,
        day = at && ymd(at) !== todayYmd() ? fmtShort(at) + " " : "";
      return h(
        "div",
        {
          title: L2(
            "Cuenta todo lo que haces con Claude, también fuera de Radar",
            "Everything you do with Claude counts, also outside Radar",
          ),
        },
        u.week ? L2("Esta semana queda ", "Left this week: ") : L2("Ahora te queda ", "Left now: "),
        h("b", { text: left + "%" }),
        h("div", { text: at ? L2("Se renueva: ", "Renews: ") + day + hm(at) : "" }),
        h("i", { style: `--left:${left}%;--c:var(${left <= 10 ? "--bad" : left <= 25 ? "--amber" : "--good"})` }),
      );
    }),
  );
}
async function checkMail(force) {
  try {
    const r = await api("/api/mail/confirmations", { method: "POST", body: JSON.stringify({ force: !!force }) });
    if (r.marked?.length) {
      toast(T("mailApplied", r.marked.map(m => m.company).join(", ")));
      await load();
      if (state.lastMain === "jobs") loadJobs();
    }
  } catch {}
}
const markApplied = async a => {
  if (await write(() => api("/api/apps/applied", { method: "POST", body: JSON.stringify({ key: a.key }) }), T("appliedDone", a.company))) {
    closeLayer();
    if (state.lastMain === "jobs") loadJobs();
  }
};
const updateApp = (key, patch, msg = T("saved")) =>
  write(() => api("/api/apps/update", { method: "POST", body: JSON.stringify({ key, patch }) }), msg);
const saveEvent = ev => write(() => api("/api/events", { method: "POST", body: JSON.stringify(ev) }), T("saved"));
const deleteEvent = id => write(() => api("/api/events/" + encodeURIComponent(id), { method: "DELETE" }), T("deleted"));

/* ---- very personal data, hidden (src/redact.js): ⟦DNI⟧ is drawn as a black block that says what it hides ---- */
const HID = () => ({
  DNI: "DNI",
  NIE: "NIE",
  IBAN: "IBAN",
  CARD: L2("tarjeta", "card"),
  SSN: L2("nº de la Seguridad Social", "social security number"),
  PASSPORT: L2("pasaporte", "passport"),
  PASSWORD: L2("contraseña", "password"),
  CODE: L2("código de acceso", "access code"),
});
const hidLabel = k => L2("Dato oculto: ", "Hidden: ") + (HID()[k] || k);
function hidden(text) {
  return String(text ?? "")
    .split(/⟦([A-Z]+)⟧/)
    .map((x, i) => (i % 2 ? h("span", { class: "redact", title: hidLabel(x), "aria-label": hidLabel(x), role: "img" }, "█████") : x));
}
const hiddenHtml = s =>
  s.replace(/⟦([A-Z]+)⟧/g, (m, k) => `<span class="redact" title="${hidLabel(k)}" aria-label="${hidLabel(k)}" role="img">█████</span>`);
