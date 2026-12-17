/* ---- job postings ---- */
async function loadJobs() {
  if (!state.scrape)
    loadScrape().then(() => {
      if (state.lastMain === "jobs") renderScrapeCard();
    });
  try {
    const d = await api("/api/jobs?days=21");
    state.jobs = d.jobs;
    state.jobsInfo = d;
    state.jobsLoaded = true;
  } catch {
    state.jobsLoaded = false;
  }
}
function jobScore(j) {
  const t = `${j.title || ""}`.toLowerCase();
  let s = { high: 60, medium: 35, low: 5 }[j.fit] ?? 10;
  const qs = state.scrape?.config?.sources?.linkedin?.queries || [];
  let best = 0;
  for (const q of qs) {
    const w = q
      .toLowerCase()
      .split(/\s+/)
      .filter(x => x.length > 2);
    if (w.length) best = Math.max(best, w.filter(x => t.includes(x)).length / w.length);
  }
  s += Math.round(best * 30);
  const d = daysSince(j.first_seen || j.date || "");
  if (d != null) s += Math.max(0, 14 - d);
  return Math.round(s);
}
/** A posting that already has a tracker row (applied via /apply or by hand) is not "new" any more. */
const normCo = s =>
  String(s || "")
    .toLowerCase()
    .replace(/\b(inc|ltd|llc|gmbh|s\.?l|s\.?a|ab|bv|ag|studios?|games|entertainment|interactive|software)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");
const normT = s =>
  String(s || "")
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, "")
    .replace(/[^a-z0-9]/g, "");
