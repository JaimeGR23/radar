/* ---------------- views ---------------- */
function setView(v) {
  state.view = v;
  lsSet("radar.view", v);
  try {
    history.replaceState(null, "", v === "overview" ? location.pathname : "#" + v);
  } catch {}
  $("#ml-q").placeholder = L2("Buscar empresa, persona o asunto…", "Search company, person or subject…");
  for (const t of document.querySelectorAll(".tab")) t.setAttribute("aria-selected", String(t.dataset.view === v));
  if (v !== "chat") state.lastMain = v;
  for (const id of ["overview", "calendar", "apps", "mail", "jobs", "prep", "notes", "insights", "profile"])
    $("#view-" + id).hidden = state.lastMain !== id;
  $("#shell").classList.toggle("chat-open", v === "chat");
  if (v === "chat") setTimeout(() => $("#ch-input").focus(), 50);
  renderAll();
}
function renderAll() {
  if (state.lastMain === "overview") renderOverview();
  if (state.lastMain === "calendar") renderCal();
  if (state.lastMain === "apps") renderBoard();
  if (state.lastMain === "insights") renderInsights();
  if (state.lastMain === "jobs") renderJobs();
  if (state.lastMain === "notes") renderNotes();
  if (state.lastMain === "mail") renderMail();
  const cm = $("#cnt-mail"),
    tm = topMail(),
    lw = chatsWaiting().length;
  if (cm) {
    cm.textContent = String(tm.length + lw || "");
    cm.classList.toggle("hot", !!lw || tm.some(g => g.wait));
  }
  if (state.lastMain === "prep") renderPrep();
  if (state.lastMain === "profile") renderProfile();
  const cp = $("#cnt-prep");
  if (cp) cp.textContent = state.loaded ? String(openTopics().length || "") : "";
  const cn = $("#cnt-notes");
  if (cn) cn.textContent = state.notes.length ? String(state.notes.length) : "";
  const cj = $("#cnt-jobs");
  if (cj) cj.textContent = state.jobsLoaded ? String(openJobs().filter(isTop).length || "") : "";
  const ca = $("#cnt-apps");
  if (ca) ca.textContent = state.loaded ? String([...state.apps.values()].filter(a => OPEN_ST.includes(a.status)).length) : "";
  const ce = $("#cnt-events");
  if (ce) ce.textContent = state.loaded ? String(upcoming().filter(e => !e.virtual && e.kind !== "followup").length || "") : "";
  const ow = $("#rh-owner");
  if (ow) {
    const n = (state.search?.name || state.profile?.name || "").split(" ")[0];
    ow.replaceChildren(h("i", { text: (n[0] || "?").toUpperCase() }), n || L2("Tu perfil", "Your profile"));
    ow.title = L2("Tu perfil", "Your profile");
  }
  const nb = $("#notify"),
    bell = !!(state.reminders?.on || state.alerts?.on);
  nb.setAttribute("aria-pressed", String(bell));
  nb.title = bell ? L2("Notificaciones: encendidas", "Notifications: on") : L2("Notificaciones: apagadas", "Notifications: off");
  nb.setAttribute("aria-label", nb.title);
  if (openDrawerApp) renderDrawer();
}

