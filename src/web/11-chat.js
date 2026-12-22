/* ---------------- chat (Claude Code via the local server) ---------------- */
const chat = {
  mode: lsGet("radar.chatmode", "chat"),
  turns: lsGet("radar.chat", []),
  sessionId: lsGet("radar.session", null),
  sessionVer: lsGet("radar.sessionVer", null),
  busy: false,
  ctl: null,
  live: null,
  proposals: lsGet("radar.proposals", {}),
};
function chatSummary() {
  // Only what the chat needs to answer well; anything else it can Read from the repo.
  const apps = [...state.apps.values()].sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));
  const t = todayYmd(),
    weekAgo = Date.now() - 7 * 864e5,
    clip = (x, n) => {
      x = String(x || "")
        .replace(/\s+/g, " ")
        .trim();
      return x.length > n ? "…" + x.slice(-n) : x;
    };
  const active = apps.filter(a => ["interview", "offer", "drafted"].includes(a.status) || (a.status === "applied" && !isStale(a)));
  const quiet = apps.filter(a => a.status === "applied" && isStale(a));
  const closedCounts = {};
  for (const a of apps) if (!OPEN_ST.includes(a.status)) closedCounts[a.status] = (closedCounts[a.status] || 0) + 1;
  const line = a =>
    `- key=${a.key} | ${a.company} | ${a.role} | ${a.status} | sent ${a.date || "?"}${a.fit != null ? ` | fit ${a.fit}` : ""}${a.followDue ? ` | follow-up ${a.followUp}` : ""}${["interview", "offer"].includes(a.status) ? ` | ${clip(a.notes, 220)}` : ""}`;
  const evs = eventsList()
    .filter(e => !e.virtual && e.status !== "cancelled" && (e.status === "pending" || (evEnd(e)?.getTime() ?? 0) >= weekAgo))
    .sort((x, y) => (evStart(x) || 0) - (evStart(y) || 0));
  const fmtEv = e => {
    const a = appOf(e),
      s = e.start ? new Date(e.start) : null;
    return `- id=${e.id} | ${e.kind} | ${e.status || "scheduled"} | ${s ? `${ymd(s)} ${hm(s)}-${hm(evEnd(e))}` : e.date || "no date"} | ${evLabel(e)}${a ? ` [key=${a.key}]` : ""}${e.with ? ` with ${e.with}` : ""}${e.notes ? ` | ${clip(e.notes, 140)}` : ""}`;
  };
  const s60 = findSlots({ durationMin: 60, from: t, to: addDaysYmd(t, 14) }),
    s90 = findSlots({ durationMin: 90, from: t, to: addDaysYmd(t, 14) });
  const slotLines = list => list.map(x => `${x.day.slice(5)} ${hm(x.earliest)}-${hm(x.latest)}`).join("; ") || "none";
  const av = Object.entries(state.avail.windows || {})
    .filter(([, w]) => w.length)
    .map(([d, w]) => `${d} ${w.join(",")}`)
    .join("; ");
  const fx = Object.entries(state.avail.fixed || {})
    .map(([d, w]) => `${d} ${w.join(",")}`)
    .join("; ");
  const ranked = state.jobsLoaded ? rankedJobs() : [];
  return [
    `Active applications (${active.length}):`,
    ...active.map(line),
    "",
    `Applied but quiet 30+ days (${quiet.length}): ${quiet.map(a => a.company).join(", ") || "none"}. Closed: ${
      Object.entries(closedCounts)
        .map(([k, v]) => `${v} ${k}`)
        .join(", ") || "none"
    }. Read job_search_tracker.csv for their keys and details if a question needs them.`,
    "",
    "Events (pending, upcoming, last 7 days):",
    ...evs.map(fmtEv),
    "",
    `Availability (${TZ}): ${av}. Fixed: ${fx || "none"}.${(state.avail.daysOff || []).length ? ` Days off (holidays, vacation; Saturday's hours): ${state.avail.daysOff.join(", ")}.` : ""}${(state.avail.offWeek || []).length ? ` In a week with a day off, ${state.avail.offWeek.join(", ")} follow a normal workday's hours (no remote work, no early leave); the free windows below already apply it.` : ""} Buffer ${state.avail.bufferMin ?? 15} min, notice ${state.avail.minNoticeHours ?? 12} h.`,
    `Free start windows, next 14 days (MM-DD earliest-latest start), 60 min: ${slotLines(s60)}`,
    `90 min: ${slotLines(s90)}`,
    ...(openTopics().length
      ? [
          "",
          `Study list (what they could not explain in past interviews; use it when preparing the next one): ${openTopics()
            .slice(0, 30)
            .map(t => t.title)
            .join("; ")}`,
        ]
      : []),
    ...(state.notes.length
      ? [
          "",
          `Recent journal notes (${Math.min(12, state.notes.length)} of ${state.notes.length}; radar/notes.json has all):`,
          ...[...state.notes]
            .sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)))
            .slice(0, 12)
            .map(
              n => `- ${String(n.createdAt).slice(0, 10)}${n.appKey ? ` [${n.appKey}]` : ""}: ${n.text.replace(/\s+/g, " ").slice(0, 220)}`,
            ),
        ]
      : []),
    ...(state.jobsLoaded
      ? [
          "",
          `Top new postings (${Math.min(10, ranked.length)} of ${ranked.length} new; key | title | company | fit | first seen):`,
          ...ranked.slice(0, 10).map(j => `- ${j.key} | ${j.title} | ${j.company} | ${j.fit} | ${j.first_seen}`),
        ]
      : []),
  ].join("\n");
}
/** Big "open" buttons for the CV / cover-letter PDFs an answer mentions (newest paths win, one per kind). */
function docButtons(text, el) {
  const paths = [...new Set(String(text).match(/(?:cv|cover_letters|documents\/applications)\/[\w.\/-]+\.pdf/g) || [])];
  if (!paths.length) return;
  const label = p =>
    /^cover_letters\//.test(p) || /cover/i.test(p)
      ? LANG === "es"
        ? "Abrir carta (PDF)"
        : "Open cover letter (PDF)"
      : /^cv\//.test(p) || /\bcv\b/i.test(p)
        ? LANG === "es"
          ? "Abrir CV (PDF)"
          : "Open CV (PDF)"
        : LANG === "es"
          ? "Abrir PDF"
          : "Open PDF";
  const row = h("div", { class: "docbtns" });
  paths.slice(0, 4).forEach((p, i) => {
    const a = h("a", {
      href: `/api/file?path=${encodeURIComponent(p)}`,
      target: "_blank",
      rel: "noopener",
      class: i > 1 ? "sec" : "",
      title: p,
      text: label(p),
    });
    row.append(a);
  });
  el.append(row);
}
function md(text) {
  const lines = redact(String(text)).split("\n"),
    out = [];
  let list = null,
    inCode = false,
    code = [],
    tbl = null;
  const tblHtml = t =>
    `<table><thead><tr>${t.head.map(c => `<th>${inline(c)}</th>`).join("")}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const inline = s =>
    hiddenHtml(esc(s))
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
      .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=$|[\s).,;:!?])/g, "$1<i>$2</i>")
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)&]+)\)/g, '<a href="$2">$1</a>')
      .replace(/(^|[\s(])(https:\/\/[^\s<>"')]*[^\s<>"').,;:!?])/g, '$1<a href="$2">$2</a>')
      .replace(
        /(^|[\s(>])((?:cv|cover_letters|documents\/applications)\/[\w.\/-]+\.(?:pdf|md))/g,
        (m0, pre, path) =>
          `${pre}<a class="file" href="/api/file?path=${encodeURIComponent(path)}" target="_blank" rel="noopener">${path}</a>`,
      );
  let quote = null;
  const flushQ = () => {
    if (quote) {
      out.push(`<blockquote>${quote.join("<br>")}</blockquote>`);
      quote = null;
    }
  };
  const flush = () => {
    flushQ();
    if (list) {
      out.push(`<${list.t}>${list.items.map(i => `<li>${i}</li>`).join("")}</${list.t}>`);
      list = null;
    }
  };
  for (const ln of lines) {
    if (/^```/.test(ln)) {
      if (inCode) {
        out.push(`<pre>${hiddenHtml(esc(code.join("\n")))}</pre>`);
        code = [];
        inCode = false;
      } else {
        flush();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      code.push(ln);
      continue;
    }
    let m;
    if (/^\s*\|.*\|\s*$/.test(ln)) {
      flush();
      const cells = ln
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map(c => c.trim());
      if (cells.every(c => /^:?-{2,}:?$/.test(c))) continue;
      if (!tbl) {
        tbl = { head: cells, rows: [] };
      } else tbl.rows.push(cells);
      continue;
    }
    if (tbl) {
      out.push(tblHtml(tbl));
      tbl = null;
    }
    if ((m = /^\s*>\s?(.*)$/.exec(ln))) {
      if (list) {
        const q = quote;
        quote = null;
        flush();
        quote = q;
      }
      (quote ||= []).push(inline(m[1]));
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(ln)) {
      flush();
      out.push("<hr>");
      continue;
    }
    if ((m = /^\s*[-*•]\s+(.*)$/.exec(ln))) {
      if (!list || list.t !== "ul") {
        flush();
        list = { t: "ul", items: [] };
      }
      list.items.push(inline(m[1]));
      continue;
    }
    if ((m = /^\s*\d+[.)]\s+(.*)$/.exec(ln))) {
      if (!list || list.t !== "ol") {
        flush();
        list = { t: "ol", items: [] };
      }
      list.items.push(inline(m[1]));
      continue;
    }
    flush();
    if ((m = /^#{1,4}\s+(.*)$/.exec(ln))) out.push(`<h4>${inline(m[1])}</h4>`);
    else if (ln.trim()) out.push(`<p>${inline(ln)}</p>`);
  }
  if (inCode) out.push(`<pre>${hiddenHtml(esc(code.join("\n")))}</pre>`);
  if (tbl) out.push(tblHtml(tbl));
  flush();
  return out.join("");
}
function splitActions(text) {
  const actions = [];
  const clean = String(text).replace(/```radar-action\s*\n([\s\S]*?)```/g, (_, body) => {
    try {
      const a = JSON.parse(body.trim());
      if (a && typeof a === "object") actions.push(a);
    } catch {}
    return "";
  });
  // the block a Radar application run ends with is for Radar, which records the application from it (also while it streams in)
  return {
    clean: clean
      .replace(/<radar-application>[\s\S]*?(?:<\/radar-application>|$)/g, "")
      .replace(/<radar-form>[\s\S]*?(?:<\/radar-form>|$)/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim(),
    actions,
  };
}
/** Claude sometimes writes a key of its own ("acme_graphics_developer"): the application it means, by company and then role. */
function appKeyOf(k) {
  if (!k || state.apps.has(k)) return k;
  const flat = x =>
      norm(x)
        .replace(/[^a-z0-9]+/g, " ")
        .trim(),
    t = " " + flat(k) + " ";
  const hits = [...state.apps.values()].filter(a => flat(a.company) && t.includes(" " + flat(a.company) + " "));
  if (!hits.length) return k;
  const words = a =>
      flat(a.role)
        .split(" ")
        .filter(w => w.length > 2),
    score = a => words(a).filter(w => t.includes(" " + w + " ")).length / (words(a).length || 1);
  return hits.sort(
    (x, y) =>
      score(y) - score(x) || OPEN_ST.includes(y.status) - OPEN_ST.includes(x.status) || String(y.date).localeCompare(String(x.date)),
  )[0].key;
}
function describeAction(a) {
  for (const k of ["key", "appKey"]) if (a[k]) a[k] = appKeyOf(a[k]);
  const app = state.apps.get(a.key || a.appKey);
  const who = app ? app.company : a.key || a.appKey || "";
  if (a.type === "set_status") return `${who}: ${T("status").toLowerCase()} → ${stLabel(a.status)}${a.reason ? ` (${a.reason})` : ""}`;
  if (a.type === "add_note") return `${who}: ${T("notes").toLowerCase()} · ${String(a.text || "").slice(0, 140)}`;
  if (a.type === "set_follow_up") return `${who}: ${T("followUp").toLowerCase()} → ${a.date}`;
  if (a.type === "add_event") return `${T("k_" + (a.kind || "other"))}: ${a.title || who} · ${a.date}${a.time ? " " + a.time : ""}`;
  if (a.type === "set_search")
    return (
      (LANG === "es" ? "Búsqueda cambiada" : "Search changed") +
      [a.jobs, a.places]
        .filter(Boolean)
        .map(x => ": " + [x].flat().join(", "))
        .join("")
    );
  if (a.type === "set_profile")
    return (
      L2("Apuntado en tu perfil", "Saved in your profile") +
      ": " +
      [
        ...(a.name ? [a.name] : []),
        ...Object.entries(a.facts || {})
          .filter(([k]) => TOPIC_UI()[k])
          .map(
            ([k, v]) =>
              `${TOPIC_UI()[k][0].toLowerCase()} (${String(Array.isArray(v) ? v.join("; ") : (v ?? ""))
                .replace(/\s+/g, " ")
                .slice(0, 140)})`,
          ),
      ].join(", ")
    );
  if (a.type === "find_old_data") return L2("Buscar tus datos de antes", "Look for your earlier data");
  if (a.type === "open_documents") return L2("Abrir el CV y la carta", "Open the CV and letter");
  if (a.type === "prepare_application") {
    const t = prepTarget(a);
    return (
      L2("Preparar el CV y la carta", "Prepare the CV and letter") + (t ? `: ${[t.title, t.company].filter(Boolean).join(" · ")}` : "")
    );
  }
  if (a.type === "open_profile") return L2("Abrir tu perfil", "Open your profile");
  if (a.type === "run_search") return LANG === "es" ? "Buscar ofertas nuevas" : "Search for new postings";
  if (a.type === "sort_jobs") return LANG === "es" ? "Ordenar las ofertas" : "Sort the postings";
  if (a.type === "add_journal") return `${T("tabNotes")}: ${String(a.text || "").slice(0, 160)}`;
  if (a.type === "set_job") {
    const j = state.jobs.find(x => x.key === a.key);
    return `${j ? `${j.title} · ${j.company}` : a.key} → ${[a.fit ? T("fitL")[a.fit] : null, a.status ? T("stJob")[a.status] : null].filter(Boolean).join(", ")}`;
  }
  if (a.type === "update_event") {
    const e = state.events.get(a.id);
    return `${e ? evLabel(e) : a.id} → ${[a.date, a.time, a.durationMin ? a.durationMin + " min" : null, a.status ? T("e_" + a.status) : null].filter(Boolean).join(" ")}`;
  }
  if (a.type === "draft_email")
    return (
      L2("Dejar en tus borradores", "Put in your drafts") +
      (a.to ? ` (${a.to})` : who ? ` · ${who}` : "") +
      ": " +
      String(a.subject || String(a.body || "").split("\n")[0]).slice(0, 120)
    );
  if (a.type === "set_availability") return L2("Cambiar tus horarios", "Change your hours") + ": " + availChanges(a).join("; ");
  if (a.type === "check_mail") return L2("Revisar el correo", "Check email");
  if (a.type === "remember") return L2("Lo recordaré siempre", "I will always remember") + ": " + String(a.text || "").slice(0, 160);
  if (a.type === "forget") return L2("Olvidado", "Forgotten") + ": " + String(a.text || "").slice(0, 160);
  if (a.type === "keep_fact")
    return (
      L2("Lo recordaré", "I will remember") +
      (a.until ? ` (${L2("hasta el", "until")} ${fmtYmd(a.until, { day: "numeric", month: "short" })})` : "") +
      ": " +
      String(a.text || "").slice(0, 160)
    );
  if (a.type === "forget_fact") return L2("Ya no lo recuerdo", "No longer kept") + ": " + String(a.text || "").slice(0, 160);
  return JSON.stringify(a).slice(0, 160);
}
/** What a set_availability action changes, in words; and the availability after it. */
const ranges = v => (Array.isArray(v) ? v : String(v ?? "").split(",")).map(x => String(x).trim()).filter(Boolean);
function availChanges(a) {
  const out = [];
  for (const [d, v] of Object.entries(a.windows || {}))
    if (DAYS.includes(d)) out.push(`${dayName(d)} ${ranges(v).join(", ") || L2("sin huecos", "no time")}`);
  for (const [d, v] of Object.entries(a.fixed || {}))
    if (DAYS.includes(d))
      out.push(`${L2("reuniones fijas", "fixed meetings")} ${dayName(d)}: ${ranges(v).join(", ") || L2("ninguna", "none")}`);
  if (a.daysOffAdd?.length)
    out.push(L2("días libres: ", "days off: ") + a.daysOffAdd.map(x => fmtYmd(x, { day: "numeric", month: "short" })).join(", "));
  if (a.daysOffRemove?.length)
    out.push(L2("ya no libres: ", "no longer off: ") + a.daysOffRemove.map(x => fmtYmd(x, { day: "numeric", month: "short" })).join(", "));
  if (Array.isArray(a.offWeek))
    out.push(
      L2("en semanas con día libre, horario normal: ", "in weeks with a day off, normal hours: ") +
        (a.offWeek.map(dayName).join(", ") || L2("ninguno", "none")),
    );
  if (a.bufferMin != null) out.push(L2(`margen ${a.bufferMin} min`, `buffer ${a.bufferMin} min`));
  if (a.minNoticeHours != null) out.push(L2(`antelación ${a.minNoticeHours} h`, `notice ${a.minNoticeHours} h`));
  return out;
}
function nextAvail(a) {
  const A = JSON.parse(JSON.stringify(state.avail || {})),
    ok = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
  A.windows = { ...(A.windows || {}) };
  A.fixed = { ...(A.fixed || {}) };
  for (const [d, v] of Object.entries(a.windows || {})) if (DAYS.includes(d)) A.windows[d] = ranges(v).filter(r => parseRange(r));
  for (const [d, v] of Object.entries(a.fixed || {})) if (DAYS.includes(d)) A.fixed[d] = ranges(v).filter(r => parseRange(r));
  const off = new Set(A.daysOff || []);
  for (const d of a.daysOffAdd || []) if (ok(d)) off.add(d);
  for (const d of a.daysOffRemove || []) off.delete(d);
  A.daysOff = [...off].sort();
  if (Array.isArray(a.offWeek)) A.offWeek = a.offWeek.filter(d => WORKDAYS.includes(d));
  for (const k of ["bufferMin", "minNoticeHours"])
    if (a[k] != null && Number.isFinite(Number(a[k]))) A[k] = Math.max(0, Math.min(k === "bufferMin" ? 240 : 168, Number(a[k])));
  return A;
}
const AUTO = [
  "set_search",
  "run_search",
  "sort_jobs",
  "set_profile",
  "find_old_data",
  "open_profile",
  "open_documents",
  "check_mail",
  "remember",
  "forget",
  "keep_fact",
  "forget_fact",
  "set_availability",
]; // the user just asked for these in the chat
/** Changes to what Radar keeps (the profile the CVs are written from, the search, the rules every chat follows): applied
 *  at once only when the answer read nothing written by others. After a posting or a page was read in that turn, they
 *  wait for a click, so text hidden in a posting cannot rewrite the profile or leave a standing rule (2026 audit). */
const KEEPS = ["set_profile", "set_search", "remember", "keep_fact", "set_availability"];
const autoApply = (a, readOthers) => AUTO.includes(a.type) && !(readOthers && KEEPS.includes(a.type));
/** Did this turn read anything written by others: a tool call (a posting file, a page) or a link in the message? */
const readOthers = (sent, tools) => tools > 0 || /https?:\/\//i.test(String(sent || ""));
async function sortJobs2() {
  const t = await api("/api/triage", { method: "POST", body: JSON.stringify({ scope: "all" }) });
  state.scrape = { ...(state.scrape || {}), triage: t };
  renderScrapeCard();
  pollScrape();
}
/** The posting a prepare_application action means: by its key, else by its link. */
function prepTarget(a) {
  const j = state.jobs.find(x => x.key === a.key) || (a.url ? state.jobs.find(x => x.url === a.url) : null),
    p = state.apps.get(a.key) || (a.url ? [...state.apps.values()].find(x => x.source === a.url) : null);
  const url = j?.url || p?.source || (/^https:\/\//.test(a.url || "") ? a.url : "");
  if (!j && !p && !url) return null;
  return { j, p, url, title: j?.title || p?.role || "", company: j?.company || p?.company || "" };
}
async function applyAction(a) {
  for (const k of ["key", "appKey"]) if (a[k]) a[k] = appKeyOf(a[k]);
  if (AUTO.includes(a.type)) {
    try {
      if (a.type === "find_old_data") {
        openImport();
        return true;
      }
      if (a.type === "check_mail") {
        setView("mail");
        startMail();
        return true;
      }
      if (a.type === "open_profile") {
        setView("profile");
        return true;
      }
      if (a.type === "keep_fact" || a.type === "forget_fact") {
        await api("/api/chat/facts", {
          method: "POST",
          body: JSON.stringify(a.type === "keep_fact" ? { add: a.text, until: a.until } : { remove: a.text }),
        });
        return true;
      }
      if (a.type === "set_availability") {
        await api("/api/settings", { method: "POST", body: JSON.stringify({ availability: nextAvail(a) }) });
        state.finder = null;
        await load();
        return true;
      }
      if (a.type === "remember" || a.type === "forget") {
        await api("/api/chat/rules", {
          method: "POST",
          body: JSON.stringify(a.type === "remember" ? { add: a.text } : { remove: a.text }),
        });
        return true;
      }
      if (a.type === "open_documents") {
        const j = state.jobs.find(x => x.key === a.key),
          p = state.apps.get(a.key);
        if (!j && !p) throw new Error(String(a.key));
        openDocs(j || { ...p, title: p.role, url: p.source }, p);
        return true;
      }
      if (a.type === "set_profile") {
        await api("/api/profile", { method: "POST", body: JSON.stringify({ facts: a.facts || {}, ...(a.name ? { name: a.name } : {}) }) });
        await load();
        return true;
      }
      if (a.type === "set_search") {
        const b = {};
        for (const k of ["jobs", "places", "remote", "tech", "avoid", "about", "name", "portals"]) if (a[k] !== undefined) b[k] = a[k];
        await api("/api/profile", { method: "POST", body: JSON.stringify({ ...b, language: LANG }) });
        await load();
        await loadScrape();
      }
      if (innerWidth > 1100) setView("jobs");
      if (a.type === "run_search") await startScrape();
      else if (a.type === "set_search" && ["jobs", "places", "remote", "tech", "portals"].some(k => a[k] !== undefined))
        await startScrape(true);
      else await sortJobs2();
      return true;
    } catch (e) {
      toast(T("saveFail") + ": " + e.message);
      return false;
    }
  }
  if (a.type === "prepare_application") {
    const t = prepTarget(a);
    if (!t) {
      toast(L2("No encuentro esa oferta", "I cannot find that posting"));
      return false;
    }
    // with the ai-job-search workflow: the same as the "Prepare application" button; else Radar's own CV and letter
    if (state.feat.apply && t.url) {
      setTimeout(() => workTask(`/apply ${t.url}`, `${T("pkPrep")} · ${t.title} (${t.company})`));
      return true;
    }
    if (t.j || t.p) {
      openDocs(t.j || { ...t.p, title: t.p.role, url: t.p.source }, t.p);
      return true;
    }
    toast(L2("No encuentro esa oferta", "I cannot find that posting"));
    return false;
  }
  if (a.type === "draft_email") {
    try {
      const r = await api("/api/mail/compose", {
        method: "POST",
        body: JSON.stringify({ appKey: a.appKey || a.key || null, to: a.to || "", subject: a.subject || "", text: a.body || a.text || "" }),
      });
      toast(
        r.inThread
          ? L2(
              "Borrador guardado en tu correo, dentro de la conversación con la empresa. Revísalo y envíalo tú.",
              "Draft saved in your mail, inside the conversation with the company. Check it and send it yourself.",
            )
          : L2("Borrador guardado en tu correo. Revísalo y envíalo tú.", "Draft saved in your mail. Check it and send it yourself."),
      );
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  }
  if (a.type === "set_status" && STATUSES.includes(a.status)) return updateApp(a.key, { status: a.status, reason: a.reason || "" });
  if (a.type === "add_note" && a.text) return updateApp(a.key, { addNote: String(a.text) });
  if (a.type === "set_follow_up" && /^\d{4}-\d{2}-\d{2}$/.test(a.date)) return updateApp(a.key, { followUp: a.date });
  if (a.type === "add_event" && /^\d{4}-\d{2}-\d{2}$/.test(a.date)) {
    const ev = {
      appKey: a.appKey || a.key || null,
      kind: KINDS.includes(a.kind) ? a.kind : "other",
      title: a.title || null,
      with: a.with || null,
      notes: a.notes || null,
      status: "scheduled",
      date: null,
      start: null,
      end: null,
    };
    if (/^\d{1,2}:\d{2}$/.test(a.time || "")) {
      const { y, m, d } = parseYmd(a.date),
        [hh, mm] = a.time.split(":").map(Number),
        s = zoned(y, m, d, hh, mm);
      ev.start = s.toISOString();
      ev.end = new Date(s.getTime() + (Number(a.durationMin) || 60) * 60000).toISOString();
    } else ev.date = a.date;
    return saveEvent(ev);
  }
  if (a.type === "add_journal" && a.text)
    return saveNote({ text: String(a.text), appKey: a.appKey && state.apps.has(a.appKey) ? a.appKey : null });
  if (a.type === "set_job") {
    const body = { key: a.key };
    if (["low", "medium", "high"].includes(a.fit)) body.fit = a.fit;
    if (["new", "skipped", "applied"].includes(a.status)) body.status = a.status;
    return jobUpdate(body);
  }
  if (a.type === "update_event") {
    const e = state.events.get(a.id);
    if (!e || e.virtual) {
      toast(T("saveFail"));
      return false;
    }
    const ev = { ...e };
    if (["scheduled", "pending", "done", "cancelled"].includes(a.status)) ev.status = a.status;
    else if (a.date && ev.status === "pending") ev.status = "scheduled";
    const dur = Number(a.durationMin) || (e.start && e.end ? Math.round((new Date(e.end) - new Date(e.start)) / 60000) : 60);
    if (/^\d{4}-\d{2}-\d{2}$/.test(a.date || "") || /^\d{1,2}:\d{2}$/.test(a.time || "")) {
      const date = a.date || (e.start ? ymd(new Date(e.start)) : e.date),
        time = a.time || (e.start ? hm(new Date(e.start)) : null);
      if (date && time) {
        const { y, m, d } = parseYmd(date),
          [hh, mm] = time.split(":").map(Number),
          s = zoned(y, m, d, hh, mm);
        ev.start = s.toISOString();
        ev.end = new Date(s.getTime() + dur * 60000).toISOString();
        ev.date = null;
      } else if (date) {
        ev.date = date;
        ev.start = null;
        ev.end = null;
      }
    } else if (a.durationMin && e.start) {
      ev.end = new Date(new Date(e.start).getTime() + dur * 60000).toISOString();
    }
    return saveEvent(ev);
  }
  toast("?");
  return false;
}
function withEarlier(text) {
  const said = chat.turns
    .filter(t => t.role === "user" || t.role === "assistant")
    .slice(-8)
    .map(
      t =>
        `${t.role === "user" ? "User" : "You"}: ${String(t.content || "")
          .replace(/```radar-action[\s\S]*?```/g, "")
          .trim()
          .slice(0, 1500)}`,
    );
  return said.length
    ? `Earlier in this conversation, before Radar had to start it again (an update, a task in work mode, an expired session). For context only: what you said then about what you cannot do may be out of date, today's instructions apply:\n${said.join("\n\n")}\n\nNow the user says:\n${text}`
    : text;
}
function saveChat() {
  const n = chat.turns.length - 60;
  if (n > 0 && !chat.busy) {
    chat.turns = chat.turns.slice(n);
    chat.proposals = Object.fromEntries(
      Object.entries(chat.proposals)
        .map(([k, v]) => {
          const [t, a] = k.split(".");
          return [`${t - n}.${a}`, v];
        })
        .filter(([k]) => !k.startsWith("-")),
    );
  }
  lsSet("radar.chat", chat.turns.slice(-60));
  lsSet("radar.session", chat.sessionId);
  lsSet("radar.sessionVer", chat.sessionId ? chat.sessionVer || state.app?.version || null : null);
  lsSet("radar.proposals", chat.proposals);
  lsSet("radar.chatmode", chat.mode);
}
/** Run one of the repo's workflows (/apply, /fill-form...) right here: a fresh Claude Code session in work mode. */
function workTask(command, label, opts) {
  if (chat.busy) {
    toast(T("workBusy"));
    return;
  }
  chat.mode = "work";
  chat.sessionId = null;
  chat.proposals = {};
  chat.autoProceed = /^\/(apply|fill-form)\s/.test(command);
  chat.redo = !!(opts && opts.redo);
  chat.label = label || command;
  chat.turns.push({ role: "note", content: T("workStarted", label || command) });
  saveChat();
  if (innerWidth <= 1100) setView("chat");
  askClaude(command);
}
function exitWork() {
  if (chat.busy) return;
  chat.mode = "chat";
  chat.sessionId = null;
  chat.turns.push({ role: "note", content: T("workExit") });
  saveChat();
  renderChat();
}
function quickAnswers(a) {
  const picked = new Set(),
    el = h("div", { class: "opts" });
  for (const o of a.options.slice(0, 8).map(String))
    el.append(
      h(
        "button",
        {
          type: "button",
          onclick: e => {
            if (!a.many) return askClaude(o);
            picked.has(o) ? picked.delete(o) : picked.add(o);
            e.currentTarget.setAttribute("aria-pressed", String(picked.has(o)));
          },
        },
        o,
      ),
    );
  if (a.many)
    el.append(
      h(
        "button",
        {
          type: "button",
          class: "btn primary",
          onclick: () =>
            picked.size
              ? askClaude([...picked].join(", "))
              : toast(L2("Elige al menos una, o pulsa Saltar", "Choose at least one, or press Skip")),
        },
        L2("Listo", "Done"),
      ),
    );
  el.append(
    h(
      "button",
      { type: "button", class: "skip", onclick: () => askClaude(L2("Saltar esta pregunta", "Skip this question")) },
      L2("Saltar", "Skip"),
    ),
  );
  return el;
}
/** Follows the newest text only while the person is at the end: if they scroll up to read, the chat stays there. */
const atEnd = box => box.scrollHeight - box.scrollTop - box.clientHeight < 40;
/** Draws what Claude is writing, at most once per frame: every new word drew the whole answer again. */
function perFrame(draw) {
  let due = 0;
  const run = () => {
    due = 0;
    draw();
  };
  return {
    soon: () => {
      due ||= requestAnimationFrame(run);
    },
    stop: () => cancelAnimationFrame(due),
  };
}
function renderChat(toEnd = false) {
  let quick = null;
  const box = $("#ch-msgs"),
    follow = toEnd || atEnd(box),
    was = box.scrollTop;
  box.replaceChildren();
  if (state.loaded !== undefined && state.feat && !state.feat.claude) box.append(connectCard());
  else if (!chat.turns.length) box.append(h("div", { class: "msg bot" }, h("p", { text: T("chatHello") })));
  const wb = $("#workbar");
  if (wb) {
    wb.hidden = chat.mode !== "work";
    $("#workbar-text").textContent = T("workBar");
    $("#work-exit").textContent = T("workExit");
    $("#work-exit").disabled = chat.busy;
  }
  chat.turns.forEach((t, ti) => {
    if (t.role === "note") {
      box.append(h("div", { class: "msg note", text: t.content }));
      return;
    }
    if (t.role === "user") {
      box.append(h("div", { class: "msg user" }, ...hidden(redact(t.content))));
      return;
    }
    const { clean, actions } = splitActions(t.content);
    if (clean) {
      const m = h("div", { class: "msg bot" });
      m.innerHTML = md(clean);
      docButtons(clean, m);
      if (/```/.test(clean))
        m.append(
          h(
            "button",
            {
              class: "btn small copy",
              onclick: () => {
                const c = /```[a-z]*\n([\s\S]*?)```/.exec(clean);
                copyText(c ? c[1].trim() : clean, m);
              },
            },
            T("copy"),
          ),
        );
      box.append(m);
    }
    actions.forEach((a, ai) => {
      const pid = `${ti}.${ai}`,
        st = chat.proposals[pid] || "open";
      if (a.type === "options") {
        if (ti === chat.turns.length - 1 && !chat.busy && Array.isArray(a.options)) quick = quickAnswers(a);
        return;
      }
      if (AUTO.includes(a.type) && st === "applied") {
        box.append(h("div", { class: "did", text: describeAction(a) }));
        return;
      }
      const card = h(
        "div",
        { class: "proposal" + (st !== "open" ? " done" : "") },
        h("div", {}, h("b", { text: T("proposal") + ": " }), h("span", { text: describeAction(a) })),
      );
      if (st === "open")
        card.append(
          h(
            "div",
            { class: "acts" },
            h(
              "button",
              {
                class: "btn small primary",
                onclick: async () => {
                  if (await applyAction(a)) {
                    chat.proposals[pid] = "applied";
                    saveChat();
                    renderChat();
                  }
                },
              },
              T("apply"),
            ),
            h(
              "button",
              {
                class: "btn small",
                onclick: () => {
                  chat.proposals[pid] = "discarded";
                  saveChat();
                  renderChat();
                },
              },
              T("discard"),
            ),
          ),
        );
      else card.append(h("div", { class: "faint", text: T(st === "applied" ? "appliedP" : "discardedP") }));
      box.append(card);
    });
    if (t.cost != null) box.append(h("div", { class: "cost", text: `$${Number(t.cost).toFixed(3)}` }));
  });
  if (quick) box.append(quick);
  if (chat.busy && chat.live) box.append(chat.live);
  $("#ch-sugg").replaceChildren(
    ...(chat.turns.length || state.feat?.setup ? [] : T("sugg").map(s => h("button", { onclick: () => askClaude(s) }, s))),
  );
  box.scrollTop = follow ? box.scrollHeight : was;
}
async function askClaude(text) {
  text = String(text || "").trim();
  if (!text) return;
  if (chat.busy) return toast(L2("Claude está respondiendo, espera un momento", "Claude is answering, one moment"));
  if (innerWidth <= 1100 && state.view !== "chat") setView("chat");
  // Claude Code keeps the first message's instructions for a whole conversation: after an update, a new one, told what was said
  let send = text;
  if (chat.mode === "chat" && chat.sessionId && chat.sessionVer !== (state.app?.version || null)) chat.sessionId = null;
  // a new Claude Code conversation for the same chat (after an update, a task, an expired one): told what was said
  if (chat.mode === "chat" && !chat.sessionId) send = withEarlier(text);
  chat.turns.push({ role: "user", content: text });
  saveChat();
  chat.busy = true;
  chat.ctl = new AbortController();
  setMood("think");
  const live = h("div", { style: "display:flex;flex-direction:column;gap:6px;align-self:stretch" }),
    bubble = h("div", { class: "msg bot" }, h("span", { class: "thinking" }, h("i"), h("i"), h("i")));
  live.append(bubble);
  chat.live = live;
  $("#ch-send").hidden = true;
  $("#ch-stop").hidden = false;
  renderChat(true); // what they just sent is always shown
  const msgs = $("#ch-msgs"),
    grow = change => {
      const follow = atEnd(msgs);
      change();
      if (follow) msgs.scrollTop = msgs.scrollHeight;
    },
    words = perFrame(() =>
      grow(() => {
        bubble.innerHTML = md(splitActions(acc).clean.replace(/```radar-action[\s\S]*$/, "") || "…");
      }),
    );
  let acc = "",
    final = null,
    cost = null,
    err = null,
    next = null,
    tools = 0;
  try {
    const r = await fetch("/api/chat", {
      method: "POST",
      signal: chat.ctl.signal,
      headers: { "content-type": "application/json", "x-radar": "1" },
      body: JSON.stringify({
        message: send,
        sessionId: chat.sessionId,
        mode: chat.mode,
        context: {
          lang: LANG,
          tz: TZ,
          now: `${ymd(new Date())} ${hm(new Date())}`,
          autoProceed: chat.mode === "work" && !!chat.autoProceed && !chat.sessionId,
          redo: chat.mode === "work" && !!chat.redo && !chat.sessionId,
          summary: chat.mode === "work" ? "" : chatSummary(),
        },
      }),
    });
    if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || r.statusText);
    const reader = r.body.getReader(),
      dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (!chunk.startsWith("data: ")) continue;
        let ev;
        try {
          ev = JSON.parse(chunk.slice(6));
        } catch {
          continue;
        }
        // AG-UI events (see tools/radar/server.ts)
        if (ev.type === "TEXT_MESSAGE_START") {
          if (acc && !acc.endsWith("\n")) acc += "\n\n";
        } else if (ev.type === "TEXT_MESSAGE_CONTENT") {
          if (mascotMood !== "talk") setMood("talk");
          acc += ev.delta || "";
          words.soon();
        } else if (ev.type === "TOOL_CALL_START") {
          tools++;
          setMood("think");
          const verb = (T("toolLabel") || {})[ev.toolCallName] || ev.toolCallName;
          grow(() => live.insertBefore(h("div", { class: "toolline", text: `${verb} ${String(ev.detail || "").slice(0, 140)}` }), bubble));
        } else if (ev.type === "RUN_FINISHED") {
          final = ev.result?.text || acc;
          cost = ev.result?.costUsd ?? null;
          next = typeof ev.result?.next === "string" ? ev.result.next : null;
          claudeUse();
          if (ev.threadId) {
            if (chat.sessionId !== ev.threadId) chat.sessionVer = state.app?.version || null;
            chat.sessionId = ev.threadId;
          }
        } else if (ev.type === "RUN_ERROR") err = ev.message;
      }
    }
  } catch (e) {
    err = e.name === "AbortError" ? "stopped" : e.message;
  } finally {
    words.stop();
    chat.busy = false;
    chat.live = null;
    $("#ch-send").hidden = false;
    $("#ch-stop").hidden = true;
    if (err && err !== "stopped" && !final) setMood("sad", 2600);
    else if (err === "stopped") setMood("idle");
    else setMood("happy", 1500);
    if (chat.mode === "work") setTimeout(() => checkMail(true), 2000);
    if (/No conversation found/i.test(err || "") && chat.sessionId) {
      chat.sessionId = null;
      chat.turns.pop();
      return askClaude(text);
    } // old conversations expire: start a new one with the same message
    if (err === "stopped") chat.turns.push({ role: "assistant", content: (acc ? acc + "\n\n" : "") + T("stopped") });
    else if (err && !final) chat.turns.push({ role: "assistant", content: `${T("chatErr")}: ${say(err)}` });
    else {
      chat.turns.push({ role: "assistant", content: final ?? acc, cost });
      const ti = chat.turns.length - 1;
      if (chat.mode !== "work") {
        const others = readOthers(text, tools),
          mine = splitActions(final ?? acc).actions.filter((a, ai) => autoApply(a, others) && (chat.proposals[`${ti}.${ai}`] = "applied"));
        (async () => {
          for (const a of mine) await applyAction(a);
        })();
      }
    }
    saveChat();
    renderChat();
    if (chat.mode === "work") load();
    // the documents a form needed are ready: the form itself follows, in a session of its own
    if (next && !err && /^\/fill-form\s/.test(next)) setTimeout(() => workTask(next, chat.label), 600);
  }
}