/* a posting leaves the list as soon as it has an application: from there it can be prepared, filled and sent */
const pastApp = j => !!preparedApp(j);
// The applications' names are folded once per load (state.apps is a new Map each time), not once per posting and
// application: with 1,300 postings and 80 applications that was 100,000 foldings, 0.2 s every time the list was drawn.
let appNames = { of: null, list: [], found: new Map() };
function trackerAppFor(j) {
  if (appNames.of !== state.apps)
    appNames = {
      of: state.apps,
      list: [...state.apps.values()].map(a => ({ a, ac: normCo(a.company), at: normT(a.role) })).filter(x => x.ac && x.at),
      found: new Map(),
    };
  const k = `${j.company}\u0000${j.title}`;
  if (appNames.found.has(k)) return appNames.found.get(k);
  const c = normCo(j.company),
    t = normT(j.title);
  let hit = null;
  if (c && t)
    for (const { a, ac, at } of appNames.list)
      if (
        (ac === c || (Math.min(ac.length, c.length) >= 4 && (ac.includes(c) || c.includes(ac)))) &&
        (at === t || at.includes(t) || t.includes(at))
      ) {
        hit = a;
        break;
      } // short names do not match by containment, as in the engine (trackedMatcher)
  appNames.found.set(k, hit);
  return hit;
}
function rankedJobs(filter) {
  let list = state.jobs;
  if (filter === "new") list = list.filter(j => (j.status === "new" || j.status === "ranked") && !j.repeated && !pastApp(j));
  else if (filter === "star") list = list.filter(j => j.status !== "skipped" && j.fit === "high");
  else if (filter === "applied") list = list.filter(j => j.status === "applied" || trackerAppFor(j));
  else if (filter === "recent") list = list.filter(j => daysSince(j.first_seen) != null && daysSince(j.first_seen) <= 21);
  return sortJobs(list, state.jobSort || "fit");
}
const FIT_RANK = { high: 3, medium: 2, low: 1 };
function sortJobs(list, how) {
  const byScore = (a, b) => (Number(b.rank_score) || 0) - (Number(a.rank_score) || 0) || jobScore(b) - jobScore(a);
  const recent = (a, b) => String(b.posted_date || b.first_seen || "").localeCompare(String(a.posted_date || a.first_seen || ""));
  const cmp =
    {
      fit: (a, b) => (FIT_RANK[b.fit] || 0) - (FIT_RANK[a.fit] || 0) || byScore(a, b),
      score: byScore,
      date: (a, b) => recent(a, b) || byScore(a, b),
      loc: (a, b) => !a.location - !b.location || String(a.location || "").localeCompare(String(b.location || "")) || byScore(a, b),
    }[how] || byScore;
  return [...list].sort(cmp);
}
async function jobUpdate(body) {
  return write(async () => {
    await api("/api/jobs/update", { method: "POST", body: JSON.stringify(body) });
    await loadJobs();
    if (state.jobsMode === "search" && state.hist) await runHistory();
  }, T("saved"));
}
async function dismiss(j) {
  const back = { key: j.key, status: ["new", "applied"].includes(j.status) ? j.status : "new" },
    ok = await jobUpdate({ key: j.key, status: "skipped" });
  renderJobs();
  if (ok)
    toast(L2("Oferta descartada", "Posting dismissed"), async () => {
      await jobUpdate(back);
      renderJobs();
    });
}
async function ensureSaved(j) {
  if (j.seenKey) return j.seenKey;
  if (state.jobs.some(x => x.key === j.key)) return j.key;
  const r = await api("/api/jobs/save", {
    method: "POST",
    body: JSON.stringify({ title: j.title, company: j.company, url: j.url, portal: j.portal, date: j.date, location: j.location }),
  });
  await loadJobs();
  j.seenKey = r.key;
  j.seenStatus = "new";
  return r.key;
}
async function evaluateJob(j) {
  toast(T("readingPosting"));
  let key;
  try {
    key = await ensureSaved(j);
  } catch (e) {
    toast(T("saveFail") + ": " + e.message);
    return;
  }
  let text = null;
  const fh = (j.portal === "freehire" || j.portal === "freehire-search") && j.id && !/^https:/.test(j.id);
  const ident = fh ? j.id : j.url || "";
  if (ident) {
    try {
      const d = await api(`/api/jobs/detail?portal=${fh ? "freehire" : "web"}&id=${encodeURIComponent(ident)}`);
      text = d.text ? d.text.slice(0, 7000) : null;
    } catch {}
  }
  askClaude(T("promptEval", j.title, j.company, j.location || "", j.url || "", key, text));
}
function jobRow(j, { search = false } = {}) {
  const url = safeUrl(j.url),
    st = search ? j.seenStatus : j.status,
    fit = search ? j.seenFit : j.fit,
    key = search ? j.seenKey || j.key : j.key;
  const labels = h(
    "span",
    { class: "jlabels" },
    state.fresh.has(key) ? h("span", { class: "lbl fresh", text: T("scFresh") }) : null,
    fit ? h("span", { class: "lbl " + ({ high: "green", medium: "blue", low: "" }[fit] || ""), text: T("fitL")[fit] }) : null,
    contactsLabel(j),
    (() => {
      const ta = trackerAppFor(j);
      return ta
        ? h("button", {
            class: "lbl purple",
            style: "background:none;cursor:pointer",
            onclick: () => openApp(ta.key),
            text: `${T("inTracker")}: ${stLabel(ta.status)}`,
          })
        : null;
    })(),
    st && !(st === "new" && trackerAppFor(j))
      ? h("span", { class: "lbl " + ({ new: "blue", skipped: "red", applied: "purple" }[st] || ""), text: T("stJob")[st] })
      : !st && search
        ? h("span", { class: "lbl green", text: T("seenNo") })
        : null,
  );
  const when = j.date || j.posted_date,
    seen = j.first_seen;
  const pin =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m12.596 11.596-3.535 3.536a1.5 1.5 0 0 1-2.122 0l-3.535-3.536a6.5 6.5 0 1 1 9.192-9.193 6.5 6.5 0 0 1 0 9.193Zm-1.06-8.132v-.001a5 5 0 1 0-7.072 7.072L8 14.07l3.536-3.534a5 5 0 0 0 0-7.072ZM8 9a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 9Z"/></svg>';
  const locEl = h("div", { class: "jloc" + (j.location ? "" : " unknown") });
  locEl.innerHTML = pin;
  locEl.append(h("span", { text: j.location || T("locUnknown") }));
  if (j.workMode || j.work_mode) locEl.append(h("span", { class: "wm", text: "· " + (j.workMode || j.work_mode) }));
  const meta = h(
    "div",
    { class: "jmeta" },
    h("span", { text: j.company || "—" }),
    when ? h("span", { text: "· " + T("postedOn", fmtYmd(String(when).slice(0, 10), { day: "numeric", month: "short" })) }) : null,
    !search && seen ? h("span", { text: "· " + T("firstSeen", fmtYmd(seen, { day: "numeric", month: "short" })) }) : null,
    h("span", { text: "· " + (j.via ? (LANG === "es" ? "vía " : "via ") + j.via : String(j.portal || "").replace("-search", "")) }),
    Number(j.rank_score) > 0 ? h("span", { class: "score", title: T("score"), text: j.rank_score + "/100" }) : null,
  );
  const acts = h(
    "div",
    { class: "jacts" },
    h("button", { class: "btn ai", onclick: () => evaluateJob(j) }, T("evaluate")),
    search && !j.seenStatus
      ? h(
          "button",
          {
            class: "btn",
            onclick: async () => {
              await ensureSaved(j);
              toast(T("saved"));
              renderJobs();
            },
          },
          T("saveJob"),
        )
      : null,
    st && st !== "applied"
      ? h(
          "button",
          {
            class: "btn",
            title: fit === "high" ? T("unstar") : T("star"),
            "aria-label": fit === "high" ? T("unstar") : T("star"),
            onclick: async () => {
              await jobUpdate({ key, fit: fit === "high" ? "medium" : "high", status: "new" });
              if (search) {
                j.seenFit = fit === "high" ? "medium" : "high";
                j.seenStatus = "new";
              }
              renderJobs();
            },
          },
          fit === "high" ? "★" : "☆",
        )
      : null,
    st === "new" || st === "ranked"
      ? h(
          "button",
          {
            class: "btn",
            onclick: async () => {
              await jobUpdate({ key, status: "skipped" });
              if (search) j.seenStatus = "skipped";
              renderJobs();
            },
          },
          T("skip"),
        )
      : null,
    st === "skipped"
      ? h(
          "button",
          {
            class: "btn",
            title:
              !search && j.human !== "dismissed"
                ? L2("Vuelve a tu lista, y Claude aprende de ello", "Back on your list, and Claude learns from it")
                : "",
            onclick: async () => {
              if (!search && j.human !== "dismissed") return rescueJob(j);
              await jobUpdate({ key, status: "new" });
              if (search) j.seenStatus = "new";
              renderJobs();
            },
          },
          !search && j.human !== "dismissed" ? L2("Rescatar", "Rescue") : T("restore"),
        )
      : null,
    ...prepActions(j),
    h("button", { class: "btn work-fill", onclick: () => fillFlow(j) }, T("pkFill")),
  );
  return h(
    "div",
    { class: "jrow" },
    h("span", { class: "jico f-" + (fit || "low") }),
    h(
      "div",
      { style: "min-width:0" },
      url
        ? h("a", { class: "jtitle", href: url, target: "_blank", rel: "noopener noreferrer", text: j.title })
        : h("span", { class: "jtitle", text: j.title }),
      labels,
      locEl,
      meta,
    ),
    acts,
  );
}
function renderJobs() {
  $("#jm-top").setAttribute("aria-pressed", String(state.jobsMode === "top"));
  $("#jm-search").setAttribute("aria-pressed", String(state.jobsMode === "search"));
  $("#jobs-top").hidden = state.jobsMode !== "top";
  $("#jobs-search").hidden = state.jobsMode !== "search";
  const info = state.jobsInfo;
  $("#jobs-sum").textContent = info ? T("jobsSum", rankedJobs("new").length, info.total) : "";
  if (state.jobsMode === "search") {
    renderHistoryControls();
    renderSearch();
    return;
  }
  const counts = { new: rankedJobs("new").length, star: rankedJobs("star").length, applied: rankedJobs("applied").length };
  renderScrapeCard();
  renderPicks();
  return;
  $("#jobs-chips").replaceChildren(
    ...["new", "star", "applied"].map(f =>
      h(
        "button",
        {
          class: "chipf",
          "aria-pressed": String(state.jobFilter === f),
          onclick: () => {
            state.jobFilter = f;
            renderJobs();
          },
        },
        `${T("jf_" + f)} · ${counts[f]}`,
      ),
    ),
  );
  let list = rankedJobs(state.jobFilter);
  const q = state.jq.trim().toLowerCase();
  if (q) list = list.filter(j => `${j.title} ${j.company} ${j.portal} ${j.location || ""}`.toLowerCase().includes(q));
  const js = $("#jsort");
  if (js.options.length !== 4 || js.dataset.lang !== LANG) {
    js.replaceChildren(
      ...[
        ["fit", "jsFit"],
        ["score", "jsScore"],
        ["date", "jsDate"],
        ["loc", "jsLoc"],
      ].map(([v, k]) => h("option", { value: v }, T(k))),
    );
    js.dataset.lang = LANG;
  }
  js.value = state.jobSort;
  $("#jobs-head").textContent = T("jHead", list.length);
  $("#jobs-head-sub").textContent =
    "· " + T({ fit: "jHeadSubFit", score: "jHeadSubScore", date: "jHeadSubDate", loc: "jHeadSubLoc" }[state.jobSort] || "jHeadSub");
  const box = $("#jobs-list");
  box.replaceChildren();
  if (!state.jobsLoaded || !list.length) {
    box.append(h("div", { class: "empty", style: "padding:16px", text: T("noJobs") }));
    return;
  }
  for (const j of list.slice(0, 150)) box.append(jobRow(j));
}
function renderSearch() {
  const st = $("#s-status"),
    out = $("#s-results");
  const sr = state.found;
  if (!sr) {
    st.textContent = "";
    out.replaceChildren();
  } else if (sr.busy) {
    st.textContent = T("searching", sr.portal);
  } else {
    st.textContent = sr.error ? `${T("sErr")}: ${sr.error}` : T("sFound", sr.results.length, sr.results.filter(r => !r.seenStatus).length);
    out.replaceChildren(
      ...[...sr.results]
        .sort(
          (a, b) =>
            !!a.seenStatus - !!b.seenStatus ||
            (FIT_RANK[b.seenFit] || 2) - (FIT_RANK[a.seenFit] || 2) ||
            jobScore({ ...b, fit: b.seenFit || "medium" }) - jobScore({ ...a, fit: a.seenFit || "medium" }),
        )
        .map(r => jobRow(r, { search: true })),
    );
  }
  const presets = (state.scrape?.config?.sources?.linkedin?.queries || []).slice(0, 8);
  $("#s-presets").replaceChildren(
    ...presets.map(q =>
      h(
        "button",
        {
          class: "chipf",
          onclick: () => {
            $("#s-q").value = q;
            runSearch();
          },
        },
        q,
      ),
    ),
  );
}
async function runSearch() {
  const body = {
    query: $("#s-q").value,
    location: $("#s-loc").value,
    portal: $("#s-portal").value,
    jobage: $("#s-age").value,
    remote: $("#s-remote").value || null,
    pages: $("#s-pages").value,
  };
  if (!body.query.trim()) return;
  state.found = { busy: true, portal: body.portal, results: [] };
  renderSearch();
  $("#s-go").disabled = true;
  try {
    const r = await api("/api/jobs/search", { method: "POST", body: JSON.stringify(body) });
    state.found = { busy: false, portal: body.portal, results: r.results, error: r.errors?.[0] || null };
  } catch (e) {
    state.found = { busy: false, portal: body.portal, results: [], error: e.message };
  } finally {
    $("#s-go").disabled = false;
    renderSearch();
  }
}
function renderTopJobs() {
  const el = $("#topjobs");
  if (!el) return;
  const list = rankedJobs("new").slice(0, 6);
  $("#topjobs-count").textContent = state.jobsLoaded ? String(rankedJobs("new").length) : "";
  el.replaceChildren(
    ...(list.length
      ? list.map(j =>
          h(
            "button",
            {
              onclick: () => {
                state.jobsMode = "top";
                state.jobFilter = "new";
                setView("jobs");
              },
            },
            h(
              "span",
              { style: "min-width:0" },
              h("div", { class: "t", text: j.title }),
              h("div", { class: "c", text: [j.company, j.location, T("fitL")[j.fit]].filter(Boolean).join(" · ") }),
            ),
            Number(j.rank_score) > 0 ? h("span", { class: "score", text: j.rank_score + "/100" }) : null,
          ),
        )
      : [h("div", { class: "empty", text: T("noJobs") })]),
  );
}