function renderOverview() {
  const apps = [...state.apps.values()],
    up = upcoming();
  const nextTimed = up.find(e => isTimed(e) && e.kind !== "followup" && e.kind !== "deadline");
  const nc = $("#next-card");
  nc.replaceChildren();
  nc.onclick = null;
  nc.style.cursor = "";
  if (!state.loaded) nc.append(h("div", { class: "label", text: T("loading") }), h("div", { class: "when", text: T("loadingApps") }));
  else if (state.feat.setup) {
    nc.append(
      h("div", { class: "label", text: L2("Empieza aquí", "Start here") }),
      h("div", { class: "when", text: L2("Dime qué trabajo buscas", "Say what job you want") }),
      h("div", {
        class: "muted",
        text: L2("Son unos minutos. Después las ofertas aparecen solas.", "It takes a few minutes. Then the postings come by themselves."),
      }),
    );
    nc.style.cursor = "pointer";
    nc.onclick = () => setView("profile");
  } else if (nextTimed) {
    const a = appOf(nextTimed),
      s = new Date(nextTimed.start),
      e = evEnd(nextTimed);
    nc.append(
      h("div", { class: "label", text: `${T("nextUp")} · ${T("k_" + nextTimed.kind)}` }),
      h("div", { class: "when", text: `${fmtDay(s, { month: "short" })}, ${hm(s)}–${hm(e)}` }),
      h("div", {
        class: "who",
        text:
          evLabel(nextTimed) + (a && !evLabel(nextTimed).toLowerCase().includes(String(a.company).toLowerCase()) ? ` · ${a.company}` : ""),
      }), // "OneArc · interview" already names onearc
      h(
        "div",
        { class: "meta" },
        h("span", { class: "countdown", text: relTime(s) }),
        nextTimed.with ? h("span", { text: nextTimed.with }) : null,
        nextTimed.where ? h("span", { text: nextTimed.where }) : null,
        a && MEET.includes(nextTimed.kind)
          ? h(
              "button",
              {
                class: "btn small primary",
                style: "margin-left:auto",
                onclick: ev => {
                  ev.stopPropagation();
                  openPrep(a.key);
                },
              },
              prepOf(a.key)?.sheet ? L2("Ver la preparación", "See the preparation") : L2("Preparar", "Prepare"),
            )
          : null,
      ),
    );
    nc.style.cursor = "pointer";
    nc.onclick = () => openEvent(nextTimed.id);
  } else
    nc.append(
      h("div", { class: "label", text: T("nextUp") }),
      h("div", { class: "when", text: T("nothingScheduled") }),
      h("div", { class: "muted", text: T("nothingScheduledSub") }),
    );

  const open = apps.filter(a => OPEN_ST.includes(a.status)),
    inter = apps.filter(a => a.status === "interview" || a.status === "offer");
  const last30 = apps.filter(a => a.status !== "drafted" && daysSince(a.date) != null && daysSince(a.date) <= 30);
  const sent = apps.filter(a => a.status !== "drafted" && /^\d{4}-\d{2}-\d{2}/.test(a.date || "")),
    answered = sent.filter(replied).length; // the same count as in Insights
  const go = f => () => {
    state.filter = f;
    setView("apps");
  };
  $("#tiles").replaceChildren(
    ...[
      [inter.length, "tInterview", go("interview")],
      [open.length, "tOpen", go("open")],
      [last30.length, "t30", go("all")],
      [sent.length ? Math.round((100 * answered) / sent.length) + "%" : "–", "tResp", go("all")],
    ].map(([n, k, fn]) =>
      h("button", { class: "tile", onclick: fn }, h("div", { class: "n mono", text: String(n) }), h("div", { class: "t", text: T(k) })),
    ),
  );
  renderWeekStrip();
  renderTopJobs();

  const lim = Date.now() + 14 * 86400000,
    ag = up.filter(e => evStart(e).getTime() <= lim);
  $("#ag-count").textContent = ag.length ? String(ag.length) : "";
  const agEl = $("#agenda");
  agEl.replaceChildren();
  if (!ag.length) agEl.append(h("div", { class: "empty", text: T("noEvents14") }));
  let last = "";
  for (const e of ag) {
    const s = evStart(e),
      k = e.date || ymd(s);
    if (k !== last) {
      agEl.append(
        h("div", { class: "ag-day", text: e.date ? fmtYmd(e.date, { weekday: "long", day: "numeric", month: "long" }) : fmtDay(s) }),
      );
      last = k;
    }
    agEl.append(
      h(
        "button",
        { class: "ag-item k-" + (e.kind || "other"), onclick: () => openEvent(e.id) },
        h("span", { class: "ag-time", text: isTimed(e) ? `${hm(s)}–${hm(evEnd(e))}` : T("allDay") }),
        h(
          "span",
          {},
          h("div", { class: "ag-title", text: evLabel(e) }),
          h("div", { class: "ag-sub", text: [T("k_" + e.kind), appOf(e)?.role].filter(Boolean).join(" · ") }),
        ),
      ),
    );
  }

  const todo = [],
    t = todayYmd();
  for (const e of eventsList())
    if (e.status === "pending")
      todo.push({
        ico: "?",
        cls: "st-interview",
        t: `${T("todoSchedule")}: ${evLabel(e)}`,
        s: e.notes || T("k_" + e.kind),
        go: () => openEvent(e.id),
        o: 0,
      });
  for (const e of toReview(7))
    todo.push({
      ico: "?",
      cls: "st-interview",
      t: L2("¿Qué tal fue? ", "How did it go? ") + evLabel(e),
      s: L2("Apunta lo que te preguntaron", "Write down what they asked"),
      go: () => openReview(e),
      o: 0,
    });
  {
    const n = followDueCount();
    if (n >= 2)
      todo.push({
        ico: "✉",
        cls: "st-drafted",
        t: L2(`${n} candidaturas sin noticias`, `${n} quiet applications`),
        s: L2("Escribir los seguimientos de una vez", "Write the follow-ups in one go"),
        go: openFollowUps,
        o: 1,
      });
  }
  for (const { key, ev } of interviewsToPrep())
    if (ev?.start && !prepOf(key)?.sheet && evStart(ev) - Date.now() < 7 * 864e5) {
      const a = state.apps.get(key);
      todo.push({
        ico: "★",
        cls: "st-interview",
        t: L2("Prepara tu entrevista: ", "Prepare your interview: ") + a.company,
        s: `${fmtShort(evStart(ev))} · ${relTime(evStart(ev))}`,
        go: () => openPrep(key),
        o: 0,
      });
    }
  for (const a of open) {
    const hasNext = up.some(e => e.appKey === a.key && !e.virtual);
    if (a.status !== "drafted" && !hasNext && a.followDue && a.followUp <= addDaysYmd(t, 3)) {
      const late = a.followUp < t;
      todo.push({
        ico: late ? "!" : "→",
        cls: late ? "st-rejected" : "st-drafted",
        t: `${T(late ? "todoLate" : "todoFollow")}: ${a.company}`,
        s: `${a.role} · ${fmtYmd(a.followUp)}`,
        go: () => openApp(a.key),
        o: late ? 1 : 2,
      });
    }
    if (a.status === "drafted")
      todo.push({ ico: "✎", cls: "st-drafted", t: `${T("todoDraft")}: ${a.company}`, s: a.role, go: () => openApp(a.key), o: 3 });
    if (a.deadline && a.deadline >= t && a.deadline <= addDaysYmd(t, 10))
      todo.push({
        ico: "⏳",
        cls: "st-rejected",
        t: `${T("todoDeadline")}: ${a.company}`,
        s: fmtYmd(a.deadline),
        go: () => openApp(a.key),
        o: 1,
      });
  }
  const staleN = apps.filter(isStale).length;
  if (staleN)
    todo.push({
      ico: "…",
      cls: "st-withdrawn",
      t: T("todoStale", staleN),
      s: T("todoStaleSub"),
      go: () => {
        state.filter = "stale";
        state.appsMode = "table";
        setView("apps");
      },
      o: 4,
    });
  for (const c of chatsWaiting())
    todo.push({
      ico: "in",
      cls: "st-drafted",
      t: L2(`Responder en LinkedIn a ${c.name}`, `Answer ${c.name} on LinkedIn`),
      s:
        c.say ||
        (chatState(c) === "new"
          ? L2("Mensaje nuevo: pega la conversación para verla aquí", "New message: paste the conversation to see it here")
          : ""),
      go: () => {
        setView("mail");
        setTimeout(() => $("#ml-li")?.scrollIntoView({ block: "start" }), 50);
      },
      o: -1,
    });
  for (const g of topMail().filter(g => g.wait))
    todo.push({
      ico: "@",
      cls: "st-drafted",
      t: L2(`Responder a ${g.name}`, `Answer ${g.name}`),
      s: g.say,
      go: () => openTalk(g.wait.id),
      o: -1,
    });
  todo.sort((x, y) => x.o - y.o);
  $("#todo-count").textContent = todo.length ? String(todo.length) : "";
  $("#todo").replaceChildren(
    ...(todo.length
      ? todo
          .slice(0, 14)
          .map(x =>
            h(
              "button",
              { class: "todo-item", onclick: x.go },
              h("span", { class: "todo-ico " + x.cls, text: x.ico }),
              h(
                "span",
                { style: "min-width:0" },
                h("div", { style: "font-weight:600", text: x.t }),
                h("div", { class: "ag-sub clamp2", text: x.s }),
              ),
            ),
          )
      : [h("div", { class: "empty", text: T("nothingTodo") })]),
  );

  const order = ["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "withdrawn"];
  const counts = Object.fromEntries(
    order.map(s => [s, apps.filter(a => a.status === s || (s === "no_response" && a.status === "offer_declined")).length]),
  );
  const max = Math.max(1, ...Object.values(counts));
  const col = {
    drafted: "var(--amber)",
    applied: "var(--slate)",
    interview: "var(--accent)",
    offer: "var(--good)",
    hired: "var(--good)",
    rejected: "var(--bad)",
    no_response: "var(--faint)",
    withdrawn: "var(--faint)",
  };
  $("#funnel").replaceChildren(
    ...order
      .filter(s => counts[s] || ["drafted", "applied", "interview", "offer", "rejected"].includes(s))
      .map(s =>
        h(
          "div",
          { class: "fn-row" },
          h("span", { text: stLabel(s) }),
          h("div", { class: "fn-bar" }, h("span", { style: `width:${((100 * counts[s]) / max).toFixed(1)}%;background:${col[s]}` })),
          h("span", { class: "mono", style: "text-align:right", text: String(counts[s]) }),
        ),
      ),
  );

  const acts = [];
  for (const a of apps) for (const n of datedNotes(a.notes).slice(-3)) acts.push({ ...n, text: niceNote(n.text), a });
  acts.sort((x, y) => y.date.localeCompare(x.date));
  $("#activity").replaceChildren(
    ...(acts.length
      ? acts
          .slice(0, 8)
          .map(x =>
            h(
              "button",
              { class: "act-item", style: "border:0;background:none;text-align:left;padding:0", onclick: () => openApp(x.a.key) },
              h("span", { class: "mono faint", style: "font-size:12px", text: fmtYmd(x.date, { day: "numeric", month: "short" }) }),
              h(
                "span",
                {},
                h("b", { text: x.a.company + " " }),
                h("span", { class: "muted", text: x.text.length > 150 ? x.text.slice(0, 150) + "…" : x.text }),
              ),
            ),
          )
      : [h("div", { class: "empty", text: T("noActivity") })]),
  );
}

/* calendar */
const H0 = 7,
  H1 = 23,
  PXH = 44;
function weekStartYmd(date) {
  const t = ymd(date);
  const wd = DAYS.indexOf(wdOfYmd(t));
  return addDaysYmd(t, -((wd + 6) % 7));
}
function renderCal() {
  $("#cal-mode-week").setAttribute("aria-pressed", String(state.cal.mode === "week"));
  $("#cal-mode-month").setAttribute("aria-pressed", String(state.cal.mode === "month"));
  const body = $("#cal-body");
  body.replaceChildren();
  state.cal.mode === "week" ? renderWeek(body) : renderMonth(body);
  if (!state.finder) initFinder();
}
function renderWeek(body) {
  const start = weekStartYmd(state.cal.anchor),
    days = [...Array(7)].map((_, i) => addDaysYmd(start, i)),
    today = todayYmd();
  $("#cal-title").textContent =
    `${fmtYmd(days[0], { day: "numeric", month: "short" })} – ${fmtYmd(days[6], { day: "numeric", month: "long", year: "numeric" })}`;
  const grid = h("div", { class: "week" });
  grid.append(h("div", { class: "wk-h" }));
  for (const d of days)
    grid.append(
      h(
        "div",
        { class: "wk-h" + (d === today ? " today" : "") },
        h("span", { class: "muted", text: fmtYmd(d, { weekday: "short" }) }),
        h("b", { text: String(parseYmd(d).d) }),
        (state.avail.daysOff || []).includes(d)
          ? h("span", { class: "wk-off", text: L2("día libre", "day off") })
          : hoursOf(d) !== wdOfYmd(d)
            ? h("span", {
                class: "wk-off",
                title: L2(
                  "Semana con un día libre: horario de un día normal de trabajo",
                  "A week with a day off: a normal workday's hours",
                ),
                text: L2("horario normal", "normal hours"),
              })
            : null,
      ),
    );
  const hours = h("div", { class: "wk-hours" });
  for (let x = H0; x < H1; x++) hours.append(h("div", { text: `${x}:00` }));
  grid.append(hours);
  const total = (H1 - H0) * 60,
    pos = m => ((m - H0 * 60) / total) * 100;
  for (const d of days) {
    const col = h("div", { class: "wk-col", style: `height:${(H1 - H0) * PXH}px`, title: T("clickToAdd") }),
      wd = hoursOf(d);
    const ghost = h("div", { class: "ghost" });
    col.append(ghost);
    const minAt = ev => {
      const r = col.getBoundingClientRect();
      return Math.max(H0 * 60, Math.min(H1 * 60 - 15, Math.round((((ev.clientY - r.top) / r.height) * total + H0 * 60) / 15) * 15));
    };
    col.addEventListener("mousemove", ev => {
      if (ev.target.closest(".ev")) {
        ghost.style.display = "none";
        return;
      }
      ghost.style.display = "";
      const m = minAt(ev);
      ghost.style.top = pos(m) + "%";
      ghost.textContent = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    });
    col.addEventListener("click", ev => {
      if (ev.target.closest(".ev")) return;
      const m = minAt(ev),
        { y, mo, dd } = { y: parseYmd(d).y, mo: parseYmd(d).m, dd: parseYmd(d).d };
      openEventForm({ start: zoned(y, mo, dd, Math.floor(m / 60), m % 60).toISOString(), durationMin: 60 });
    });
    for (const r of (state.avail.windows?.[wd] || []).map(parseRange).filter(Boolean)) {
      const a = Math.max(r.a, H0 * 60),
        b = Math.min(r.b, H1 * 60);
      if (b > a) col.append(h("div", { class: "avail", style: `top:${pos(a)}%;height:${((b - a) / total) * 100}%` }));
    }
    for (const r of (state.avail.fixed?.[fixedDay(d)] || []).map(parseRange).filter(Boolean)) {
      const a = Math.max(r.a, H0 * 60),
        b = Math.min(r.b, H1 * 60);
      if (b > a)
        col.append(
          h("div", { class: "fixed", style: `top:${pos(a)}%;height:${((b - a) / total) * 100}%`, title: r.label || T("lgFixed") }),
        );
    }
    for (const e of eventsList()) {
      if (e.status === "cancelled") continue;
      if (isTimed(e) && ymd(new Date(e.start)) === d) {
        const s = new Date(e.start),
          en = evEnd(e),
          ps = partsIn(s),
          pe = partsIn(en);
        const a = Math.max(ps.h * 60 + ps.mi, H0 * 60),
          b = Math.min(pe.h * 60 + pe.mi + (ymd(en) !== d ? 1440 : 0), H1 * 60);
        if (b > a)
          col.append(
            h(
              "button",
              {
                class: "ev k-" + (e.kind || "other"),
                style: `top:${pos(a)}%;height:max(22px,${((b - a) / total) * 100}%)` + (e.status === "done" ? ";opacity:.55" : ""),
                onclick: () => openEvent(e.id),
                title: `${hm(s)}–${hm(en)} ${evLabel(e)}`,
              },
              ...(b - a < 45
                ? [h("span", { class: "one", text: `${hm(s)} ${evLabel(e)}` })]
                : [h("span", { class: "one", text: evLabel(e) }), h("small", { text: `${hm(s)}–${hm(en)}` })]),
            ),
          );
      } else if (!isTimed(e) && e.date === d)
        col.append(
          h(
            "button",
            { class: "ev k-" + (e.kind || "other"), style: "top:0;height:22px", onclick: () => openEvent(e.id), title: evLabel(e) },
            h("span", { class: "one", text: evLabel(e) }),
          ),
        );
    }
    if (d === today) {
      const p = partsIn(new Date()),
        m = p.h * 60 + p.mi;
      if (m > H0 * 60 && m < H1 * 60) col.append(h("div", { class: "nowline", style: `top:${pos(m)}%` }));
    }
    grid.append(col);
  }
  body.append(h("div", { class: "week-scroll" }, grid));
}
function renderMonth(body) {
  const a = partsIn(state.cal.anchor),
    today = todayYmd();
  $("#cal-title").textContent = new Intl.DateTimeFormat(LOC(), { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(a.y, a.m - 1, 1)),
  );
  const start = weekStartYmd(zoned(a.y, a.m, 1, 12, 0)),
    grid = h("div", { class: "month" });
  for (let i = 1; i <= 7; i++) grid.append(h("div", { class: "mh", text: fmtYmd(addDaysYmd("2026-01-04", i), { weekday: "short" }) }));
  const byDay = new Map();
  for (const e of eventsList()) {
    if (e.status === "cancelled") continue;
    const k = e.date || (e.start ? ymd(new Date(e.start)) : null);
    if (!k) continue;
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(e);
  }
  for (let i = 0; i < 42; i++) {
    const d = addDaysYmd(start, i),
      p = parseYmd(d);
    if (i >= 35 && p.m !== a.m) break;
    const evs = (byDay.get(d) || []).sort((x, y) => evStart(x) - evStart(y));
    const freeMin = dayWindows(d).reduce((s, [x, y]) => s + (y - x) / 60000, 0);
    grid.append(
      h(
        "div",
        { class: "md" + (p.m !== a.m ? " out" : "") + (d === today ? " today" : "") },
        h(
          "div",
          { class: "dn" },
          h("b", { text: String(p.d) }),
          freeMin && d >= today ? h("span", { class: "free", title: T("freeHours"), text: `${Math.round(freeMin / 6) / 10}h` }) : null,
        ),
        ...evs.slice(0, 3).map(e =>
          h("button", {
            class: "chip k-" + (e.kind || "other"),
            onclick: () => openEvent(e.id),
            title: evLabel(e),
            text: (isTimed(e) ? hm(new Date(e.start)) + " " : "") + evLabel(e),
          }),
        ),
        evs.length > 3 ? h("span", { class: "faint", style: "font-size:11px", text: `+${evs.length - 3} ${T("more")}` }) : null,
      ),
    );
  }
  body.append(grid);
}
function initFinder() {
  const t = todayYmd();
  $("#f-from").value = addDaysYmd(t, 1);
  $("#f-to").value = addDaysYmd(t, 14);
  const tzs = [...new Set([TZ, ...TZ_CHOICES])];
  $("#f-tz").replaceChildren(
    ...tzs.map(z => h("option", { value: z, selected: z === TZ }, z === TZ ? `${tzCity(z)} (${T("spain")})` : tzCity(z))),
  );
  state.finder = { slots: [], text: "" };
}
function runFinder() {
  const dur = +$("#f-dur").value,
    tz = $("#f-tz").value,
    from = $("#f-from").value,
    to = $("#f-to").value;
  if (!from || !to || to < from) {
    toast(T("checkRange"));
    return;
  }
  const slots = findSlots({ durationMin: dur, from, to }),
    box = $("#f-slots");
  box.replaceChildren();
  if (!slots.length) {
    box.append(h("div", { class: "empty", text: T("noSlots") }));
    $("#f-copy").disabled = true;
    $("#f-text").hidden = true;
    return;
  }
  for (const s of slots) {
    const rng = z => {
      const a = hm(s.earliest, z),
        b = hm(s.latest, z);
      return a === b ? a : `${a}–${b}`;
    };
    box.append(
      h(
        "div",
        { class: "slot" },
        h(
          "div",
          {},
          h("b", { text: fmtShort(s.earliest) }),
          h("div", {
            class: "ag-sub",
            text: `${T("startAt")} ${rng(TZ)} (${T("spain")})${tz !== TZ ? ` · ${rng(tz)} ${T("there")}` : ""}`,
          }),
        ),
        h(
          "button",
          {
            class: "btn small",
            onclick: () => openEventForm({ start: s.earliest.toISOString(), durationMin: dur, tzOther: tz !== TZ ? tz : null }),
          },
          T("book"),
        ),
      ),
    );
  }
  const txt = slotsText(slots, tz, dur);
  state.finder = { slots, text: txt };
  const pre = $("#f-text");
  pre.textContent = txt;
  pre.hidden = false;
  $("#f-copy").disabled = false;
}
async function copyText(txt, el) {
  try {
    await navigator.clipboard.writeText(txt);
    toast(T("copied"));
  } catch {
    if (el) {
      const r = document.createRange();
      r.selectNodeContents(el);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
    toast(T("selectCopy"));
  }
}

/* applications board */
const nextEventFor = key => upcoming().find(e => e.appKey === key) || eventsList().find(e => e.appKey === key && e.status === "pending");
function appCard(a) {
  const ne = nextEventFor(a.key),
    ds = daysSince(a.date);
  return h(
    "button",
    { class: "acard", onclick: () => openApp(a.key) },
    h("div", { class: "co", text: a.company }),
    h("div", { class: "ro", text: a.role }),
    ne
      ? h("div", {
          class: "nextev",
          text: `${T("k_" + ne.kind)} · ${isTimed(ne) ? fmtShort(new Date(ne.start)) + " " + hm(new Date(ne.start)) : ne.date ? fmtYmd(ne.date) : T("tbd")}`,
        })
      : null,
    h(
      "div",
      { class: "ft" },
      a.fit != null ? h("span", { class: "fit", text: `${T("fit")} ${a.fit}` }) : null,
      ds != null ? h("span", { text: T("daysAgo", ds) }) : null,
      isStale(a) ? h("span", { class: "stale", text: T("quietDays", daysQuiet(a)) }) : null,
      !["applied", "interview", "drafted"].includes(a.status) ? statusPill(a.status) : null,
    ),
  );
}
/** An empty screen that says what it is for and what to do first. */
function firstSteps(title, text, acts) {
  return h(
    "div",
    { class: "card first-steps" },
    h("h3", { text: title }),
    h("p", { class: "muted", text }),
    h("div", { class: "row" }, ...acts.map(([t, go, main]) => h("button", { class: "btn" + (main ? " primary" : ""), onclick: go }, t))),
  );
}
function renderBoard() {
  renderFilters();
  const fuN = followDueCount(),
    fb = $("#fu-btn");
  fb.hidden = !fuN;
  fb.textContent = L2(`Seguimientos (${fuN})`, `Follow-ups (${fuN})`);
  fb.title = L2(
    "Candidaturas sin noticias: Claude escribe un correo para cada una",
    "Quiet applications: Claude writes an email for each one",
  );
  $("#mode-board").setAttribute("aria-pressed", String(state.appsMode === "board"));
  $("#mode-table").setAttribute("aria-pressed", String(state.appsMode === "table"));
  $("#board").hidden = state.appsMode !== "board";
  $("#tablewrap").hidden = state.appsMode !== "table";
  $("#sort").hidden = state.appsMode === "table";
  if (state.appsMode === "table") {
    renderTable();
    return;
  }
  const q = state.q.trim().toLowerCase();
  let list = filteredByChip([...state.apps.values()]);
  if (q) list = list.filter(a => [a.company, a.role, a.notes, a.sector, a.contact].join(" ").toLowerCase().includes(q));
  const s = state.sort;
  list.sort((x, y) =>
    s === "fit"
      ? (y.fit ?? -1) - (x.fit ?? -1)
      : s === "company"
        ? String(x.company).localeCompare(String(y.company))
        : String(y.date || "").localeCompare(String(x.date || "")),
  );
  const board = $("#board");
  board.replaceChildren();
  if (!state.loaded) {
    board.append(h("div", { class: "empty", text: T("loadingApps") }));
    return;
  }
  if (!state.apps.size) {
    board.append(
      firstSteps(
        L2("Todavía no hay candidaturas", "No applications yet"),
        L2(
          "Aquí verás cada empresa a la que te presentas y en qué punto está. Se llenan solas cuando preparas una oferta desde Ofertas, cuando Radar lee tu correo, o a mano.",
          "Here you see every company you apply to and where it stands. They fill in by themselves when you prepare a posting from Postings, when Radar reads your email, or by hand.",
        ),
        [
          [L2("Ver ofertas", "See postings"), () => setView("jobs"), true],
          [L2("Añadir una a mano", "Add one by hand"), openNewApp],
          [L2("Conectar el correo", "Connect email"), () => setView("mail")],
        ],
      ),
    );
    return;
  }
  for (const [name, sts] of [
    ["lane_active", ["interview", "offer", "hired"]],
    ["lane_applied", ["applied"]],
    ["lane_drafted", ["drafted"]],
    ["lane_closed", ["rejected", "no_response", "offer_declined", "withdrawn"]],
  ]) {
    const items = list.filter(a => sts.includes(a.status)),
      closed = name === "lane_closed",
      cap = closed && !state.showClosed && !q ? 6 : items.length;
    if (!items.length && state.filter !== "all") continue;
    const laneColor = {
      lane_active: "var(--accent)",
      lane_applied: "var(--good)",
      lane_drafted: "var(--faint)",
      lane_closed: "var(--bad)",
    }[name];
    const lane = h(
      "div",
      { class: "lane" },
      h(
        "div",
        { class: "lane-h" },
        h("span", { class: "lane-dot", style: `color:${laneColor}` }),
        h("h3", { text: T(name) }),
        h("span", { class: "mono", text: String(items.length) }),
      ),
    );
    for (const a of items.slice(0, cap)) lane.append(appCard(a));
    if (items.length > cap)
      lane.append(
        h(
          "button",
          {
            class: "more",
            onclick: () => {
              state.showClosed = true;
              renderBoard();
            },
          },
          T("showRest", items.length - cap),
        ),
      );
    if (!items.length) lane.append(h("div", { class: "empty", style: "padding:6px 4px", text: T("none") }));
    board.append(lane);
  }
}

/* ---- quiet / filters / table ---- */
function lastActivity(a) {
  let last = a.date ? a.date.slice(0, 10) : "";
  for (const n of datedNotes(a.notes)) if (n.date > last) last = n.date;
  return last;
}
function daysQuiet(a) {
  const l = lastActivity(a);
  return l ? daysSince(l) : null;
}
function isStale(a) {
  if (!["applied", "interview"].includes(a.status)) return false;
  if (nextEventFor(a.key)) return false;
  const q = daysQuiet(a);
  return q != null && q >= (a.status === "interview" ? 21 : 30);
}
function filteredByChip(list) {
  const f = state.filter;
  if (f === "open") return list.filter(a => OPEN_ST.includes(a.status));
  if (f === "interview") return list.filter(a => ["interview", "offer", "hired"].includes(a.status));
  if (f === "stale") return list.filter(isStale);
  return list;
}
function renderFilters() {
  const apps = [...state.apps.values()];
  const n = {
    open: apps.filter(a => OPEN_ST.includes(a.status)).length,
    interview: apps.filter(a => ["interview", "offer", "hired"].includes(a.status)).length,
    stale: apps.filter(isStale).length,
    all: apps.length,
  };
  const chips = ["open", "interview", "stale", "all"].map(f =>
    h(
      "button",
      {
        class: "chipf",
        "aria-pressed": String(state.filter === f),
        onclick: () => {
          state.filter = f;
          lsSet("radar.filter", f);
          renderBoard();
        },
      },
      `${T("f_" + f)} · ${n[f]}`,
    ),
  );
  if (state.filter === "stale" && n.stale) {
    const keys = apps.filter(isStale).map(a => a.key),
      w = h("span", { class: "inline-confirm", style: "margin-left:auto" });
    const reset = () => w.replaceChildren(h("button", { class: "btn small", onclick: ask }, T("bulkNoResp", keys.length)));
    const ask = () =>
      w.replaceChildren(
        h("span", { text: T("sure") }),
        h(
          "button",
          {
            class: "btn small danger",
            onclick: () =>
              write(
                () =>
                  api("/api/apps/bulk", {
                    method: "POST",
                    body: JSON.stringify({ keys, patch: { status: "no_response", reason: "30+ days quiet" } }),
                  }),
                T("saved"),
              ),
          },
          T("bulkYes"),
        ),
        h("button", { class: "btn small", onclick: reset }, T("cancel")),
      );
    reset();
    chips.push(w);
  }
  $("#filters").replaceChildren(...chips);
}
function renderTable() {
  const q = state.q.trim().toLowerCase();
  let list = filteredByChip([...state.apps.values()]);
  if (q) list = list.filter(a => [a.company, a.role, a.notes, a.sector, a.contact].join(" ").toLowerCase().includes(q));
  const { k, d } = state.tsort;
  const val = a =>
    k === "company"
      ? String(a.company).toLowerCase()
      : k === "role"
        ? String(a.role).toLowerCase()
        : k === "status"
          ? STATUSES.indexOf(a.status)
          : k === "fit"
            ? (a.fit ?? -1)
            : k === "quiet"
              ? (daysQuiet(a) ?? -1)
              : k === "next"
                ? nextEventFor(a.key)
                  ? (evStart(nextEventFor(a.key))?.getTime() ?? 9e15)
                  : 9e15
                : String(a.date || "");
  list.sort((x, y) => {
    const A = val(x),
      B = val(y);
    return (A < B ? -1 : A > B ? 1 : 0) * d;
  });
  const cols = [
    ["company", "company"],
    ["role", "role"],
    ["status", "status"],
    ["date", "applied"],
    ["fit", "fitLabel"],
    ["quiet", "quiet"],
    ["next", "nextCol"],
  ];
  const th = cols.map(([key, lab]) =>
    h(
      "th",
      {},
      h(
        "button",
        {
          onclick: () => {
            state.tsort = {
              k: key,
              d: state.tsort.k === key ? -state.tsort.d : key === "date" || key === "fit" || key === "quiet" ? -1 : 1,
            };
            renderTable();
          },
        },
        T(lab).replace(/ \(0-100\)/, "") + (k === key ? (d > 0 ? " ↑" : " ↓") : ""),
      ),
    ),
  );
  const rows = list.map(a => {
    const sel = h(
      "select",
      { "aria-label": T("status"), onclick: ev => ev.stopPropagation() },
      ...STATUSES.map(s => h("option", { value: s, selected: s === a.status }, stLabel(s))),
    );
    sel.onchange = () => updateApp(a.key, { status: sel.value });
    const ne = nextEventFor(a.key),
      dq = daysQuiet(a);
    return h(
      "tr",
      { onclick: () => openApp(a.key) },
      h("td", {}, h("b", { text: a.company })),
      h("td", { class: "muted", text: a.role }),
      h("td", {}, sel),
      h("td", { class: "num", text: a.date ? fmtYmd(a.date.slice(0, 10), { day: "numeric", month: "short" }) : "—" }),
      h("td", { class: "num", text: a.fit ?? "—" }),
      h(
        "td",
        { class: "num" },
        isStale(a)
          ? h("span", { class: "stale", text: `${dq} d` })
          : h("span", { class: "faint", text: dq != null && OPEN_ST.includes(a.status) ? `${dq} d` : "—" }),
      ),
      h(
        "td",
        {},
        ne
          ? h("span", {
              class: "nextev",
              text: `${T("k_" + ne.kind)} · ${isTimed(ne) ? fmtShort(new Date(ne.start)) : ne.date ? fmtYmd(ne.date) : T("tbd")}`,
            })
          : h("span", { class: "faint", text: "—" }),
      ),
    );
  });
  $("#tablewrap").replaceChildren(
    h(
      "table",
      { class: "tbl" },
      h("thead", {}, h("tr", {}, ...th)),
      h("tbody", {}, ...(rows.length ? rows : [h("tr", {}, h("td", { colspan: "7", class: "empty", text: T("none") }))])),
    ),
  );
}

/* ---- overview: week strip + per-week chart ---- */
function renderWeekStrip() {
  const el = $("#weekstrip");
  if (!el) return;
  el.replaceChildren();
  const A = 7 * 60,
    B = 23 * 60,
    span = B - A,
    pc = m => ((Math.max(A, Math.min(B, m)) - A) / span) * 100;
  const scale = h("div", { class: "ws-scale" });
  for (const hh of [8, 10, 12, 14, 16, 18, 20, 22]) scale.append(h("span", { style: `left:${pc(hh * 60)}%`, text: String(hh) }));
  el.append(h("span"), scale, h("span"));
  const t = todayYmd(),
    now = Date.now();
  for (let i = 0; i < 7; i++) {
    const d = addDaysYmd(t, i),
      { y, m, d: dd } = parseYmd(d),
      dayStart = zoned(y, m, dd, 0, 0).getTime();
    const minOf = ms => Math.round((ms - dayStart) / 60000);
    const bar = h("div", {
      class: "ws-bar",
      role: "button",
      tabindex: "0",
      onclick: () => {
        state.cal.mode = "week";
        state.cal.anchor = zoned(y, m, dd, 12, 0);
        setView("calendar");
      },
    });
    const free = freeIntervals(d, { notice: now });
    for (const [a, b] of free) bar.append(h("div", { class: "f", style: `left:${pc(minOf(a))}%;width:${pc(minOf(b)) - pc(minOf(a))}%` }));
    for (const [a, b] of fixedBlocks(d))
      bar.append(h("div", { class: "x", style: `left:${pc(minOf(a))}%;width:${pc(minOf(b)) - pc(minOf(a))}%` }));
    for (const e of eventsList())
      if (isTimed(e) && e.status !== "cancelled" && ymd(new Date(e.start)) === d) {
        const a = minOf(new Date(e.start).getTime()),
          b = minOf(evEnd(e).getTime());
        bar.append(
          h("div", {
            class: "e k-" + e.kind,
            style: `left:${pc(a)}%;width:max(4px,${pc(b) - pc(a)}%)`,
            title: `${hm(new Date(e.start))} ${evLabel(e)}`,
          }),
        );
      }
    if (i === 0) {
      const nm = minOf(now);
      if (nm > A && nm < B) bar.append(h("div", { class: "now", style: `left:${pc(nm)}%` }));
    }
    const freeMin = Math.round(free.reduce((s, [a, b]) => s + (b - a), 0) / 60000);
    el.append(
      h(
        "div",
        { class: "ws-day" },
        h("b", { text: fmtYmd(d, { weekday: "short" }) }),
        " ",
        h("span", { class: "muted", text: fmtYmd(d, { day: "numeric", month: "short" }) }),
      ),
      bar,
      h("div", { class: "ws-free" + (freeMin ? "" : " zero"), text: T("freeLeft", freeMin) }),
    );
  }
}
/** The same three colours in every chart: what came of each application. */
const OUT = () => [
  [
    "interview",
    "--s-interview",
    L2("Entrevista", "Interview"),
    n => L2(n === 1 ? "1 entrevista" : `${n} entrevistas`, n === 1 ? "1 interview" : `${n} interviews`),
  ],
  [
    "rejected",
    "--s-rejected",
    L2("Rechazo", "Rejection"),
    n => L2(n === 1 ? "1 rechazo" : `${n} rechazos`, n === 1 ? "1 rejection" : `${n} rejections`),
  ],
  ["waiting", "--s-applied", L2("Sin respuesta", "No answer"), n => L2(`${n} sin respuesta`, `${n} with no answer`)],
];
const outcome = a => (reachedInterview(a) ? "interview" : a.status === "rejected" ? "rejected" : "waiting");
const split = list => OUT().map(([k, c, , say]) => ({ n: list.filter(a => outcome(a) === k).length, c, say }));
const legendRow = () => h("div", { class: "lg" }, ...OUT().map(([, c, t]) => h("span", {}, h("i", { style: `background:var(${c})` }), t)));
const sentNo = n => L2(n === 1 ? "1 enviada" : `${n} enviadas`, `${n} sent`);
const hover = (el, tip, host, text) => {
  for (const e of ["mouseenter", "focus"]) el.addEventListener(e, () => tipAt(tip, host, el, text));
  for (const e of ["mouseleave", "blur"])
    el.addEventListener(e, () => {
      tip.hidden = true;
    });
};
/** From the first application on: between 8 and 20 weeks. */
function weekCounts(sent) {
  const first = sent.map(a => a.date.slice(0, 10)).sort()[0],
    N = Math.min(20, Math.max(8, first ? Math.ceil((daysSince(first) + 1) / 7) + 1 : 8)),
    cur = weekStartYmd(new Date()),
    weeks = [...Array(N)].map((_, i) => addDaysYmd(cur, -7 * (N - 1 - i))),
    lists = weeks.map(() => []);
  for (const a of sent) {
    const i = weeks.indexOf(weekStartYmd(zoned(...Object.values(parseYmd(a.date.slice(0, 10))), 12, 0)));
    if (i >= 0) lists[i].push(a);
  }
  return { weeks, lists };
}
function renderPerWeek(sent, el) {
  const { weeks, lists } = weekCounts(sent),
    top = Math.max(...lists.map(l => l.length)),
    step = [1, 2, 5, 10, 20, 50, 100].find(x => x * 4 >= top) || 200,
    max = Math.max(1, Math.ceil(top / step)) * step,
    last = weeks.length - 1,
    best = lists.findIndex(l => l.length === top);
  const tip = h("div", { class: "tip", hidden: true }),
    host = h("div", { class: "chart" }),
    plot = h("div", { class: "plot" }),
    inner = h("div", { class: "in" });
  for (let v = step; v <= max; v += step)
    plot.append(h("div", { class: "gl", style: `bottom:${(v / max) * 100}%` }, h("span", { text: String(v) })));
  weeks.forEach((w, i) => {
    const l = lists[i],
      parts = split(l).filter(x => x.n),
      text = `${L2("Semana del", "Week of")} ${fmtYmd(w, { day: "numeric", month: "short" })}: ${[sentNo(l.length), ...parts.map(x => x.say(x.n))].join(" · ")}`;
    const slot = h(
      "div",
      { class: "colslot", tabindex: "0", role: "img", "aria-label": text },
      l.length && (i === best || i === last) ? h("b", { text: String(l.length) }) : null,
      ...parts.map(x => h("i", { style: `height:calc(${(x.n / max) * 100}% - 2px);background:var(${x.c})` })),
    );
    for (const e of ["mouseenter", "focus"])
      slot.addEventListener(e, () => {
        tipAt(tip, host, slot, text);
        const half = tip.offsetWidth / 2;
        tip.style.left = Math.min(host.offsetWidth - half, Math.max(half, parseFloat(tip.style.left))) + "px";
        tip.style.top = "2px";
      });
    for (const e of ["mouseleave", "blur"])
      slot.addEventListener(e, () => {
        tip.hidden = true;
      });
    inner.append(slot);
  });
  plot.append(inner);
  host.append(
    plot,
    h(
      "div",
      { class: "xlabels" },
      ...weeks.map((w, i) => h("span", { text: (last - i) % 2 === 0 ? fmtYmd(w, { day: "numeric", month: "short" }) : "" })),
    ),
    tip,
  );
  el.replaceChildren(legendRow(), host);
}
/** One row per group: how many were sent and what came of them. */
function outcomeRows(el, groups) {
  const max = Math.max(1, ...groups.map(g => g.list.length)),
    tip = h("div", { class: "tip", hidden: true }),
    host = h("div", { class: "chart" });
  for (const g of groups) {
    const n = g.list.length,
      parts = split(g.list).filter(x => x.n),
      int = g.list.filter(a => outcome(a) === "interview").length,
      track = h("div", { class: "hb-track" });
    for (const x of parts) {
      const i = h("i", { style: `width:${(x.n / max) * 100}%;background:var(${x.c})`, role: "img", "aria-label": x.say(x.n) });
      hover(i, tip, host, `${x.say(x.n)} (${Math.round((100 * x.n) / n)}%)`);
      track.append(i);
    }
    host.append(
      h(
        "div",
        { class: "hb" },
        h(
          "div",
          { style: "min-width:0" },
          h("div", { class: "hb-name", text: g.name, title: g.name }),
          h("div", {
            class: "hb-sub",
            text: int
              ? L2(`${Math.round((100 * int) / n)}% llegó a entrevista`, `${Math.round((100 * int) / n)}% reached an interview`)
              : L2("Ninguna entrevista", "No interviews"),
          }),
        ),
        track,
        h("div", { class: "hb-val", text: String(n) }),
      ),
    );
  }
  host.append(tip);
  el.replaceChildren(legendRow(), host);
}

/* ---- insights ---- */
const SGROUPS = [
  ["interview", ["interview"], "--s-interview"],
  ["rejected", ["rejected"], "--s-rejected"],
  ["applied", ["applied"], "--s-applied"],
  ["drafted", ["drafted"], "--s-drafted"],
  ["other", ["no_response", "withdrawn", "offer_declined"], "--s-other"],
  ["offer", ["offer", "hired"], "--s-offer"],
];
const reachedInterview = a =>
  ["interview", "offer", "hired", "offer_declined"].includes(a.status) ||
  eventsList().some(e => !e.virtual && e.appKey === a.key && ["interview", "call", "test"].includes(e.kind)) ||
  /(screening|interview)\s+(call|with|on|invite|booked)|after (the )?(technical |first |second |final )?(screening|interview)|invited to (a )?(technical )?interview/i.test(
    a.notes || "",
  );
const replied = a => reachedInterview(a) || ["rejected", "offer", "hired", "offer_declined"].includes(a.status);
function roleGroup(a) {
  const t = `${a.role} ${a.roleType || ""}`.toLowerCase();
  for (const [name, re] of state.settings.roleGroups || [])
    try {
      if (new RegExp(re, "i").test(t)) return name;
    } catch {}
  return state.settings.roleGroups?.length ? T("k_other") : (a.roleType || a.role || "—").trim();
}
function tipAt(tip, host, el, text) {
  const r = el.getBoundingClientRect(),
    hr = host.getBoundingClientRect();
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = r.left - hr.left + r.width / 2 + "px";
  tip.style.top = r.top - hr.top + "px";
}
function renderInsights() {
  renderSearchInsights();
  renderLearnCard();
  const apps = [...state.apps.values()],
    sent = apps.filter(a => a.status !== "drafted" && /^\d{4}-\d{2}-\d{2}/.test(a.date || ""));
  const first = sent.map(a => a.date.slice(0, 10)).sort()[0];
  const none = !sent.length,
    view = $("#view-insights");
  view.classList.toggle("ins-empty", none);
  $("#ins-none")?.remove();
  if (none) {
    view.querySelector(".page-title").after(
      h(
        "div",
        { id: "ins-none" },
        firstSteps(
          L2("Las estadísticas llegan con tus candidaturas", "Insights come with your applications"),
          L2(
            "Cuando envíes candidaturas verás aquí cuántas te contestan, cuántas llegan a entrevista, qué tipo de puesto funciona mejor y cuánto tardan las empresas.",
            "Once you send applications you see here how many get a reply, how many reach an interview, which kind of role works best and how long companies take.",
          ),
          [
            [L2("Ver ofertas", "See postings"), () => setView("jobs"), true],
            [L2("Ir a Candidaturas", "Go to Applications"), () => setView("apps")],
          ],
        ),
      ),
    );
    $("#ins-range").textContent = "";
    return;
  }
  $("#ins-range").textContent = first
    ? `${fmtYmd(first, { day: "numeric", month: "short", year: "numeric" })} – ${fmtYmd(todayYmd(), { day: "numeric", month: "short", year: "numeric" })}`
    : "";
  // KPIs
  const nRep = sent.filter(replied).length,
    nInt = sent.filter(reachedInterview).length;
  const weeks = first ? Math.max(1, (daysSince(first) + 1) / 7) : 1;
  const openQ = apps
    .filter(a => ["applied", "interview"].includes(a.status))
    .map(daysQuiet)
    .filter(x => x != null)
    .sort((x, y) => x - y);
  const med = openQ.length ? openQ[Math.floor(openQ.length / 2)] : null;
  const pct = (n, d) => (d ? Math.round((100 * n) / d) + "%" : "–");
  const wk = weekCounts(sent).lists.map(l => l.length),
    top = Math.max(1, ...wk),
    pt = wk.map((n, i) => `${((i / (wk.length - 1)) * 100).toFixed(1)},${(26 - (n / top) * 24).toFixed(1)}`);
  const spark = () => {
    const d = h("div", { "aria-hidden": "true" });
    d.innerHTML = `<svg viewBox="0 0 100 28" preserveAspectRatio="none"><polygon points="0,28 ${pt.join(" ")} 100,28" fill="var(--s-interview)" opacity=".12"/><polyline points="${pt.join(" ")}" fill="none" stroke="var(--s-interview)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
    return d;
  };
  const meter = (n, c) =>
    h(
      "div",
      { class: "meter", style: `--c:var(${c})`, "aria-hidden": "true" },
      h("i", { style: `width:${sent.length ? (100 * n) / sent.length : 0}%` }),
    );
  $("#ins-kpis").replaceChildren(
    ...[
      [sent.length, "kSent", T("kSentSub", (sent.length / weeks).toLocaleString(LANG, { maximumFractionDigits: 1 })), spark()],
      [pct(nRep, sent.length), "kReply", T("kReplySub", nRep), meter(nRep, "--s-applied")],
      [pct(nInt, sent.length), "kInterview", T("kInterviewSub", nInt), meter(nInt, "--s-interview")],
      [med != null ? med + " d" : "–", "kQuiet", T("kQuietSub", openQ.length), null],
    ].map(([n, k, sub, g]) =>
      h(
        "div",
        { class: "kpi" },
        h("div", { class: "t", text: T(k) }),
        h("div", { class: "n", text: String(n) }),
        h("div", { class: "s", text: sub }),
        g,
      ),
    ),
  );
  // heatmap (contribution graph)
  const heat = $("#heat"),
    tip = $("#heat-tip"),
    host = tip.parentElement;
  heat.replaceChildren();
  const byDay = new Map();
  for (const a of sent) {
    const d = a.date.slice(0, 10);
    byDay.set(d, (byDay.get(d) || 0) + 1);
  }
  const today = todayYmd(),
    startWeek = weekStartYmd(zoned(...Object.values(parseYmd(addDaysYmd(today, -7 * 25))), 12, 0));
  const firstWeek = first && first < startWeek ? weekStartYmd(zoned(...Object.values(parseYmd(first)), 12, 0)) : startWeek;
  const nWeeks =
    Math.round(
      (Date.UTC(...Object.values(parseYmd(weekStartYmd(new Date()))).map((v, i) => (i === 1 ? v - 1 : v))) -
        Date.UTC(...Object.values(parseYmd(firstWeek)).map((v, i) => (i === 1 ? v - 1 : v)))) /
        (7 * 864e5),
    ) + 1;
  const level = n => (n <= 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 4 ? 3 : 4);
  heat.append(h("span"));
  const dl = ["mon", "", "wed", "", "fri", "", ""];
  for (let r = 0; r < 7; r++)
    heat.append(h("span", { class: "dl", text: dl[r] ? fmtYmd(addDaysYmd("2026-01-05", r), { weekday: "short" }) : "" }));
  let lastMonth = -1;
  for (let w = 0; w < nWeeks; w++) {
    const ws = addDaysYmd(firstWeek, 7 * w),
      mo = parseYmd(ws).m;
    heat.append(
      h("span", { class: "hd", text: (mo !== lastMonth && parseYmd(ws).d <= 7) || w === 0 ? fmtYmd(ws, { month: "short" }) : "" }),
    );
    if (parseYmd(ws).d <= 7 || w === 0) lastMonth = mo;
    for (let r = 0; r < 7; r++) {
      const d = addDaysYmd(ws, r),
        n = byDay.get(d) || 0,
        future = d > today;
      const c = h("span", {
        class: `c l${level(n)}${future ? " out" : ""}${d === today ? " today" : ""}`,
        role: "img",
        "aria-label": T("heatDay", n, fmtYmd(d, { day: "numeric", month: "short" })),
      });
      if (!future) {
        c.addEventListener("mouseenter", () =>
          tipAt(tip, host, c, T("heatDay", n, fmtYmd(d, { weekday: "short", day: "numeric", month: "short" }))),
        );
        c.addEventListener("mouseleave", () => (tip.hidden = true));
      }
      heat.append(c);
    }
  }
  let best = 0,
    cur = 0;
  for (let d = firstWeek; d <= today; d = addDaysYmd(d, 1)) {
    if (byDay.get(d)) {
      cur++;
      best = Math.max(best, cur);
    } else cur = 0;
  }
  $("#heat-sum").textContent = first
    ? `${T("heatSum", sent.length, fmtYmd(first, { day: "numeric", month: "long" }))} · ${T("streak", best)}`
    : "";
  // status bar (like a repo's language bar)
  const total = apps.length;
  $("#ins-total").textContent = String(total);
  const lb = $("#langbar"),
    lg = $("#langlegend"),
    ltip = $("#lang-tip"),
    lhost = ltip.parentElement;
  lb.replaceChildren();
  lg.replaceChildren();
  for (const [g, sts, tok] of SGROUPS) {
    const n = apps.filter(a => sts.includes(a.status)).length;
    if (!n) continue;
    const label = g === "other" ? T("grp_other") : g === "offer" ? `${stLabel("offer")} / ${stLabel("hired")}` : stLabel(g),
      pc = (100 * n) / total;
    const seg = h("span", { style: `width:${pc}%;background:var(${tok})`, role: "img", "aria-label": `${label}: ${n}` });
    seg.addEventListener("mouseenter", () => tipAt(ltip, lhost, seg, `${label}: ${n} (${Math.round(pc)}%)`));
    seg.addEventListener("mouseleave", () => (ltip.hidden = true));
    lb.append(seg);
    lg.append(
      h(
        "button",
        {
          onclick: () => {
            state.filter = g === "interview" ? "interview" : "all";
            state.q = "";
            state.appsMode = "table";
            state.tsort = { k: "status", d: 1 };
            setView("apps");
          },
        },
        h("i", { style: `background:var(${tok})` }),
        h("b", { text: label }),
        h("span", { class: "pc", text: `${n} · ${Math.round(pc)}%` }),
      ),
    );
  }
  // funnel
  const nOffer = sent.filter(a => ["offer", "hired", "offer_declined"].includes(a.status)).length;
  $("#ins-funnel").replaceChildren(
    ...[
      ["fSent", sent.length],
      ["fReplied", nRep],
      ["fInterview", nInt],
      ["fOffer", nOffer],
    ].map(([k, n], i) =>
      h(
        "div",
        { class: "hb" },
        h(
          "div",
          { style: "min-width:0" },
          h("div", { class: "hb-name", text: T(k) }),
          h("div", {
            class: "hb-sub",
            text: i ? L2(`${pct(n, sent.length)} de las enviadas`, `${pct(n, sent.length)} of those sent`) : L2("El total", "The total"),
          }),
        ),
        h("div", { class: "hb-track" }, n ? h("i", { style: `width:${(100 * n) / sent.length}%;background:var(--f${i + 1})` }) : null),
        h("div", { class: "hb-val", text: String(n) }),
      ),
    ),
  );
  renderPerWeek(sent, $("#ins-weekly"));
  const byRole = new Map();
  for (const a of sent) {
    const g = roleGroup(a);
    byRole.set(g, [...(byRole.get(g) || []), a]);
  }
  outcomeRows(
    $("#ins-role"),
    [...byRole]
      .map(([name, list]) => ({ name, list }))
      .sort((x, y) => y.list.length - x.list.length)
      .slice(0, 7),
  );
  const chan = a => (["online", "portal"].includes(a.channel) ? a.channel : "other");
  outcomeRows(
    $("#ins-channel"),
    ["online", "portal", "other"].map(c => ({ name: T("ch_" + c), list: sent.filter(a => chan(a) === c) })).filter(g => g.list.length),
  );
  const fit = sent.filter(a => a.fit != null),
    bands = [
      [80, 101, L2("80 o más", "80 or more")],
      [70, 80, "70 – 79"],
      [60, 70, "60 – 69"],
      [0, 60, L2("Menos de 60", "Under 60")],
    ]
      .map(([a, b, name]) => ({ name, list: fit.filter(x => x.fit >= a && x.fit < b) }))
      .filter(g => g.list.length);
  $("#ins-fit-card").hidden = !bands.length;
  outcomeRows($("#ins-fit"), bands);
}
