/* drawers */
let openDrawerApp = null;
function closeLayer() {
  $("#layer").replaceChildren();
  openDrawerApp = null;
}
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && $("#layer").children.length && !$("#layer dialog[open]")) closeLayer();
});
/** Escape or a click outside: if something was typed, ask first. */
function leave(d) {
  const typed = [...d.querySelectorAll("textarea,input[type=text],input[type=url],input[type=email]")].some(
    e => e.value !== (e.dataset.was ?? e.value),
  );
  if (!typed || confirm(L2("Has escrito algo sin guardar. ¿Cerrar igualmente?", "You typed something that is not saved. Close anyway?")))
    closeLayer();
}
/** A click that starts inside (selecting text) and ends outside is not a click outside. */
function outside(d, fn) {
  let down = null;
  d.addEventListener("pointerdown", e => {
    down = e.target;
  });
  d.addEventListener("click", e => {
    if (e.target === d && down === d) fn();
  });
}
function drawer(title, sub, ...content) {
  openDrawerApp = null;
  const layer = $("#layer");
  layer.replaceChildren();
  const d = h(
    "dialog",
    { class: "drawer", "aria-label": title },
    h(
      "div",
      { class: "dr-h" },
      h("div", { style: "min-width:0;flex:1" }, sub ? h("div", { class: "label", text: sub }) : null, h("h2", { text: title })),
      h("button", { class: "icon-btn", onclick: closeLayer, "aria-label": "Close" }, "✕"),
    ),
    h("div", { class: "dr-b", style: "width:min(560px,100vw)" }, ...content),
  );
  d.addEventListener("cancel", e => {
    e.preventDefault();
    leave(d);
  });
  outside(d, () => leave(d));
  layer.append(d);
  try {
    d.showModal();
  } catch {
    d.setAttribute("open", "");
  }
  for (const e of d.querySelectorAll("textarea,input")) e.dataset.was = e.value;
  liftToast();
}
function deleteControl(label, onConfirm) {
  const w = h("div", { class: "inline-confirm" });
  const reset = () => w.replaceChildren(h("button", { class: "btn small danger", onclick: ask }, label));
  const ask = () =>
    w.replaceChildren(
      h("span", { text: T("sure") }),
      h("button", { class: "btn small danger", onclick: onConfirm }, T("yesDelete")),
      h("button", { class: "btn small", onclick: reset }, T("cancel")),
    );
  reset();
  return w;
}
function openApp(key) {
  openDrawerApp = key;
  renderDrawer();
}
function renderDrawer() {
  const a = state.apps.get(openDrawerApp);
  if (!a) {
    closeLayer();
    return;
  }
  if (document.activeElement && $("#layer").contains(document.activeElement) && ["ap-notes"].includes(document.activeElement.id)) return; // don't clobber typing
  const evs = eventsList()
    .filter(e => e.appKey === a.key)
    .sort((x, y) => (evStart(x) || 0) - (evStart(y) || 0));
  const sel = h("select", { id: "ap-status" }, ...STATUSES.map(s => h("option", { value: s, selected: s === a.status }, stLabel(s))));
  sel.onchange = () => updateApp(a.key, { status: sel.value });
  const fit = h("input", { type: "number", id: "ap-fit", min: 0, max: 100, value: a.fit ?? "" });
  fit.onchange = () => updateApp(a.key, { fit: fit.value === "" ? null : Number(fit.value) });
  const fu = h("input", { type: "date", id: "ap-follow", value: a.followUp || "" });
  fu.onchange = () => updateApp(a.key, { followUp: fu.value || null });
  const notes = h("textarea", { id: "ap-notes", rows: 8 });
  notes.value = a.notes || "";
  const was = $("#ap-notes"),
    draft =
      was && was.dataset.app === a.key && was.value !== was.dataset.was
        ? was.value + ((a.notes || "").startsWith(was.dataset.was) ? (a.notes || "").slice(was.dataset.was.length) : "")
        : null,
    top = was?.dataset.app === a.key ? $("#layer .dr-b")?.scrollTop : 0;
  notes.dataset.app = a.key; // what they were writing stays
  const src = safeUrl(a.source);
  const kv = (k, v) => (v ? [h("dt", {}, T(k)), h("dd", { text: v })] : []);
  drawer(
    a.company,
    a.role,
    h(
      "div",
      { class: "row" },
      h("div", { class: "field" }, h("label", { class: "label", for: "ap-status" }, T("status")), sel),
      h("div", { class: "field" }, h("label", { class: "label", for: "ap-fit" }, T("fitLabel")), fit),
      h("div", { class: "field" }, h("label", { class: "label", for: "ap-follow" }, T("followUp")), fu),
    ),
    h(
      "dl",
      { class: "kv" },
      ...kv("applied", a.date ? fmtYmd(a.date.slice(0, 10), { day: "numeric", month: "long", year: "numeric" }) : ""),
      ...kv("sector", a.sector),
      ...kv("roleType", a.roleType),
      ...kv("channel", a.channel),
      ...kv("contact", a.contact),
      ...kv("deadline", a.deadline ? fmtYmd(a.deadline) : ""),
      ...kv("docs", [a.cvFile, a.coverFile].filter(Boolean).join("\n")),
      src ? h("dt", {}, T("posting")) : null,
      src ? h("dd", {}, h("a", { href: src, target: "_blank", rel: "noopener noreferrer", text: new URL(src).hostname })) : null,
    ),
    h(
      "div",
      {},
      h(
        "div",
        { class: "row", style: "justify-content:space-between;align-items:center;margin-bottom:8px" },
        h("span", { class: "label" }, T("events")),
        h("button", { class: "btn small", onclick: () => openEventForm({ appKey: a.key }) }, T("addEvent")),
      ),
      evs.length
        ? h(
            "div",
            { class: "agenda" },
            ...evs.map(e =>
              h(
                "button",
                { class: "ag-item k-" + (e.kind || "other"), onclick: () => openEvent(e.id) },
                h("span", {
                  class: "ag-time",
                  text:
                    e.status === "pending"
                      ? T("e_pending")
                      : isTimed(e)
                        ? `${fmtShort(new Date(e.start))} ${hm(new Date(e.start))}`
                        : e.date
                          ? fmtYmd(e.date)
                          : "—",
                }),
                h(
                  "span",
                  {},
                  h("div", { class: "ag-title", text: evLabel(e) }),
                  h("div", {
                    class: "ag-sub",
                    text: [T("k_" + e.kind), e.status !== "scheduled" ? T("e_" + e.status) : null].filter(Boolean).join(" · "),
                  }),
                ),
              ),
            ),
          )
        : h("div", { class: "empty", style: "padding:4px 0", text: T("noEventsApp") }),
    ),
    appChats(a),
    (() => {
      const ns = state.notes.filter(n => n.appKey === a.key).sort((x, y) => String(y.createdAt).localeCompare(String(x.createdAt)));
      return h(
        "div",
        {},
        h(
          "div",
          { class: "row", style: "justify-content:space-between;align-items:center;margin-bottom:8px" },
          h("span", { class: "label" }, `${T("notesInApp")} · ${ns.length}`),
          h(
            "button",
            {
              class: "btn small",
              onclick: () => {
                closeLayer();
                state.nedit = null;
                setView("notes");
                $("#n-app").value = a.key;
                $("#n-text").focus();
              },
            },
            T("addNoteApp"),
          ),
        ),
        ...ns
          .slice(0, 5)
          .map(n =>
            h(
              "div",
              { class: "note" },
              h("div", { class: "note-h" }, h("span", { text: fmtShort(new Date(n.createdAt)) })),
              h("div", { class: "note-b", text: n.text }),
            ),
          ),
      );
    })(),
    h(
      "div",
      { class: "field" },
      h("label", { class: "label", for: "ap-notes" }, L2("Apuntes de esta candidatura", "Details of this application")),
      notes,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn small primary", onclick: () => updateApp(a.key, { notes: notes.value }) }, T("saveNotes")),
        h(
          "button",
          {
            class: "btn small ai",
            onclick: () => {
              closeLayer();
              askClaude(
                LANG === "es"
                  ? `Resúmeme mi proceso con ${a.company} (${a.role}) y qué debería hacer ahora.`
                  : `Summarize my process with ${a.company} (${a.role}) and what I should do next.`,
              );
            },
          },
          T("askAbout"),
        ),
      ),
    ),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { class: "btn", onclick: () => openDocs({ ...a, title: a.role, url: a.source }, a) },
        ic("doc"),
        L2("Documentos y oferta", "Documents and posting"),
      ),
      (m => (m ? h("button", { class: "btn", onclick: () => openTalk(m.id) }, ic("mail"), L2("Correos", "Emails")) : null))(
        (state.mail?.items || []).find(i => i.appKey === a.key),
      ),
      payButton({ ...a, title: a.role, url: a.source }),
    ),
    h(
      "div",
      { class: "prep" },
      ["applied", "interview"].includes(a.status)
        ? h(
            "button",
            {
              class: "btn small ai",
              onclick: () => {
                closeLayer();
                askClaude(T("promptFollow", a.company, a.role));
              },
            },
            T("draftFollow"),
          )
        : null,
      ["new", "drafted"].includes(a.status)
        ? h("button", { class: "btn small primary", onclick: () => markApplied(a) }, T("markApplied"))
        : null,
      ["new", "drafted", "applied"].includes(a.status)
        ? h(
            "button",
            {
              class: "btn small work-fill",
              onclick: () => {
                closeLayer();
                fillFlow({ title: a.role, company: a.company, url: a.source });
              },
            },
            T("pkFill"),
          )
        : null,
      a.status === "interview"
        ? h(
            "button",
            {
              class: "btn small ai",
              onclick: () => {
                closeLayer();
                const ne = nextEventFor(a.key);
                askClaude(
                  T(
                    "promptPrep",
                    ne ? evLabel(ne) : a.role,
                    a.company,
                    a.role,
                    ne && ne.start ? `${fmtDay(new Date(ne.start))} ${hm(new Date(ne.start))}` : T("tbd"),
                  ),
                );
              },
            },
            T("prepInterview"),
          )
        : null,
      a.status === "interview" || prepOf(a.key)
        ? h(
            "button",
            {
              class: "btn small primary",
              onclick: () => {
                closeLayer();
                openPrep(a.key);
              },
            },
            prepOf(a.key)?.sheet ? L2("Ver la preparación", "See the preparation") : L2("Preparar la entrevista", "Prepare the interview"),
          )
        : null,
      ["applied", "interview"].includes(a.status)
        ? h(
            "button",
            {
              class: "btn small ai",
              onclick: () => {
                closeLayer();
                newMock(a.key);
              },
            },
            L2("Hacer un simulacro", "Do a practice interview"),
          )
        : null,
      isStale(a)
        ? h(
            "button",
            { class: "btn small", onclick: () => updateApp(a.key, { status: "no_response", reason: T("quietDays", daysQuiet(a)) }) },
            T("markNoResp"),
          )
        : null,
    ),
    h("div", { class: "hr" }),
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { class: "btn small", onclick: () => editApp(a) },
        ic("edit"),
        L2("Corregir empresa, puesto o fecha", "Correct company, job or date"),
      ),
      deleteControl(L2("Borrar candidatura", "Delete application"), () =>
        write(() => api("/api/apps/delete", posts({ key: a.key })), T("deleted")).then(ok => ok && closeLayer()),
      ),
    ),
  );
  openDrawerApp = a.key;
  if (draft != null) notes.value = draft;
  if (top) $("#layer .dr-b").scrollTop = top;
}
function editApp(a) {
  const inp = (type, v) => {
      const e = h("input", { type });
      e.value = v || "";
      return e;
    },
    co = inp("text", a.company),
    ro = inp("text", a.role),
    da = inp("date", a.date?.slice(0, 10)),
    src = inp("url", a.source),
    f = (t, el) => h("label", { class: "field" }, h("span", { class: "label", text: t }), el);
  const save = async () => {
    if (!co.value.trim() || !ro.value.trim()) {
      toast(T("needCoRole"));
      return;
    }
    let key;
    if (
      await write(async () => {
        key = (
          await api(
            "/api/apps/update",
            posts({ key: a.key, patch: { company: co.value, role: ro.value, date: da.value, source: src.value } }),
          )
        ).key;
      }, T("saved"))
    )
      openApp(key);
  };
  drawer(
    L2("Corregir candidatura", "Correct application"),
    a.company,
    f(T("company"), co),
    f(T("role"), ro),
    f(T("applied"), da),
    f(T("postingLink"), src),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: () => openApp(a.key) }, T("cancel")),
    ),
  );
}
function openEvent(id) {
  const e = state.events.get(id);
  if (!e) return;
  if (e.virtual) return openApp(e.appKey);
  openDrawerApp = null;
  const a = appOf(e),
    s = e.start ? new Date(e.start) : null,
    en = evEnd(e),
    link = safeUrl(e.link);
  const kv = (k, v) => (v ? [h("dt", {}, T(k)), h("dd", { text: v })] : []);
  drawer(
    evLabel(e),
    T("k_" + e.kind),
    h(
      "dl",
      { class: "kv" },
      ...kv(
        "when",
        e.status === "pending"
          ? T("e_pending")
          : s
            ? `${fmtDay(s)}, ${hm(s)}–${hm(en)}`
            : e.date
              ? fmtYmd(e.date, { weekday: "long", day: "numeric", month: "long" })
              : "—",
      ),
      ...kv("theirTime", e.tzOther && s ? `${hm(s, e.tzOther)}–${hm(en, e.tzOther)} (${tzCity(e.tzOther)})` : ""),
      a ? h("dt", {}, T("application")) : null,
      a
        ? h(
            "dd",
            {},
            h("a", {
              href: "#",
              onclick: ev => {
                ev.preventDefault();
                openApp(a.key);
              },
              text: `${a.company} · ${a.role}`,
            }),
          )
        : null,
      ...kv("withL", e.with),
      ...kv("where", e.where),
      link ? h("dt", {}, T("link")) : null,
      link ? h("dd", {}, h("a", { href: link, target: "_blank", rel: "noopener noreferrer", text: T("open") })) : null,
      ...kv("status", T("e_" + (e.status || "scheduled"))),
    ),
    e.notes ? h("div", { class: "notes-view", text: e.notes }) : null,
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn", onclick: () => openEventForm(e) }, T("edit")),
      e.status !== "done"
        ? h("button", { class: "btn", onclick: () => saveEvent({ ...e, status: "done" }).then(closeLayer) }, T("markDone"))
        : null,
      e.status !== "cancelled"
        ? h("button", { class: "btn", onclick: () => saveEvent({ ...e, status: "cancelled" }).then(closeLayer) }, T("cancelEv"))
        : null,
    ),
    a && ["interview", "test", "call"].includes(e.kind) && e.status !== "done" && e.status !== "cancelled"
      ? h(
          "div",
          { class: "prep" },
          h(
            "button",
            {
              class: "btn primary ai",
              onclick: () => {
                closeLayer();
                askClaude(T("promptPrep", evLabel(e), a.company, a.role, s ? `${fmtDay(s)} ${hm(s)}` : T("tbd")));
              },
            },
            T("prepInterview"),
          ),
        )
      : null,
    e.start && ["interview", "test", "call"].includes(e.kind) && e.status !== "cancelled"
      ? h(
          "div",
          { class: "prep" },
          evEnd(e) <= Date.now()
            ? h("button", { class: "btn", onclick: () => openReview(e) }, L2("Repasar cómo fue", "Review how it went"))
            : a
              ? [
                  h(
                    "button",
                    {
                      class: "btn primary",
                      onclick: () => {
                        closeLayer();
                        openPrep(a.key);
                      },
                    },
                    L2("Preparar esta entrevista", "Prepare this interview"),
                  ),
                  h(
                    "button",
                    {
                      class: "btn ai",
                      onclick: () => {
                        closeLayer();
                        newMock(a.key);
                      },
                    },
                    L2("Hacer un simulacro", "Do a practice interview"),
                  ),
                ]
              : null,
        )
      : null,
    a && e.kind === "followup"
      ? h(
          "div",
          { class: "prep" },
          h(
            "button",
            {
              class: "btn primary ai",
              onclick: () => {
                closeLayer();
                askClaude(T("promptFollow", a.company, a.role));
              },
            },
            T("draftFollow"),
          ),
        )
      : null,
    h("div", { class: "hr" }),
    deleteControl(T("deleteEv"), () => deleteEvent(e.id).then(closeLayer)),
  );
}
function openEventForm(init = {}) {
  const e = { kind: "interview", status: "scheduled", ...init };
  const sd = e.start ? new Date(e.start) : null,
    dur = init.durationMin || (e.start && e.end ? Math.round((new Date(e.end) - new Date(e.start)) / 60000) : 60);
  const appSel = h(
    "select",
    { id: "evf-app" },
    h("option", { value: "" }, "—"),
    ...[...state.apps.values()]
      .filter(a => OPEN_ST.includes(a.status) || a.key === e.appKey)
      .sort((x, y) => String(x.company).localeCompare(String(y.company)))
      .map(a => h("option", { value: a.key, selected: a.key === e.appKey }, `${a.company} · ${a.role}`.slice(0, 90))),
  );
  const kindSel = h("select", { id: "evf-kind" }, ...KINDS.map(k => h("option", { value: k, selected: k === e.kind }, T("k_" + k))));
  const stSel = h(
    "select",
    { id: "evf-status" },
    ...["scheduled", "pending", "done", "cancelled"].map(k => h("option", { value: k, selected: k === e.status }, T("e_" + k))),
  );
  const date = h("input", { type: "date", id: "evf-date", value: sd ? ymd(sd) : e.date || todayYmd() }),
    t1 = h("input", { type: "time", id: "evf-t1", value: sd ? hm(sd) : "" }),
    durIn = h("input", { type: "number", id: "evf-dur", min: 5, step: 5, value: String(dur) });
  const title = h("input", { type: "text", id: "evf-title", value: e.title || "", placeholder: T("titlePh") }),
    withIn = h("input", { type: "text", id: "evf-with", value: e.with || "", placeholder: T("withPh") }),
    whereIn = h("input", { type: "text", id: "evf-where", value: e.where || "", placeholder: T("wherePh") }),
    linkIn = h("input", { type: "url", id: "evf-link", value: e.link || "", placeholder: "https://…" });
  const tzSel = h(
    "select",
    { id: "evf-tz" },
    h("option", { value: "" }, "—"),
    ...TZ_CHOICES.filter(z => z !== TZ).map(z => h("option", { value: z, selected: z === e.tzOther }, tzCity(z))),
  );
  const notes = h("textarea", { id: "evf-notes", rows: 4 });
  notes.value = e.notes || "";
  const save = async () => {
    const out = {
      id: e.id,
      appKey: appSel.value || null,
      kind: kindSel.value,
      status: stSel.value,
      title: title.value.trim() || null,
      with: withIn.value.trim() || null,
      where: whereIn.value.trim() || null,
      link: linkIn.value.trim() || null,
      tzOther: tzSel.value || null,
      notes: notes.value.trim() || null,
      start: null,
      end: null,
      date: null,
    };
    if (out.status !== "pending") {
      if (!date.value) {
        toast(T("needDate"));
        return;
      }
      if (t1.value) {
        const { y, m, d } = parseYmd(date.value),
          [hh, mm] = t1.value.split(":").map(Number),
          s = zoned(y, m, d, hh, mm);
        out.start = s.toISOString();
        out.end = new Date(s.getTime() + (Number(durIn.value) || 60) * 60000).toISOString();
      } else out.date = date.value;
    }
    if (!out.appKey && !out.title) {
      toast(T("needTitle"));
      return;
    }
    if (await saveEvent(out)) closeLayer();
  };
  const f = (id, k, el) => h("div", { class: "field" }, h("label", { class: "label", for: id }, T(k)), el);
  drawer(
    e.id ? T("editEvent") : T("newEvent"),
    T("tabCalendar"),
    f("evf-app", "application", appSel),
    h("div", { class: "row" }, f("evf-kind", "kind", kindSel), f("evf-status", "status", stSel)),
    f("evf-title", "title", title),
    h("div", { class: "row" }, f("evf-date", "date", date), f("evf-t1", "timeLocal", t1), f("evf-dur", "minutes", durIn)),
    h("div", { class: "ag-sub", text: T("noTimeHint") }),
    h("div", { class: "row" }, f("evf-with", "withL", withIn), f("evf-where", "where", whereIn)),
    h("div", { class: "row" }, f("evf-link", "link", linkIn), f("evf-tz", "theirTz", tzSel)),
    f("evf-notes", "notes", notes),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
    ),
  );
}
function openNewApp() {
  const co = h("input", { type: "text", id: "na-co" }),
    ro = h("input", { type: "text", id: "na-ro" }),
    st = h("select", { id: "na-st" }, ...STATUSES.slice(0, 4).map(s => h("option", { value: s, selected: s === "applied" }, stLabel(s)))),
    da = h("input", { type: "date", id: "na-da", value: todayYmd() }),
    src = h("input", { type: "url", id: "na-src", placeholder: "https://…" }),
    fit = h("input", { type: "number", id: "na-fit", min: 0, max: 100 }),
    no = h("textarea", { id: "na-no", rows: 4 });
  const save = async () => {
    if (!co.value.trim() || !ro.value.trim()) {
      toast(T("needCoRole"));
      return;
    }
    let key;
    const ok = await write(async () => {
      key = (
        await api("/api/apps", {
          method: "POST",
          body: JSON.stringify({
            company: co.value,
            role: ro.value,
            status: st.value,
            date: da.value,
            source: src.value,
            fit: fit.value,
            notes: no.value,
          }),
        })
      ).key;
    }, T("created"));
    if (ok) openApp(key);
  };
  const f = (id, k, el) => h("div", { class: "field" }, h("label", { class: "label", for: id }, T(k)), el);
  drawer(
    T("newAppT"),
    T("tabApps"),
    f("na-co", "company", co),
    f("na-ro", "role", ro),
    h("div", { class: "row" }, f("na-st", "status", st), f("na-da", "date", da), f("na-fit", "fitLabel", fit)),
    f("na-src", "postingLink", src),
    f("na-no", "notes", no),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("create")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
    ),
  );
}
function openAvailEditor() {
  const order = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
    win = {},
    fix = {};
  const rows = order.map(d => {
    win[d] = h("input", { type: "text", id: "av-" + d, value: (state.avail.windows?.[d] || []).join(", ") });
    fix[d] = h("input", { type: "text", id: "avf-" + d, value: (state.avail.fixed?.[d] || []).join(", "), placeholder: T("lgFixed") });
    return h(
      "div",
      { class: "row" },
      h("div", { class: "field", style: "flex:2 1 200px" }, h("label", { class: "label", for: "av-" + d }, dayName(d)), win[d]),
      h("div", { class: "field", style: "flex:1 1 140px" }, h("label", { class: "label", for: "avf-" + d }, T("lgFixed")), fix[d]),
    );
  });
  const buf = h("input", { type: "number", id: "av-buf", min: 0, step: 5, value: String(state.avail.bufferMin ?? 15) }),
    notice = h("input", { type: "number", id: "av-notice", min: 0, value: String(state.avail.minNoticeHours ?? 12) });
  const tzIn = h(
    "select",
    { id: "av-tz" },
    ...[...new Set([TZ, ...TZ_CHOICES])].map(z => h("option", { value: z, selected: z === TZ }, z)),
  );
  /* days off: public holidays and vacation. Past ones older than a month go. */
  const old = addDaysYmd(todayYmd(), -31);
  let off = [...new Set(state.avail.daysOff || [])].filter(d => d >= old).sort();
  const offList = h("div", { class: "chips av-off" }),
    offIn = h("input", { type: "date", id: "av-off", "aria-label": L2("Añadir día libre", "Add a day off") });
  const drawOff = () =>
    offList.replaceChildren(
      ...(off.length
        ? off.map(d =>
            h(
              "span",
              { class: "chipf" },
              fmtYmd(d, {
                weekday: "short",
                day: "numeric",
                month: "short",
                year: d.slice(0, 4) === todayYmd().slice(0, 4) ? undefined : "numeric",
              }),
              h(
                "button",
                {
                  class: "lnk",
                  type: "button",
                  "aria-label": L2("Quitar", "Remove"),
                  onclick: () => {
                    off = off.filter(x => x !== d);
                    drawOff();
                  },
                },
                "×",
              ),
            ),
          )
        : [h("span", { class: "muted", text: L2("Ninguno", "None") })]),
    );
  const addOff = () => {
    const v = offIn.value;
    if (v && !off.includes(v)) {
      off = [...off, v].sort();
      drawOff();
    }
    offIn.value = "";
  };
  offIn.onchange = addOff;
  drawOff();
  const ow = new Set(state.avail.offWeek || []),
    owBox = Object.fromEntries(WORKDAYS.map(d => [d, h("input", { type: "checkbox", id: "av-ow-" + d, checked: ow.has(d) })]));
  const save = async () => {
    const windows = {},
      fixed = {};
    for (const d of order) {
      const p = win[d].value
          .split(",")
          .map(s => s.trim())
          .filter(Boolean),
        q = fix[d].value
          .split(",")
          .map(s => s.trim())
          .filter(Boolean);
      if ([...p, ...q].some(x => !parseRange(x))) {
        toast(T("badRange", dayName(d)));
        return;
      }
      windows[d] = p;
      if (q.length) fixed[d] = q;
    }
    if (
      await write(
        () =>
          api("/api/settings", {
            method: "POST",
            body: JSON.stringify({
              timezone: tzIn.value,
              availability: {
                windows,
                fixed,
                bufferMin: Number(buf.value) || 0,
                minNoticeHours: Number(notice.value) || 0,
                daysOff: off,
                offWeek: WORKDAYS.filter(d => owBox[d].checked),
              },
            }),
          }),
        T("saved"),
      )
    ) {
      state.finder = null;
      closeLayer();
    }
  };
  drawer(
    T("hoursT"),
    T("myHours"),
    h("div", { class: "ag-sub", text: T("hoursSub") }),
    ...rows,
    h(
      "div",
      { class: "field" },
      h("label", { class: "label", for: "av-off" }, L2("Días libres: festivos y vacaciones", "Days off: public holidays and vacation")),
      h("div", {
        class: "ag-sub",
        text: L2("Esos días Radar usa tu horario del sábado.", "On those days Radar uses your Saturday hours."),
      }),
      offList,
      offIn,
    ),
    h(
      "div",
      { class: "field" },
      h(
        "span",
        { class: "label" },
        L2(
          "En una semana con algún día libre, estos días son un día normal de trabajo",
          "In a week with a day off, these days are a normal workday",
        ),
      ),
      h("div", {
        class: "ag-sub",
        text: L2(
          "Por ejemplo, si ese día no te dejan teletrabajar o salir antes. Radar usa tu horario de un día normal.",
          "For example, if you cannot work from home or leave early then. Radar uses a normal workday's hours.",
        ),
      }),
      h("div", { class: "row av-ow" }, ...WORKDAYS.map(d => h("label", { for: "av-ow-" + d }, owBox[d], " ", dayName(d)))),
    ),
    h(
      "div",
      { class: "row" },
      h("div", { class: "field" }, h("label", { class: "label", for: "av-buf" }, T("buffer")), buf),
      h("div", { class: "field" }, h("label", { class: "label", for: "av-notice" }, T("notice")), notice),
      h("div", { class: "field" }, h("label", { class: "label", for: "av-tz" }, T("tzL")), tzIn),
    ),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
    ),
  );
}