/* ---- one-click scrape ---- */
let scrapePoll = null;
async function loadScrape() {
  try {
    state.scrape = await api("/api/scrape");
    if (state.scrape?.triage?.running) {
      pollScrape();
    }
    const sum = state.scrape.config?.lastRun;
    if (sum?.freshKeys && !state.fresh.size && daysSince(String(sum.at).slice(0, 10)) <= 1) state.fresh = new Set(sum.freshKeys);
  } catch {
    state.scrape = null;
  }
  if (state.scrape?.status?.running) pollScrape();
}
function renderScrapeCard() {
  $("#sc-al").textContent = state.alerts?.on ? L2("Avisos activados", "Alerts on") : L2("Avisarme", "Alert me");
  const sc = state.scrape,
    btn = $("#sc-btn"),
    prog = $("#sc-prog");
  if (!btn) return;
  if (!sc) {
    $("#sc-sub").textContent = "";
    return;
  }
  const st = sc.status || {},
    cfg = sc.config || {};
  $("#sc-sub").textContent = cfg.lastRunAt ? T("scSub", relTime(new Date(cfg.lastRunAt)), sc.windowDays, sc.tasks) : T("scNever");
  btn.disabled = !!st.running;
  btn.textContent = st.running ? T("scRunning") : sc.tasks ? T("scGo") : L2("Decir qué trabajo busco", "Say what job I want");
  btn.onclick = sc.tasks || st.running ? startScrape : () => (state.feat.setup ? setView("profile") : openProfile());
  const tr = sc.triage || {};
  if (st.running && st.phase === "sites") {
    prog.hidden = false;
    $("#sc-bar").style.width = "3%";
    $("#sc-msg").textContent = L2(
      "Antes de buscar, Claude está mirando qué webs de empleo tienen más ofertas de este trabajo en tu zona…",
      "Before searching, Claude is finding out which job sites carry the most postings for this job where you live…",
    );
  } else if (st.running && st.phase === "titles") {
    prog.hidden = false;
    $("#sc-bar").style.width = "98%";
    $("#sc-msg").textContent = L2(
      "Mirando los títulos que el filtro de palabras dejó fuera, por si alguno sí te interesa…",
      "Looking at the titles the word filter left out, in case one does interest you…",
    );
  } else if (st.running) {
    prog.hidden = false;
    $("#sc-bar").style.width = (st.total ? (100 * st.done) / st.total : 0) + "%";
    $("#sc-msg").textContent = `${T("scProg", st.done, st.total, st.raw)} · ${st.current || ""}`;
  } else if (tr.running) {
    prog.hidden = false;
    btn.disabled = true;
    btn.textContent = T("scRunning");
    const tot = Math.max(1, tr.total);
    const frac = tr.phase === "reading" ? (0.5 * tr.read) / tot : 0.5 + (0.5 * tr.judged) / tot;
    $("#sc-bar").style.width = 100 * frac + "%";
    $("#sc-msg").textContent =
      tr.phase === "reading"
        ? T("trReading", tr.read, tr.total)
        : tr.phase === "first-look"
          ? L2(
              `Primer vistazo rápido a ${tr.total} ofertas: aparta solo lo que seguro no es para ti…`,
              `Quick first look at ${tr.total} postings: sets aside only what is surely not for you…`,
            )
          : T("trJudging", tr.judged, tr.total);
  } else if (tr.phase === "done" && tr.finishedAt && (!st.finishedAt || tr.finishedAt >= st.finishedAt)) {
    prog.hidden = false;
    $("#sc-bar").style.width = "100%";
    $("#sc-msg").textContent = T("trDone", tr.interesting || 0, tr.maybe || 0, tr.skipped || 0, tr.cost || 0).replace(
      state.feat?.ownProfile ? / · \$[\d.]+/ : /$^/,
      "",
    );
  } else if (st.failed) {
    prog.hidden = false;
    $("#sc-bar").style.width = "0";
    $("#sc-msg").textContent = say(st.failed);
  } else if (st.summary) {
    prog.hidden = false;
    $("#sc-bar").style.width = "100%";
    $("#sc-msg").textContent = st.summary.unique ? T("scDone", st.summary.fresh, st.summary.unique) : T("scNone");
  } else prog.hidden = true;
}
function pollScrape() {
  clearInterval(scrapePoll);
  scrapePoll = setInterval(async () => {
    try {
      state.scrape = await api("/api/scrape");
    } catch {
      return;
    }
    renderScrapeCard();
    if (!state.scrape.status.running && !state.scrape.triage?.running) {
      clearInterval(scrapePoll);
      scrapePoll = null;
      const sum = state.scrape.status.summary;
      if (sum) {
        state.fresh = new Set(sum.freshKeys || []);
        toast(sum.unique ? T("scDone", sum.fresh, sum.unique) : T("scNone"));
      } else if (state.scrape.status.failed) toast(say(state.scrape.status.failed));
      await loadJobs();
      state.jobFilter = "new";
      state.jobSort = state.jobSort || "fit";
      renderAll();
    }
  }, 1500);
}
async function startScrape(rejudge) {
  try {
    const st = await api("/api/scrape/run", { method: "POST", body: JSON.stringify({ rejudge: rejudge === true }) });
    state.scrape = { ...(state.scrape || {}), status: st };
    renderScrapeCard();
    renderPicks();
    pollScrape();
  } catch (e) {
    toast(e.message);
  }
}
function openScrapeCfg() {
  const c = state.scrape?.config || { sources: {} },
    S = c.sources || {};
  const q = h("textarea", { id: "cfg-q", rows: 10 });
  q.value = (S.linkedin?.queries || S.freehire?.queries || []).join("\n");
  const l = h("textarea", { id: "cfg-l", rows: 3 });
  l.value = (S.linkedin?.locations || []).join("\n");
  const games = /\bgam(e|es|ing)\b|videojuego|gameplay/i.test(q.value),
    portals = [
      "linkedin",
      "freehire",
      "company-boards",
      "workwithindies",
      "gamesjobsindex",
      "tecnoempleo",
      "eures",
      "remote-boards",
    ].filter(
      k => !["company-boards", "workwithindies", "gamesjobsindex"].includes(k) || games || S[k]?.runs || (S[k] && S[k].enabled !== false),
    );
  const boxes = portals.map(k => {
    const cb = h("input", { type: "checkbox", id: "cfg-" + k });
    cb.checked = S[k] ? S[k].enabled !== false : false;
    return [k, cb];
  });
  const inc = h("input", { type: "text", id: "cfg-inc", value: c.include || "", placeholder: "…" });
  const exc = h("input", { type: "text", id: "cfg-exc", value: c.exclude || "", placeholder: "senior, becario, …" });
  const save = async () => {
    if (
      await write(
        () =>
          api("/api/scrape/config", {
            method: "POST",
            body: JSON.stringify({
              queries: q.value,
              locations: l.value,
              enabled: Object.fromEntries(boxes.map(([k, cb]) => [k, cb.checked])),
              include: inc.value,
              exclude: exc.value,
            }),
          }),
        T("saved"),
      )
    ) {
      await loadScrape();
      closeLayer();
      renderJobs();
    }
  };
  drawer(
    T("cfgTitle"),
    T("tabJobs"),
    h("div", { class: "field" }, h("label", { class: "label", for: "cfg-q" }, T("cfgQueries")), q),
    h("div", { class: "field" }, h("label", { class: "label", for: "cfg-l" }, T("cfgLocs")), l),
    h(
      "div",
      { class: "field" },
      h("span", { class: "label" }, T("cfgPortals")),
      h(
        "div",
        { class: "row", style: "gap:14px" },
        ...boxes.map(([k, cb]) =>
          h("label", { style: "display:inline-flex;gap:6px;align-items:center;font-size:13px" }, cb, PORTAL_NAMES()[k]),
        ),
      ),
      h("div", {
        class: "muted",
        style: "font-size:12px;margin-top:6px",
        text:
          LANG === "es"
            ? "Radar lee las páginas públicas de empleo de cada web, sin tu cuenta y despacio, solo para ti. Las condiciones de LinkedIn no permiten herramientas automáticas y las de EURES limitan copiar sus ofertas: si prefieres no usarlas, desmárcalas."
            : "Radar reads each site's public job pages, without your account and slowly, only for you. LinkedIn's terms do not allow automated tools and EURES's limit copying its postings: if you would rather not use them, untick them.",
      }),
    ),
    portals.includes("gamesjobsindex")
      ? h(
          "div",
          { class: "muted", style: "font-size:12px;margin-top:-6px;margin-bottom:12px" },
          "Game studio listings from ",
          h("a", { href: "https://gamesjobsindex.com/", target: "_blank", rel: "noopener noreferrer" }, "Games Jobs Index"),
        )
      : null,
    companiesField(),
    h("div", { class: "field" }, h("label", { class: "label", for: "cfg-inc" }, T("cfgInclude")), inc),
    h("div", { class: "field" }, h("label", { class: "label", for: "cfg-exc" }, T("cfgExclude")), exc),
    h("div", { class: "ag-sub", text: T("cfgHint") }),
    state.scrape?.criteria?.length ? criteriaList() : null,
    chatRulesList(),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
      state.feat?.ownProfile
        ? h("button", { class: "btn", style: "margin-left:auto", onclick: openProfile }, LANG === "es" ? "Mi perfil" : "My profile")
        : null,
    ),
  );
}
const PORTAL_NAMES = () =>
  LANG === "es"
    ? {
        linkedin: "LinkedIn",
        freehire: "freehire (tecnología)",
        tecnoempleo: "tecnoempleo (informática)",
        "company-boards": "webs de estudios de videojuegos",
        workwithindies: "Work With Indies (videojuegos)",
        gamesjobsindex: "Games Jobs Index (videojuegos)",
        eures: "EURES (empleo público, todos los oficios)",
        "remote-boards": "webs de teletrabajo y empresas con contrato español en remoto",
      }
    : {
        linkedin: "LinkedIn",
        freehire: "freehire (tech)",
        tecnoempleo: "tecnoempleo (IT, Spain)",
        "company-boards": "game studio career pages",
        workwithindies: "Work With Indies (games)",
        gamesjobsindex: "Games Jobs Index (games)",
        eures: "EURES (public employment, every trade)",
        "remote-boards": "remote job boards and remote jobs on a Spanish contract",
      };
/* ---- Claude: each person signs in with their own account, on Anthropic's page ---- */
async function connectClaude(opts = {}) {
  try {
    await api("/api/claude/connect", { method: "POST", body: JSON.stringify(opts) });
    await load();
  } catch (e) {
    toast(e.message);
  }
}
function fillConnect(el) {
  const es = LANG === "es",
    c = state.feat?.connect || {},
    st = c.state,
    btn = (t, o, cls = "btn") => h("button", { type: "button", class: cls, onclick: () => connectClaude(o) }, t);
  el.className = "connect" + (st === "ready" ? " ok" : "");
  if (st === "ready" || st === "checking") {
    el.replaceChildren(
      h("span", {
        text: st === "ready" ? (es ? "Claude conectado" : "Claude connected") : es ? "Comprobando Claude…" : "Checking Claude…",
      }),
    );
    return;
  }
  if (st === "installing") {
    el.replaceChildren(
      h("b", { text: es ? "Instalando Claude…" : "Installing Claude…" }),
      h("span", {
        class: "muted",
        text: es
          ? "Tarda uno o dos minutos. Después se abrirá la página para iniciar sesión."
          : "This takes a minute or two. Then the sign-in page opens.",
      }),
    );
    return;
  }
  if (st === "login") {
    el.replaceChildren(
      h("b", { text: es ? "Inicia sesión en el navegador" : "Sign in in your browser" }),
      h("span", {
        class: "muted",
        text: es
          ? "Se ha abierto la página de Claude. Cuando termines, vuelve aquí."
          : "Claude's page has opened. Come back here when you are done.",
      }),
      h(
        "button",
        { type: "button", class: "lnk", onclick: () => connectClaude() },
        es ? "No se ha abierto: reintentar" : "It did not open: try again",
      ),
      h(
        "button",
        { type: "button", class: "lnk", onclick: () => connectClaude({ terminal: true }) },
        es ? "Sigue sin funcionar: hacerlo en una ventana de texto" : "Still not working: do it in a text window",
      ),
    );
    return;
  }
  el.replaceChildren(
    ...[
      h("b", { text: es ? "Inicia sesión con Claude" : "Sign in with Claude" }),
      h("span", {
        class: "muted",
        text: es
          ? "Lee las ofertas por ti, las ordena según lo que te gusta y cambia la búsqueda cuando se lo pides."
          : "It reads the postings for you, sorts them by what you like and changes the search when you ask.",
      }),
      c.error
        ? h("span", {
            style: "color:var(--bad);font-size:12px",
            text: (es ? "No se ha podido conectar: " : "Could not connect: ") + c.error,
          })
        : null,
      btn(es ? "Iniciar sesión" : "Sign in", {}, "btn primary"),
      h("span", {
        class: "muted",
        style: "font-size:12px",
        text: es
          ? "Hace falta un plan de pago de Claude (Pro o superior); la cuenta gratis no sirve. Radar no ve tu contraseña."
          : "Needs a paid Claude plan (Pro or higher); the free account does not work. Radar never sees your password.",
      }),
      h(
        "button",
        { type: "button", class: "lnk", onclick: () => connectClaude({ console: true }) },
        es ? "Prefiero pagar por uso (cuenta de Anthropic Console)" : "I prefer to pay per use (Anthropic Console account)",
      ),
    ].filter(Boolean),
  );
}
function connectCard() {
  const el = h("div", {});
  fillConnect(el);
  return el;
}