/* ---- follow-ups in one go: the applications that went quiet, a draft for each, and the person sends them ---- */
const fu = { pick: null, drafts: {}, state: {}, to: {}, busy: false };
/** The ones worth counting: after two months without news a follow-up rarely helps. */
const followDueCount = () => followCandidates().filter(x => !x.old).length;
/** Applications worth a follow-up: the date they set has come, or nothing has happened for a while. */
function followCandidates() {
  const t = todayYmd();
  return [...state.apps.values()]
    .filter(a => ["applied", "interview"].includes(a.status) && !nextEventFor(a.key))
    .map(a => {
      const q = daysQuiet(a),
        due = !!a.followUp && a.followUp <= addDaysYmd(t, 3),
        later = !!a.followUp && !due,
        quiet = q != null && q >= (a.status === "interview" ? 7 : 10);
      return { a, q, due, old: q != null && q > 60, ok: due || (!later && quiet) };
    })
    .filter(x => x.ok)
    .sort((x, y) => y.due - x.due || (x.q ?? 0) - (y.q ?? 0));
}
function fuRow({ a, q, due, old }, paint) {
  const k = a.key,
    d = fu.drafts[k],
    st = fu.state[k];
  const cb = h("input", {
    type: "checkbox",
    checked: fu.pick.has(k),
    disabled: fu.busy,
    "aria-label": a.company,
    onchange: e => {
      e.target.checked ? fu.pick.add(k) : fu.pick.delete(k);
      paint();
    },
  });
  const head = h(
    "label",
    { class: "fu-h" },
    cb,
    h(
      "div",
      {},
      h("b", { text: `${a.company} · ${a.role}` }),
      h("span", {
        class: "muted",
        text: [
          due
            ? (a.followUp < todayYmd()
                ? L2("seguimiento pendiente desde el ", "follow-up due since ")
                : L2("seguimiento para el ", "follow-up on ")) + fmtYmd(a.followUp, { day: "numeric", month: "short" })
            : null,
          q != null ? L2(`sin noticias desde hace ${q} días`, `no news for ${q} days`) : null,
          old ? L2("quizá ya no merece la pena", "maybe not worth it any more") : null,
        ]
          .filter(Boolean)
          .join(" · "),
      }),
    ),
    st
      ? h("span", {
          class: "lbl " + (st === "sent" ? "green" : st === "saved" ? "blue" : ""),
          text:
            st === "sent" ? L2("Enviado", "Sent") : st === "saved" ? L2("En tus borradores", "In your drafts") : L2("Omitido", "Skipped"),
        })
      : null,
  );
  if (!d || st === "sent" || st === "skipped") return h("div", { class: "fu-r" + (st ? " done" : "") }, head);
  const subj = h("input", {
    type: "text",
    value: d.subject,
    "aria-label": L2("Asunto", "Subject"),
    oninput: e => {
      d.subject = e.target.value;
    },
  });
  const body = h("textarea", {
    rows: 9,
    "aria-label": L2("Correo", "Email"),
    oninput: e => {
      d.body = e.target.value;
    },
  });
  body.value = d.body;
  const to = d.inThread
    ? null
    : h("input", {
        type: "email",
        placeholder: L2("Dirección de la empresa (no hay correos suyos todavía)", "Company address (no emails from them yet)"),
        value: fu.to[k] ?? (/\S+@\S+\.\w+/.exec(a.contact || "")?.[0] || ""),
        oninput: e => {
          fu.to[k] = e.target.value;
        },
      });
  const save = h(
    "button",
    {
      class: "btn small primary",
      onclick: async () => {
        save.disabled = true;
        try {
          await api(
            "/api/mail/compose",
            posts({ appKey: k, to: d.inThread ? "" : (fu.to[k] ?? to?.value ?? ""), subject: d.subject, text: d.body, open: false }),
          );
          fu.state[k] = "saved";
          toast(
            d.inThread
              ? L2(
                  "Guardado en tus borradores, dentro de la conversación con la empresa",
                  "Saved in your drafts, inside the conversation with the company",
                )
              : L2("Guardado en tus borradores", "Saved in your drafts"),
          );
          paint();
        } catch (e) {
          toast(e.message);
          save.disabled = false;
        }
      },
    },
    L2("Guardar en mis borradores", "Save in my drafts"),
  );
  return h(
    "div",
    { class: "fu-r open" },
    head,
    h(
      "div",
      { class: "fu-b" },
      to
        ? h("div", { class: "field" }, h("label", { class: "label", text: L2("Para", "To") }), to)
        : h("div", {
            class: "muted",
            style: "font-size:12px",
            text: L2(
              "Se guarda como respuesta en tu última conversación con ellos.",
              "It is saved as a reply in your last conversation with them.",
            ),
          }),
      h("div", { class: "field" }, h("label", { class: "label", text: L2("Asunto", "Subject") }), subj),
      body,
      h(
        "div",
        { class: "row" },
        save,
        h("button", { class: "btn small", onclick: e => copyText(`${d.subject}\n\n${d.body}`, e.currentTarget) }, T("copy")),
        h(
          "button",
          {
            class: "btn small",
            onclick: async () => {
              const ok = await updateApp(k, {
                addNote: L2("Seguimiento enviado (radar).", "Follow-up sent (radar)."),
                followUp: addDaysYmd(todayYmd(), 14),
              });
              if (ok !== false) {
                fu.state[k] = "sent";
                paint();
              }
            },
          },
          L2("Ya lo he enviado", "I sent it"),
        ),
        h(
          "button",
          {
            class: "lnk",
            style: "margin-left:auto",
            onclick: () => {
              fu.state[k] = "skipped";
              paint();
            },
          },
          L2("Omitir", "Skip"),
        ),
      ),
    ),
  );
}
function openFollowUps() {
  const list = followCandidates();
  if (fu.pick == null)
    fu.pick = new Set(
      list
        .filter(x => !x.old)
        .slice(0, 8)
        .map(x => x.a.key),
    );
  const box = h("div", { class: "fu" }),
    row = x => fuRow(x, paint),
    paint = () => {
      const chosen = list.filter(x => fu.pick.has(x.a.key)),
        written = list.filter(x => fu.drafts[x.a.key]);
      const recent = list.filter(x => !x.old),
        old = list.filter(x => x.old);
      box.replaceChildren(
        ...[
          h("p", {
            class: "muted",
            text: L2(
              "Las candidaturas que llevan tiempo sin noticias. Claude escribe un correo corto y concreto para cada una, en el idioma de cada proceso. Tú lo revisas y lo envías: Radar nunca envía nada.",
              "Applications that have been quiet for a while. Claude writes a short, specific email for each one, in the language of each process. You review and send it: Radar never sends anything.",
            ),
          }),
          !list.length
            ? h("div", { class: "empty", text: L2("Ahora no hay ninguna que necesite seguimiento.", "None needs a follow-up right now.") })
            : null,
          ...recent.map(row),
          old.length
            ? h(
                "details",
                { class: "fu-old", open: old.some(x => fu.pick.has(x.a.key)) },
                h("summary", {
                  text: L2(`Más antiguas, de hace más de dos meses (${old.length})`, `Older, more than two months ago (${old.length})`),
                }),
                ...old.map(row),
              )
            : null,
          list.length
            ? h(
                "div",
                { class: "row fu-go" },
                fu.busy
                  ? waiting(L2(`Claude está escribiendo ${chosen.length} correos…`, `Claude is writing ${chosen.length} emails…`))
                  : !state.feat?.claude
                    ? connectCard()
                    : h(
                        "button",
                        { class: "btn primary", disabled: !chosen.length, onclick: write2 },
                        written.length
                          ? L2(`Volver a escribir (${chosen.length})`, `Write again (${chosen.length})`)
                          : L2(`Escribir ${chosen.length} borradores con Claude`, `Write ${chosen.length} drafts with Claude`),
                      ),
                h("span", { class: "muted", style: "font-size:12px", text: L2("Hasta 12 a la vez.", "Up to 12 at a time.") }),
              )
            : null,
        ].filter(Boolean),
      );
    };
  const write2 = async () => {
    const keys = [...fu.pick].slice(0, 12);
    fu.busy = true;
    paint();
    try {
      const r = await api("/api/followups/write", posts({ keys }));
      for (const d of r.drafts) {
        fu.drafts[d.key] = d;
        delete fu.state[d.key];
      }
    } catch (e) {
      toast(e.message);
    } finally {
      fu.busy = false;
      paint();
    }
  };
  paint();
  const n = followDueCount();
  drawer(L2("Seguimientos", "Follow-ups"), n ? L2(`${n} sin noticias`, `${n} quiet`) : "", box);
}