/* ---- my companies: careers pages the person adds ---- */
const ATS_NAMES = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  "lever-eu": "Lever",
  ashby: "Ashby",
  workable: "Workable",
  smartrecruiters: "SmartRecruiters",
  teamtailor: "Teamtailor",
  recruitee: "Recruitee",
  personio: "Personio",
  breezy: "Breezy",
  workday: "Workday",
};
function companiesField() {
  const box = h("div", { class: "field" }),
    url = h("input", { type: "text", id: "cfg-co", placeholder: L2("https://empresa.com/empleo", "https://company.com/careers") });
  const add = h("button", { class: "btn" }, L2("Añadir", "Add"));
  const paint = () =>
    box.replaceChildren(
      ...[
        h("label", { class: "label", for: "cfg-co" }, L2("Mis empresas", "My companies")),
        h("div", {
          class: "muted",
          style: "font-size:12px;margin-bottom:6px",
          text: L2(
            "Pega la página de empleo de una empresa que te interese: Radar mira sus ofertas en cada búsqueda.",
            "Paste the careers page of a company you like: Radar looks at its openings on every search.",
          ),
        }),
        state.myCompanies.length
          ? h(
              "div",
              { class: "pf-chips", style: "margin-bottom:8px" },
              ...state.myCompanies.map(c =>
                h(
                  "span",
                  { title: ATS_NAMES[c.ats] || c.ats },
                  c.name,
                  h(
                    "button",
                    {
                      class: "lnk",
                      "aria-label": L2("Quitar ", "Remove ") + c.name,
                      style: "margin-left:6px",
                      onclick: async () => {
                        await write(() => api("/api/companies/remove", posts(c)), T("deleted"));
                        paint();
                      },
                    },
                    "✕",
                  ),
                ),
              ),
            )
          : null,
        h("div", { class: "row", style: "gap:8px" }, url, add),
      ].filter(Boolean),
    );
  add.onclick = async () => {
    if (!url.value.trim()) return;
    add.disabled = true;
    add.textContent = L2("Comprobando…", "Checking…");
    try {
      const r = await api("/api/companies/add", posts({ url: url.value }));
      await load();
      toast(L2(`${r.company.name} añadida: ${r.open} ofertas abiertas ahora`, `${r.company.name} added: ${r.open} open roles now`));
      paint();
    } catch (e) {
      toast(e.message);
      add.disabled = false;
      add.textContent = L2("Añadir", "Add");
    }
  };
  url.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      add.click();
    }
  });
  paint();
  return box;
}
/* ---- people they know at a company (from LinkedIn's Connections.csv; stays on this computer) ---- */
function referralText(c, j) {
  const first = c.name.split(" ")[0],
    me = state.search?.name || "",
    link = safeUrl(j.url)
      ? ` (${String(j.url)
          .replace(/[?&]utm_[^&#]*/g, "")
          .replace(/[?&]$/, "")})`
      : "";
  return L2(
    `Hola ${first}, ¿qué tal? He visto que en ${j.company} buscan ${j.title}${link} y encaja mucho con lo que hago. ¿Conoces al equipo o te parecería bien recomendarme? Si te viene bien, te paso mi CV. ¡Gracias!${me ? "\n" + me : ""}`,
    `Hi ${first}, hope you're well. I saw ${j.company} is hiring a ${j.title}${link} and it fits what I do. Do you know the team, or would you be happy to refer me? I can send you my CV. Thanks!${me ? "\n" + me : ""}`,
  );
}
function openContacts(j) {
  drawer(
    L2(`Conoces a gente en ${j.company}`, `People you know at ${j.company}`),
    j.title,
    h("p", {
      class: "muted",
      text: L2(
        "Una recomendación de dentro multiplica las posibilidades. Copia el mensaje, cámbialo a tu manera y envíaselo tú por LinkedIn.",
        "A referral from inside multiplies your chances. Copy the message, make it yours and send it yourself on LinkedIn.",
      ),
    }),
    ...j.contacts.map(c => {
      const msg = h("textarea", { rows: 6, style: "width:100%" });
      msg.value = referralText(c, j);
      const u = safeUrl(c.url);
      return h(
        "section",
        { class: "pf-sec", style: "margin-top:12px" },
        h("div", { class: "pf-sh" }, h("h2", { text: c.name })),
        c.position ? h("div", { class: "muted", text: c.position }) : null,
        msg,
        h(
          "div",
          { class: "row", style: "margin-top:8px" },
          h("button", { class: "btn primary", onclick: e => copyText(msg.value, msg) }, L2("Copiar mensaje", "Copy message")),
          u
            ? h(
                "a",
                { class: "btn", href: u, target: "_blank", rel: "noopener noreferrer" },
                L2("Abrir su LinkedIn", "Open their LinkedIn"),
              )
            : null,
        ),
      );
    }),
  );
}
/** Radar's own lines in the notes, said in words: "status -> rejected (radar): email." is "Rechazada (por un correo)". */
function niceNote(t) {
  const why = r =>
    r === "email"
      ? L2(" (por un correo)", " (from an email)")
      : r === "undone"
        ? L2(" (deshecho)", " (undone)")
        : r === "radar" || !r
          ? ""
          : ` (${r})`;
  let m = /^status -> (\w+) \(radar\)(?:: (.+?))?\.?$/.exec(t);
  if (m) return stLabel(m[1]) + why(m[2]);
  m = /^applied \((\w+)\)\.?$/.exec(t);
  if (m) return L2("Marcada como enviada", "Marked as sent") + why(m[1]);
  m = /^Follow-up ~(\d{4}-\d\d-\d\d) \(radar\)\.?$/.exec(t);
  if (m) return L2("Seguimiento para el ", "Follow-up on ") + fmtYmd(m[1], { day: "numeric", month: "short" });
  if (/^Follow-up cleared \(radar\)\.?$/.test(t)) return L2("Seguimiento quitado", "Follow-up removed");
  return t;
}

/* ---- picks: only what Claude judged worth it ---- */
/* ---- prepare once: a posting whose application already has its PDFs shows them instead of preparing again ---- */
let appLinks = { of: null, by: new Map() };
function preparedApp(j) {
  if (appLinks.of !== state.apps) {
    appLinks = { of: state.apps, by: new Map() };
    for (const a of state.apps.values())
      if (a.source) {
        const k = canonLink(a.source);
        if (!appLinks.by.has(k)) appLinks.by.set(k, a);
      }
  }
  const u = safeUrl(j.url) ? canonLink(j.url) : "";
  return (u && appLinks.by.get(u)) || trackerAppFor(j);
}
function prepActions(j, cls = "btn") {
  const url = safeUrl(j.url),
    a = preparedApp(j),
    made = state.docs?.[docKeyOf(j)] || a?.cvPdf;
  const sent = async () => {
    if (a) return markApplied(a);
    if (
      await write(async () => {
        await api("/api/apps", {
          method: "POST",
          body: JSON.stringify({ company: j.company || "—", role: j.title, status: "applied", source: url || "" }),
        });
        await api("/api/jobs/update", { method: "POST", body: JSON.stringify({ key: j.seenKey || j.key, status: "applied" }) });
      }, T("saved"))
    )
      renderJobs();
  };
  return [
    h(
      "button",
      { class: cls + (made ? " made" : ""), onclick: () => openDocs(j, a) },
      ic("doc"),
      made ? L2("Ver CV y carta", "See CV and letter") : L2("CV y carta", "CV and letter"),
    ),
    payButton(j, cls),
    !a || ["new", "drafted"].includes(a.status) ? h("button", { class: cls, onclick: sent }, T("markApplied")) : null,
  ];
}
/* ---- fill a form: the user pastes the real form URL (the company page reached after "Apply"),
   Claude prepares the documents first if this exact posting has none, then fills; never submits ---- */
function fillFlow(j) {
  const posting = safeUrl(j.url);
  const inp = h("input", { type: "url", id: "ff-url", placeholder: "https://…", autocomplete: "off", spellcheck: "false" });
  const err = h("div", { class: "ag-sub", style: "color:#d1242f", hidden: true });
  const q = s =>
    String(s || "")
      .replace(/["\n\r]/g, "'")
      .trim();
  const go = () => {
    const form = safeUrl(inp.value.trim());
    if (!form) {
      err.textContent = T("ffBad");
      err.hidden = false;
      inp.focus();
      return;
    }
    closeLayer();
    const args = [form, posting && posting !== form ? `--posting ${posting}` : "", `--role "${q(j.title)}"`, `--company "${q(j.company)}"`]
      .filter(Boolean)
      .join(" ");
    workTask(`/fill-form ${args}`, `${T("pkFill")} · ${j.title} (${j.company})`);
  };
  inp.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      go();
    }
  });
  drawer(
    T("ffTitle"),
    [j.title, j.company].filter(Boolean).join(" · "),
    h(
      "ol",
      { class: "ag-sub", style: "margin:0 0 12px;padding-left:18px;line-height:1.6" },
      ...T("ffSteps").map(s => h("li", { text: s })),
    ),
    posting
      ? h(
          "div",
          { class: "row", style: "margin-bottom:12px" },
          h("a", { class: "btn", href: posting, target: "_blank", rel: "noopener noreferrer" }, T("openPosting")),
        )
      : null,
    h("div", { class: "field" }, h("label", { class: "label", for: "ff-url" }, T("ffFormLabel")), inp, err),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: go }, T("ffStart")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
    ),
  );
  setTimeout(() => inp.focus(), 60);
}
function pickActions(j) {
  const url = safeUrl(j.url);
  return h(
    "div",
    { class: "pacts" },
    url ? h("a", { class: "btn primary", href: url, target: "_blank", rel: "noopener noreferrer" }, T("openPosting")) : null,
    ...prepActions(j),
    h("button", { class: "btn work-fill", onclick: () => fillFlow(j) }, T("pkFill")),
    h(
      "button",
      {
        class: "btn ai",
        onclick: () => {
          askClaude(
            LANG === "es"
              ? `Háblame más de la oferta "${j.title}" en ${j.company} (${j.url}). Lee el texto si puedes y dime cómo enfocaría la candidatura.`
              : `Tell me more about "${j.title}" at ${j.company} (${j.url}) and how I should pitch my application.`,
          );
        },
      },
      T("pkAsk"),
    ),
    h("button", { class: "btn danger", onclick: () => dismiss(j) }, T("skip")),
  );
}
function contactsLabel(j) {
  const c = j.contacts;
  if (!c?.length) return null;
  return h("button", {
    class: "lbl green",
    style: "background:none;cursor:pointer",
    title: L2("Conoces a gente en esta empresa", "You know people at this company"),
    onclick: () => openContacts(j),
    text: L2(
      c.length === 1 ? `Conoces a ${c[0].name}` : `Conoces a ${c.length} personas`,
      c.length === 1 ? `You know ${c[0].name}` : `You know ${c.length} people`,
    ),
  });
}
function pickCard(j) {
  const sc = Number(j.rank_score) || 0,
    cls = sc >= 70 ? "" : sc >= 55 ? "mid" : "low",
    url = safeUrl(j.url);
  const pin =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m12.596 11.596-3.535 3.536a1.5 1.5 0 0 1-2.122 0l-3.535-3.536a6.5 6.5 0 1 1 9.192-9.193 6.5 6.5 0 0 1 0 9.193Zm-1.06-8.132v-.001a5 5 0 1 0-7.072 7.072L8 14.07l3.536-3.534a5 5 0 0 0 0-7.072ZM8 9a2 2 0 1 1-.001-3.999A2 2 0 0 1 8 9Z"/></svg>';
  const place = h("span", { class: "place" });
  place.innerHTML = pin;
  place.append(h("span", { text: j.location || T("locUnknown") }));
  const lvl = T("levelL")[j.radar_level] || "";
  return h(
    "div",
    { class: "pick" },
    h("div", { class: "pscore " + cls, title: T("score"), text: String(sc) }),
    h(
      "div",
      { style: "min-width:0" },
      url
        ? h("a", { class: "ptitle", href: url, target: "_blank", rel: "noopener noreferrer", text: j.title })
        : h("span", { class: "ptitle", text: j.title }),
      h(
        "div",
        { class: "pmeta" },
        h("b", { style: "color:var(--fg)", text: j.company || "" }),
        place,
        lvl ? h("span", { class: "lbl blue", text: lvl }) : null,
        state.fresh.has(j.key) ? h("span", { class: "lbl fresh", text: T("scFresh") }) : null,
        contactsLabel(j),
        j.posted_date ? h("span", { text: T("postedOn", fmtYmd(j.posted_date, { day: "numeric", month: "short" })) }) : null,
      ),
      j.radar_what ? h("div", { class: "pwhat" }, h("b", { text: T("pkWhat") + ": " }), j.radar_what) : null,
      j.radar_why ? h("div", { class: "pwhy", text: j.radar_why }) : null,
      j.strengths?.length || j.gaps?.length
        ? h(
            "div",
            { class: "pcols" },
            h(
              "div",
              { class: "ok" },
              h("div", { class: "label", text: T("pkStrengths") }),
              h("ul", {}, ...(j.strengths || []).map(x => h("li", { text: x }))),
            ),
            h(
              "div",
              { class: "ko" },
              h("div", { class: "label", text: T("pkGaps") }),
              h("ul", {}, ...(j.gaps || []).map(x => h("li", { text: x }))),
            ),
          )
        : null,
      pickActions(j),
    ),
  );
}
function maybeRow(j) {
  const sc = Number(j.rank_score) || 0,
    url = safeUrl(j.url);
  return h(
    "div",
    { class: "maybe-row" },
    h("div", { class: "pscore " + (sc >= 55 ? "mid" : "low"), text: String(sc) }),
    h(
      "div",
      { style: "min-width:0" },
      url
        ? h("a", { class: "jtitle", href: url, target: "_blank", rel: "noopener noreferrer", text: j.title })
        : h("span", { class: "jtitle", text: j.title }),
      h("div", { class: "jmeta" }, h("span", { text: [j.company, j.location].filter(Boolean).join(" · ") }), contactsLabel(j)),
      j.radar_why ? h("div", { class: "ag-sub", style: "margin-top:2px", text: j.radar_why }) : null,
    ),
    h(
      "div",
      { class: "jacts" },
      url && state.feat?.ownProfile
        ? h("a", { class: "btn primary", href: url, style: "text-decoration:none" }, L2("Ver oferta", "See posting"))
        : null,
      ...prepActions(j),
      h(
        "button",
        {
          class: "btn",
          onclick: async () => {
            await jobUpdate({ key: j.key, fit: "high", status: "new" });
          },
        },
        T("star"),
      ),
      h("button", { class: "btn", onclick: () => dismiss(j) }, T("skip")),
    ),
  );
}
const openJobs = () => state.jobs.filter(j => !j.repeated && !pastApp(j) && !["skipped", "applied", "expired"].includes(j.status));
/** Judged interesting by Claude, or shortlisted by the person, who has the last word. */
const isTop = j => j.fit === "high" && (!!j.rank_verdict || j.status !== "ranked");
function renderPicks() {
  const el = $("#picks");
  if (!el) return;
  el.replaceChildren();
  const open = openJobs();
  const inter = open.filter(isTop).sort((a, b) => (Number(b.rank_score) || 0) - (Number(a.rank_score) || 0));
  const maybe = open.filter(j => j.rank_verdict && !isTop(j)).sort((a, b) => (Number(b.rank_score) || 0) - (Number(a.rank_score) || 0));
  const info = state.jobsInfo;
  $("#jobs-sum").textContent =
    LANG === "es"
      ? `${inter.length} interesantes · ${maybe.length} para mirar con calma · ${info?.total ?? "?"} vistas en total`
      : `${inter.length} really worth it · ${maybe.length} to look at calmly · ${info?.total ?? "?"} seen in total`;
  if (!state.feat?.claude) {
    const list = rankedJobs("new");
    $("#jobs-sum").textContent = T("jobsSum", list.length, info?.total ?? 0);
    el.append(
      h(
        "div",
        { class: "box", style: "margin-top:16px" },
        ...(list.length
          ? list.slice(0, 150).map(x => jobRow(x))
          : [h("div", { class: "empty", style: "padding:16px", text: T("noJobs") })]),
      ),
    );
    return;
  }
  const ask = questionsCard();
  if (ask) el.append(ask);
  el.append(
    h(
      "div",
      { class: "sec-h" },
      h("span", { text: T("pkInteresting") }),
      h("span", { class: "Counter", text: String(inter.length) }),
      h("span", { class: "muted", text: "· " + T("pkInterestingSub") }),
    ),
  );
  if (inter.length) for (const j of inter) el.append(pickCard(j));
  else
    el.append(
      h("div", {
        class: "empty-picks",
        text:
          state.scrape?.status?.running || state.scrape?.triage?.running
            ? L2(
                "Buscando y leyendo ofertas para ti. Tarda unos minutos; puedes seguir hablando con Claude.",
                "Finding and reading postings for you. It takes a few minutes; you can keep talking to Claude.",
              )
            : T("pkNone"),
      }),
    );
  if (maybe.length) {
    el.append(h("div", { class: "sec-h" }, h("span", { text: T("pkMaybe") }), h("span", { class: "Counter", text: String(maybe.length) })));
    el.append(h("div", { class: "box" }, ...maybe.map(maybeRow)));
  }
  const pending = state.scrape?.pending || 0,
    tr = state.scrape?.triage || {};
  if (pending && !tr.running)
    el.append(
      h(
        "div",
        { class: "pending-bar" },
        h("span", { text: T("pkPending", pending) }),
        h(
          "button",
          {
            class: "btn",
            onclick: async () => {
              try {
                const t = await api("/api/triage", { method: "POST", body: JSON.stringify({ scope: "pending" }) });
                state.scrape = { ...(state.scrape || {}), triage: t };
                renderScrapeCard();
                pollScrape();
              } catch (e) {
                toast(e.message);
              }
            },
          },
          T("pkReview"),
        ),
      ),
    );
  if (tr.errors?.length)
    el.append(
      h("div", {
        class: "ins-note",
        style: "color:var(--bad)",
        text: (LANG === "es" ? "Claude no pudo revisar algunas: " : "Claude could not review some: ") + say(tr.errors[0]),
      }),
    );
  const raw = open.filter(j => j.status === "new" && !j.rank_verdict && j.fit !== "high");
  if (raw.length)
    el.append(
      h(
        "details",
        { class: "adv", style: "margin-top:12px" },
        h("summary", { text: LANG === "es" ? `Ver las ${raw.length} sin revisar` : `Show the ${raw.length} not reviewed` }),
        h(
          "div",
          { class: "box", style: "margin-top:12px" },
          ...sortJobs(raw, "fit")
            .slice(0, 100)
            .map(x => jobRow(x)),
        ),
      ),
    );
  const live = state.jobs.filter(j => ["new", "ranked"].includes(j.status)),
    twice = live.filter(j => j.repeated).length,
    mine = live.filter(j => !j.repeated && pastApp(j)).length;
  if (twice || mine)
    el.append(
      h("div", {
        class: "ins-note",
        text:
          L2("Ocultas: ", "Hidden: ") +
          [
            mine ? L2(`${mine} que ya ${mine > 1 ? "están" : "está"} en tus candidaturas`, `${mine} already in your applications`) : "",
            twice ? L2(`${twice} ${twice > 1 ? "repetidas" : "repetida"}`, `${twice} repeated`) : "",
          ]
            .filter(Boolean)
            .join(L2(" y ", " and ")) +
          ".",
      }),
    );
  const dropped = droppedSection();
  if (dropped) el.append(dropped);
}

/* ---- history search over every posting ever seen ---- */
let histTimer = null;
function renderHistoryControls() {
  $("#hq").placeholder = T("hPh");
  const sel = $("#hstatus");
  if (!sel.options.length || sel.dataset.lang !== LANG) {
    sel.replaceChildren(
      ...[
        ["all", T("hAll")],
        ["ranked", LANG === "es" ? "evaluada por Claude" : "judged by Claude"],
        ["new", T("stJob").new],
        ["skipped", T("stJob").skipped],
        ["applied", T("stJob").applied],
        ["expired", LANG === "es" ? "cerrada" : "closed"],
      ].map(([v, t]) => h("option", { value: v }, t)),
    );
    sel.dataset.lang = LANG;
  }
  sel.value = state.hstatus;
  if (!state.hist) runHistory();
  else drawHistory();
}
async function runHistory() {
  try {
    state.hist = await api(
      `/api/jobs/history?q=${encodeURIComponent(state.hq)}&status=${state.hstatus === "all" ? "" : state.hstatus}&limit=200`,
    );
  } catch (e) {
    state.hist = { total: 0, jobs: [], error: e.message };
  }
  drawHistory();
}
function drawHistory() {
  const hst = state.hist || { total: 0, jobs: [] };
  $("#h-head").textContent = T("hHead", hst.total, hst.jobs.length);
  $("#h-sub").textContent = "· " + T("hSub");
  const box = $("#h-list");
  box.replaceChildren(
    ...(hst.jobs.length ? hst.jobs.map(j => jobRow(j)) : [h("div", { class: "empty", style: "padding:16px", text: T("noJobs") })]),
  );
}
