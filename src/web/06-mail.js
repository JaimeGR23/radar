/* ---- email: what matters first, the rest in the history ---- */
const ml = { q: "", f: "all", max: 30, sel: null, talk: null, err: "", replies: new Map(), asked: false, timer: null, busy: false };
const MK = () => ({
  received: [L2("Recibida", "Received"), "--s-applied"],
  rejected: [L2("Rechazo", "Rejection"), "--s-rejected"],
  interview: [L2("Entrevista", "Interview"), "--s-interview"],
  test: [L2("Prueba", "Test"), "--s-interview"],
  offer: [L2("Oferta", "Offer"), "--s-offer"],
  info: [L2("Mensaje", "Message"), "--faint"],
});
const kindTag = k => {
  const [t, c] = MK()[k] || MK().info;
  return h("span", { class: "ml-kind" }, h("i", { style: `background:var(${c})` }), t);
};
const sender = s => (s || "").replace(/<.*/, "").replace(/"/g, "").trim() || (s || "").replace(/[<>]/g, "");
const norm = s =>
  String(s || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const waits = i => i.reply && !i.done;
function mailGroups() {
  const by = new Map(),
    brief = state.mail?.briefing?.lines;
  for (const i of state.mail?.items || []) {
    const k = i.appKey || `${i.box} ${i.thread}`;
    by.set(k, [...(by.get(k) || []), i]);
  }
  return [...by.values()]
    .map(items => {
      items.sort((a, b) => b.at.localeCompare(a.at));
      const last = items[0],
        app = state.apps.get(last.appKey),
        known = items.find(i => i.company),
        wait = items.find(waits),
        line = brief?.find(l => items.some(i => i.id === l.id));
      const fresh = items.some(i => !i.seen && Date.now() - new Date(i.at) < 14 * 864e5);
      return {
        items,
        last,
        app,
        name: app?.company || known?.company || sender(last.from) || L2("Correo", "Email"),
        role: app?.role || known?.role || "",
        wait,
        fresh,
        say: line?.say || (wait || last).say || (wait || last).subject || "",
        top: !!wait || (fresh && (["interview", "test", "offer"].includes(last.kind) || (brief ? !!line : last.kind === "rejected"))),
        n: line ? brief.indexOf(line) : 99,
      };
    })
    .sort((a, b) => b.last.at.localeCompare(a.last.at));
}
const topMail = () =>
  mailGroups()
    .filter(g => g.top)
    .sort((a, b) => !!b.wait - !!a.wait || a.n - b.n);
const mailDate = at => {
  const d = new Date(at);
  return ymd(d) === todayYmd() ? hm(d) : fmtShort(d);
};
const setMail = (ids, p) => write(() => api("/api/mail/mark", posts({ ids, ...p })));
/** Seen: off this list. Nothing is deleted: what Radar noted stays, the email goes to the history, and comes back if they write again. */
async function dropMail(gs) {
  const all = gs.flatMap(g => g.items),
    ids = f => all.filter(f).map(i => i.id),
    unseen = ids(i => !i.seen),
    open = ids(i => !i.done),
    own = ids(i => waits(i) && i.own),
    said = ids(i => i.own === false);
  if (
    await setMail(
      ids(() => true),
      { done: true, seen: true, own: false },
    )
  )
    toast(
      L2(
        "Visto. Lo anotado sigue en Candidaturas y Calendario, y el correo en el historial.",
        "Seen. What was noted stays in Applications and Calendar, and the email in the history.",
      ),
      async () => {
        await setMail(
          ids(() => true),
          { own: null },
        );
        if (said.length) await setMail(said, { own: false });
        await setMail(open, { done: false });
        if (own.length) await setMail(own, { own: true });
        if (unseen.length) await setMail(unseen, { seen: false });
      },
    );
}
/** Claude can be wrong about what is pending: the person has the last word. */
function pendingPick(g) {
  const b = (on, t, tip, go) =>
    h(
      "button",
      {
        class: "chipf",
        "aria-pressed": String(on),
        title: tip,
        onclick: async () => {
          if (!on && (await go())) renderTalk();
        },
      },
      t,
    );
  return h(
    "div",
    {
      class: "chips",
      role: "group",
      "aria-label": L2("¿Queda algo por hacer?", "Is there anything left to do?"),
      style: "margin:10px 0 0",
    },
    b(
      !!g.wait,
      L2("Te toca a ti", "Your turn"),
      L2("Tienes que responder o hacer algo. Sale en Lo importante.", "You have to answer or do something. It shows in What matters."),
      () => setMail([g.last.id], { reply: true, done: false, own: true }),
    ),
    b(
      !g.wait,
      L2("Nada pendiente", "Nothing pending"),
      L2(
        "Ya está hecho o no hace falta. Si te escriben otra vez, Radar te avisa.",
        "It is done or not needed. If they write again, Radar tells you.",
      ),
      () =>
        setMail(
          g.items.map(i => i.id),
          { done: true, own: false },
        ),
    ),
  );
}
const whenLong = at =>
  new Date(at).toLocaleString(LOC(), {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
/** What Radar wrote down from these emails: the application's new status and the date in the calendar. Said plainly, so "Seen" is not read as throwing it away. */
function mailNoted(g) {
  const moved = g.items.find(i => i.to),
    ev = g.items.map(i => i.ev?.id && state.events.get(i.ev.id)).find(Boolean),
    dated = ["interview", "test"].includes((g.wait || g.last).kind);
  const since = new Date((g.wait || g.last).at).getTime() - 3600e3,
    mine =
      dated && g.app
        ? eventsList()
            .filter(e => e.appKey === g.app.key && e.status !== "cancelled" && e.start && new Date(e.start) >= since)
            .sort((a, b) => String(a.start).localeCompare(String(b.start)))
        : [];
  const next = ev || mine.find(e => new Date(e.start) > Date.now()) || mine.at(-1);
  const parts = [
    moved ? h("span", {}, L2("Candidatura: ", "Application: "), h("b", { text: stLabel(moved.to) })) : null,
    next
      ? h(
          "button",
          { class: "lnk", title: L2("Abrir la cita", "Open the event"), onclick: () => openEvent(next.id) },
          L2("En el calendario: ", "In the calendar: "),
          h("b", { text: whenLong(next.start) }),
        )
      : null,
  ].filter(Boolean);
  if (!parts.length && !dated) return null;
  return h(
    "div",
    { class: "ml-noted" + (parts.length ? "" : " need") },
    ...(parts.length
      ? [h("span", { class: "ok", text: "✓ " + L2("Anotado", "Noted") }), ...parts]
      : [
          h("span", { text: L2("Sin fecha en tu calendario todavía", "No date in your calendar yet") }),
          h(
            "button",
            { class: "lnk", onclick: () => openEventForm({ appKey: g.app?.key || null, kind: (g.wait || g.last).kind }) },
            L2("Apuntar cita", "Add the date"),
          ),
        ]),
  );
}
function topRow(g) {
  const i = g.wait || g.last;
  return h(
    "li",
    { class: "ml-top" + (g.wait ? " wait" : "") },
    h(
      "button",
      { class: "ml-open", onclick: () => openTalk(i.id) },
      h(
        "span",
        { class: "ml-who" },
        h("b", { text: g.name }),
        g.wait ? h("span", { class: "ml-wait", text: L2("Te toca a ti", "Your turn") }) : kindTag(i.kind),
        h("time", { text: mailDate(i.at) }),
      ),
      h("span", { class: "ml-say", text: g.say }),
    ),
    g.wait && state.feat?.claude
      ? h("button", { class: "btn small primary", onclick: () => openTalk(i.id, true) }, L2("Responder", "Answer"))
      : null,
    h(
      "button",
      {
        class: "btn small",
        title: g.wait
          ? L2(
              "Ya lo has hecho: sale de esta lista. Sigue en el historial.",
              "You have done it: it leaves this list. It stays in the history.",
            )
          : L2(
              "Ya lo has visto: sale de esta lista. Lo anotado se queda en Candidaturas y Calendario, y el correo en el historial.",
              "You have seen it: it leaves this list. What was noted stays in Applications and Calendar, and the email in the history.",
            ),
        onclick: () => dropMail([g]),
      },
      g.wait ? L2("Ya está hecho", "Already done") : L2("Visto", "Seen"),
    ),
    mailNoted(g),
  );
}
function renderMail() {
  const boxes = state.settings.mail || [],
    P = state.mail?.progress || {},
    all = mailGroups(),
    top = topMail(),
    B = state.mail?.briefing,
    go = $("#ml-check");
  $("#ml-boxes").textContent = L2("Correos conectados", "Connected mailboxes");
  $("#ml-boxes").hidden = !boxes.length;
  go.hidden = !boxes.length;
  go.disabled = !!P.running;
  go.textContent = P.running ? L2("Revisando…", "Checking…") : L2("Revisar correo", "Check email");
  $("#ml-when").textContent = P.at ? L2("Revisado ", "Checked ") + relTime(new Date(P.at)) : "";
  mailProgress(P);
  renderKeep();
  renderChats();
  $("#ml").hidden = !all.length;
  const none = $("#ml-none");
  none.hidden = !!all.length;
  if (!all.length)
    none.replaceChildren(
      ...[
        h("h2", {
          text: boxes.length
            ? L2("Aún no hay correos", "No emails yet")
            : L2("Tus respuestas de empresas, aquí", "Your answers from companies, here"),
        }),
        h("p", {
          class: "muted",
          text: boxes.length
            ? L2(
                "Pulsa Revisar correo. La primera vez lee los últimos dos meses y tarda unos minutos.",
                "Press Check email. The first time it reads the last two months and takes a few minutes.",
              )
            : L2(
                "Conecta el correo con el que te apuntas a las ofertas. Radar pone al día tus candidaturas y te ayuda a responder.",
                "Connect the mailbox you apply with. Radar keeps your applications up to date and helps you answer.",
              ),
        }),
        boxes.length ? null : h("button", { class: "btn primary", onclick: openMailboxes }, L2("Conectar correo", "Connect email")),
      ].filter(Boolean),
    );
  $("#ml-now").replaceChildren(
    ...[
      h(
        "header",
        {},
        h("h3", { text: L2("Lo importante", "What matters") }),
        top.length > 1
          ? h(
              "button",
              {
                class: "lnk",
                title: L2(
                  "Quita todo de esta lista. Lo anotado se queda y los correos siguen en el historial.",
                  "Takes everything off this list. What was noted stays and the emails stay in the history.",
                ),
                onclick: () => dropMail(top),
              },
              L2("Marcar todo como visto", "Mark all as seen"),
            )
          : null,
        state.feat?.claude
          ? h(
              "button",
              { class: "btn small", disabled: ml.busy || !!P.running, onclick: sumMail },
              ic("chat"),
              ml.busy ? L2("Resumiendo…", "Summing up…") : L2("Resumir novedades", "Sum up the news"),
            )
          : null,
      ),
      top.length
        ? h("ul", {}, ...top.map(topRow))
        : h("p", {
            class: "muted",
            text: L2("Estás al día. No hay nada que necesite tu atención.", "You are up to date. Nothing needs your attention."),
          }),
    ],
  );
  const F = [
      ["all", L2("Todo", "All"), () => true],
      ["interview", L2("Entrevistas", "Interviews"), ["interview", "test", "offer"]],
      ["rejected", L2("Rechazos", "Rejections"), ["rejected"]],
      ["received", L2("Confirmaciones", "Confirmations"), ["received"]],
    ],
    pass = F.find(f => f[0] === ml.f)[2],
    q = norm(ml.q);
  $("#ml-f").replaceChildren(
    ...F.map(([k, t]) =>
      h(
        "button",
        {
          class: "chipf",
          "aria-pressed": String(ml.f === k),
          onclick: () => {
            ml.f = k;
            ml.max = 30;
            renderMail();
          },
        },
        t,
      ),
    ),
  );
  const K = state.mail?.keep; // with the copy, the search also looks inside the emails
  if (K?.on && q.trim().length >= 3 && ml.hitsFor !== q) {
    clearTimeout(ml.st);
    ml.st = setTimeout(
      () =>
        api("/api/mail/search", posts({ q: ml.q }))
          .then(r => {
            ml.hits = new Set(r.ids);
            ml.hitsFor = q;
            renderMail();
          })
          .catch(() => {}),
      300,
    );
  }
  const inText = g => !!K?.on && ml.hitsFor === q && g.items.some(i => ml.hits?.has(i.id));
  const rest = all.filter(
    g =>
      (q || !g.top) &&
      (pass === F[0][2] || g.items.some(i => pass.includes(i.kind))) &&
      (!q || norm([g.name, g.role, ...g.items.flatMap(i => [i.from, i.subject, i.say])].join(" ")).includes(q) || inText(g)),
  );
  $("#ml-items").replaceChildren(
    ...(rest.length
      ? rest
          .slice(0, ml.max)
          .map(g =>
            h(
              "button",
              { class: "ml-row", onclick: () => openTalk(g.last.id) },
              kindTag(g.last.kind),
              h("b", { text: g.name }),
              h("span", { class: "ml-sub", text: g.last.say || g.last.subject || g.role }),
              h("time", { text: mailDate(g.last.at) }),
            ),
          )
      : [h("div", { class: "empty", text: q ? L2("Nada con esa búsqueda.", "Nothing matches.") : L2("Nada por aquí.", "Nothing here.") })]),
    rest.length > ml.max
      ? h(
          "button",
          {
            class: "btn small",
            style: "margin-top:10px",
            onclick: () => {
              ml.max += 60;
              renderMail();
            },
          },
          L2(`Ver más (${rest.length - ml.max})`, `Show more (${rest.length - ml.max})`),
        )
      : "",
  );
  if (!ml.asked && boxes.length && all.length && !P.running) {
    ml.asked = true;
    api("/api/mail/load", posts({}))
      .then(d => {
        state.mail = d;
        renderAll();
      })
      .catch(e => toast(e.message));
  }
  if (P.running) followMail();
}
async function sumMail() {
  const lang = LANG;
  ml.busy = true;
  renderMail();
  try {
    state.mail = await api("/api/mail/brief", posts({}));
  } catch (e) {
    toast(e.message);
  }
  ml.busy = false;
  if (lang !== LANG) return sumMail();
  renderAll();
}
const mailError = e =>
  /is not a function|is not defined|Cannot read propert|TypeError|ReferenceError/.test(e)
    ? L2(
        `No se pudo revisar el correo por un fallo de Radar. Vuelve a probar en un rato o actualiza Radar. (Detalle: ${e})`,
        `Could not check email because of a fault in Radar. Try again later or update Radar. (Detail: ${e})`,
      )
    : L2("No se pudo revisar el correo: ", "Could not check email: ") + e;
function mailProgress(P) {
  const box = $("#ml-prog"),
    n = P.total ? ` ${P.done} ${L2("de", "of")} ${P.total}` : "";
  box.hidden = !P.running && !P.error;
  box.classList.toggle("bad", !!P.error);
  box.querySelector("i").style.width = (P.percent || 0) + "%";
  box.firstElementChild.hidden = !!P.error;
  box.firstElementChild.setAttribute("aria-valuenow", P.percent || 0);
  box.lastElementChild.textContent = P.error
    ? mailError(P.error)
    : {
        open: L2("Abriendo tu correo…", "Opening your mailbox…"),
        read: L2("Leyendo correos de trabajo:", "Reading job emails:") + n,
        think: L2("Claude los está entendiendo:", "Claude is making sense of them:") + n,
        sum: L2("Separando lo importante…", "Picking out what matters…"),
      }[P.phase] || "";
}
function followMail(quiet) {
  if (ml.timer) return;
  ml.timer = setInterval(async () => {
    let P;
    try {
      P = (await api("/api/mail/progress")).progress;
    } catch {
      return;
    }
    state.mail.progress = P;
    mailProgress(P);
    if (P.running) return;
    clearInterval(ml.timer);
    ml.timer = null;
    await load();
    if (P.error || (quiet && !P.changed?.length)) return;
    toast(
      P.changed?.length
        ? L2(
            `${P.found} correos nuevos. ${P.changed.length === 1 ? "1 candidatura actualizada" : P.changed.length + " candidaturas actualizadas"}.`,
            `${P.found} new emails. ${P.changed.length} application${P.changed.length === 1 ? "" : "s"} updated.`,
          )
        : P.found
          ? L2(P.found === 1 ? "1 correo nuevo" : `${P.found} correos nuevos`, `${P.found} new email${P.found === 1 ? "" : "s"}`)
          : L2("No hay correos nuevos", "No new emails"),
    );
  }, 600);
}
async function startMail() {
  try {
    const d = await api("/api/mail/check", posts({}));
    state.mail = { ...state.mail, progress: d.progress };
    renderMail();
  } catch (e) {
    toast(e.message);
  }
}
const talkGroup = () => mailGroups().find(g => g.items.some(i => i.id === ml.sel));
async function openTalk(id, answer) {
  Object.assign(ml, { sel: id, talk: null, err: "", url: null });
  const g = talkGroup();
  if (!g) return;
  drawer(g.name, g.role, h("div", { id: "ml-read" }));
  $("#layer dialog").classList.add("ml-dlg");
  renderTalk();
  const ids = g.items.filter(i => !i.seen).map(i => i.id);
  if (ids.length) api("/api/mail/mark", posts({ ids, seen: true })).catch(() => {});
  try {
    const d = await api("/api/mail/talk", posts({ id }));
    if (ml.sel === id) {
      ml.talk = d.msgs;
      ml.url = d.url;
    }
  } catch (e) {
    if (ml.sel === id) ml.err = e.message;
  }
  if (ml.sel !== id) return;
  renderTalk();
  const last = $("#ml-read .tl li:last-child");
  last?.scrollIntoView({ block: "start" });
  if (answer) $("#ml-say")?.focus();
}
const withLinks = t =>
  t
    .split(/(https:\/\/[^\s<>()"]+)/)
    .flatMap((x, i) =>
      i % 2
        ? [h("a", { href: x, target: "_blank", rel: "noopener noreferrer", text: x.length > 60 ? x.slice(0, 57) + "…" : x })]
        : hidden(x),
    );
function renderTalk() {
  const g = talkGroup(),
    box = $("#ml-read");
  if (!g || !box) return;
  const act = (fn, msg) => async () => {
      if (await write(fn, msg)) renderTalk();
    },
    last = (ml.talk?.length || 0) - 1;
  let adopt = null;
  if (!g.app) {
    const pick = h(
        "select",
        { "aria-label": L2("Candidatura", "Application") },
        h("option", { value: "", text: L2("Elige una candidatura", "Choose an application") }),
        h("option", { value: "+", text: L2("Es una nueva", "It is a new one") }),
        ...[...state.apps.values()]
          .sort((a, b) => a.company.localeCompare(b.company))
          .map(a => h("option", { value: a.key, text: `${a.company} · ${a.role}`.slice(0, 90) })),
      ),
      c = h("input", { type: "text", placeholder: L2("Empresa", "Company") }),
      r = h("input", { type: "text", placeholder: L2("Puesto", "Job") });
    c.value = g.items.find(i => i.company)?.company || "";
    r.value = g.role;
    adopt = h(
      "details",
      { class: "ml-adopt" },
      h("summary", { text: L2("No está unido a ninguna candidatura. Elegir", "Not linked to an application. Choose") }),
      h(
        "div",
        { class: "row" },
        pick,
        c,
        r,
        h(
          "button",
          {
            class: "btn small",
            onclick: () =>
              pick.value
                ? act(
                    () =>
                      api(
                        "/api/mail/adopt",
                        posts({ id: g.last.id, appKey: pick.value === "+" ? "" : pick.value, company: c.value, role: r.value }),
                      ),
                    T("saved"),
                  )()
                : pick.focus(),
          },
          L2("Guardar", "Save"),
        ),
      ),
    );
    c.hidden = r.hidden = true;
    pick.value = "";
    pick.onchange = () => {
      c.hidden = r.hidden = pick.value !== "+";
    };
    pick.querySelector("option").disabled = true;
  }
  const line = h(
    "ol",
    { class: "tl" },
    ...(ml.talk || []).map((m, n) => {
      const i = g.items.find(x => x.at === m.at),
        body = h("div", { class: "tl-b" + (n < last && m.text.length > 200 ? " cut" : "") }, ...withLinks(m.text));
      return h(
        "li",
        { class: m.mine ? "mine" : "", style: i ? `--k:var(${MK()[i.kind][1]})` : "" },
        h(
          "div",
          { class: "tl-h" },
          h("b", { text: m.mine ? L2("Tú", "You") : sender(m.from) }),
          i ? kindTag(i.kind) : null,
          h("time", {
            text: new Date(m.at).toLocaleString(LOC(), {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              timeZone: TZ,
            }),
          }),
          m.url
            ? h(
                "button",
                {
                  class: "lnk",
                  title: L2("Abre este correo en Gmail", "Opens this email in Gmail"),
                  onclick: () => api("/api/open", posts({ url: m.url })).catch(e => toast(e.message)),
                },
                L2("Abrir en Gmail", "Open in Gmail"),
              )
            : null,
        ),
        body,
        body.classList.contains("cut")
          ? h(
              "button",
              {
                class: "lnk",
                onclick: e => {
                  body.classList.remove("cut");
                  e.target.remove();
                },
              },
              L2("Ver entero", "Show all"),
            )
          : null,
        i?.to || i?.ev
          ? h(
              "div",
              { class: "tl-c" },
              [
                i.to ? `${stLabel(i.was)} → ${stLabel(i.to)}` : "",
                i.ev ? L2("Entrevista en tu calendario", "Interview in your calendar") : "",
              ]
                .filter(Boolean)
                .join(" · "),
              " ",
              h(
                "button",
                {
                  class: "lnk",
                  onclick: act(
                    async () => {
                      const r = await api("/api/mail/undo", posts({ id: i.id }));
                      if (r.kept)
                        setTimeout(
                          () =>
                            toast(
                              L2(
                                "Deshecho, pero la candidatura se queda como está: un correo posterior la cambió.",
                                "Undone, but the application stays as it is: a later email changed it.",
                              ),
                            ),
                          3200,
                        );
                      return r;
                    },
                    L2("Deshecho", "Undone"),
                  ),
                },
                L2("Deshacer", "Undo"),
              ),
            )
          : null,
      );
    }),
  );
  const foot = h("div", { class: "ml-reply" }),
    web =
      ml.url && !ml.talk?.some(m => m.url)
        ? h(
            "button",
            {
              class: "btn small",
              style: "float:right",
              onclick: () => api("/api/open", posts({ url: ml.url })).catch(e => toast(e.message)),
            },
            ic("mail"),
            ml.url.includes("google") ? L2("Abrir en Gmail", "Open in Gmail") : L2("Abrir en mi correo", "Open in my mail"),
          )
        : null;
  box.replaceChildren(
    ...[
      web,
      g.app
        ? h(
            "div",
            { class: "row", style: "align-items:center" },
            statusPill(g.app.status),
            h("button", { class: "lnk", onclick: () => openApp(g.app.key) }, L2("Ver candidatura", "See application")),
          )
        : adopt,
      pendingPick(g),
      ml.talk ? line : h("div", { class: "empty", text: ml.err || L2("Abriendo la conversación…", "Opening the conversation…") }),
      ml.talk ? foot : null,
    ].filter(Boolean),
  );
  if (ml.talk) renderReply(foot, g);
}
/** Under a conversation: the person asks Claude what they want to know, or tells it what to answer; Claude writes when they
 *  say so and asks nothing unless they choose it. What they write stays if they close the window. */
function renderReply(box, g) {
  const id = ml.sel,
    R = ml.replies.get(id) || {},
    put = x => {
      ml.replies.set(id, x);
      if (ml.sel === id && box.isConnected) renderReply(box, g);
    };
  const run = async (body, busy) => {
    const talk = (R.log || []).map(({ ask, note }) => ({ ask, note }));
    put({ ...ml.replies.get(id), busy, asking: body.say || "", err: "" });
    try {
      const d = await api(
        "/api/mail/reply",
        posts({
          id,
          slots: `(${TZ})\n` + slotsText(findSlots({ durationMin: 60, from: todayYmd(), to: addDaysYmd(todayYmd(), 14) }), TZ, 60),
          answers: R.answers,
          draft: ml.replies.get(id)?.text,
          talk,
          ...body,
        }),
      );
      const now = ml.replies.get(id) || {},
        log =
          body.step === "ask"
            ? now.log
            : [...(now.log || []), { ask: body.say || "", note: (body.step === "talk" ? d.answer : d.note) || "" }];
      put({ ...now, ...(body.step === "talk" ? {} : d), log, busy: "", typed: "" });
      if (ml.sel === id) $("#ml-say")?.focus({ preventScroll: true });
    } catch (e) {
      put({ ...ml.replies.get(id), busy: "", err: e.message });
    }
  };
  const err = R.err ? h("div", { style: "color:var(--bad)", role: "alert", text: R.err }) : null,
    area = (a, v, on) => {
      const t = h("textarea", a);
      t.value = t.dataset.was = v;
      t.oninput = () => {
        t.dataset.was = t.value;
        on(t.value);
      };
      return t;
    };
  const has = R.text !== undefined;
  /* the one box to talk to Claude: a question leaves the email as it is, "write" (or "change") writes it */
  const say = area(
    {
      id: "ml-say",
      rows: 2,
      placeholder: has
        ? L2("Pregúntale algo o pide un cambio: más corto, otro horario…", "Ask something or ask for a change: shorter, another time…")
        : L2(
            "Pregúntale algo sobre este correo o dile qué quieres contestar…",
            "Ask something about this email or say what you want to answer…",
          ),
      "aria-label": L2("Habla con Claude sobre este correo", "Talk to Claude about this email"),
    },
    R.typed || "",
    v => {
      const now = ml.replies.get(id) || {};
      ml.replies.set(id, Object.assign(now, { typed: v }));
    },
  );
  const ask = () => {
    if (R.busy) return;
    if (!say.value.trim()) return say.focus();
    run({ step: "talk", say: say.value.trim() }, L2("Claude está pensando…", "Claude is thinking…"));
  };
  const writeIt = () => {
    if (R.busy) return;
    if (has && !say.value.trim()) return say.focus();
    run(
      { step: "write", say: say.value.trim() },
      has ? L2("Claude está cambiando el correo…", "Claude is changing the email…") : L2("Escribiendo el correo…", "Writing the email…"),
    );
  };
  say.onkeydown = e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      ask();
    }
  };
  say.readOnly = !!R.busy;
  /* what you two said about this answer, above the box */
  const bubble = note => {
      const m = h("div", { class: "msg bot" }, h("b", { class: "ml-who", text: "Claude" })),
        t = h("div");
      t.innerHTML = md(note);
      m.append(t);
      return m;
    },
    said = (R.log || []).filter(x => x.ask || x.note),
    talk =
      said.length || R.busy
        ? h(
            "div",
            { class: "ml-talk", "aria-live": "polite" },
            ...said
              .flatMap(x => [x.ask ? h("div", { class: "msg user", text: x.ask }) : null, x.note ? bubble(x.note) : null])
              .filter(Boolean),
            ...(R.busy
              ? [
                  R.asking ? h("div", { class: "msg user", text: R.asking }) : null,
                  h(
                    "div",
                    { class: "msg bot ml-wait", role: "status" },
                    h("span", { class: "dots" }, h("i"), h("i"), h("i")),
                    h("span", { text: R.busy }),
                  ),
                ].filter(Boolean)
              : []),
          )
        : null;
  if (!has && (!R.questions || R.busy))
    return box.replaceChildren(
      ...[
        talk,
        ...(state.feat?.claude
          ? [
              say,
              err,
              h(
                "div",
                { class: "row" },
                h("button", { class: "btn", disabled: !!R.busy, onclick: ask }, ic("chat"), L2("Preguntar", "Ask")),
                h(
                  "button",
                  {
                    class: "btn " + (g.wait ? "primary" : ""),
                    disabled: !!R.busy,
                    title: L2("Claude escribe la respuesta con lo que le hayas dicho", "Claude writes the answer from what you told it"),
                    onclick: writeIt,
                  },
                  L2("Escribir la respuesta", "Write the answer"),
                ),
                h(
                  "button",
                  {
                    class: "lnk",
                    disabled: !!R.busy,
                    title: L2(
                      "Claude mira qué datos hacen falta para contestar y te los pregunta",
                      "Claude looks at what the answer needs and asks you",
                    ),
                    onclick: () =>
                      run(
                        { step: "ask" },
                        L2("Claude está mirando qué hace falta para contestar…", "Claude is looking at what the answer needs…"),
                      ),
                  },
                  L2("¿Qué hace falta para contestar?", "What does the answer need?"),
                ),
              ),
            ]
          : []),
        g.wait
          ? h(
              "div",
              { class: "row" },
              h(
                "button",
                {
                  class: "btn small",
                  title: L2(
                    "Ya lo has hecho o no hace falta: sale de Lo importante. Sigue en el historial.",
                    "Done or not needed: it leaves What matters. It stays in the history.",
                  ),
                  onclick: () => {
                    closeLayer();
                    dropMail([g]);
                  },
                },
                L2("Ya está hecho", "Already done"),
              ),
            )
          : null,
      ].filter(Boolean),
    );
  if (!has) {
    const A = R.questions.map(q =>
      area(
        {
          rows: (q.a ?? q.suggestion).length > 90 ? 3 : 2,
          placeholder: L2("Si lo dejas vacío, el correo no lo menciona", "If you leave it empty, the email does not mention it"),
        },
        q.a ?? q.suggestion,
        v => {
          q.a = v;
        },
      ),
    );
    return box.replaceChildren(
      ...[
        h("h3", {
          text: R.questions.length
            ? L2("Confirma esto antes de escribir", "Confirm this before writing")
            : L2("No hace falta preguntarte nada", "There is nothing to ask you"),
        }),
        ...R.questions.map((q, i) =>
          h(
            "div",
            { class: "ml-q" },
            h("label", {}, h("b", { text: q.q }), A[i]),
            q.options.length
              ? h(
                  "div",
                  { class: "chips" },
                  ...q.options.map(o =>
                    h(
                      "button",
                      {
                        class: "chipf",
                        type: "button",
                        onclick: () => {
                          A[i].value = o;
                          A[i].oninput();
                        },
                      },
                      o,
                    ),
                  ),
                )
              : null,
          ),
        ),
        err,
        h(
          "div",
          { class: "row" },
          h(
            "button",
            {
              class: "btn primary",
              onclick: () => {
                R.answers = R.questions.map((q, i) => ({ q: q.q, a: A[i].value }));
                run({ step: "write", say: R.typed || "" }, L2("Escribiendo el correo…", "Writing the email…"));
              },
            },
            L2("Confirmar y escribir", "Confirm and write"),
          ),
          h("button", { class: "btn", onclick: () => put({ ...R, questions: undefined }) }, T("cancel")),
        ),
      ].filter(Boolean),
    );
  }
  const t = area(
      { class: "ml-draft", rows: Math.min(22, Math.max(8, R.text.split("\n").length + 3)), "aria-label": L2("Borrador", "Draft") },
      R.text,
      v => {
        R.text = v;
      },
    ),
    note = h("div", { class: "muted", role: "status", text: R.sent || "" });
  t.readOnly = !!R.busy;
  const open = async e => {
    const b = e.currentTarget;
    b.disabled = true;
    note.textContent = L2("Guardando el borrador en tu correo…", "Saving the draft in your mailbox…");
    try {
      const d = await api("/api/mail/draft", posts({ id, text: t.value }));
      R.sent = note.textContent =
        L2(
          "El borrador está en tu correo, dentro de la conversación. Léelo y pulsa Enviar allí.",
          "The draft is in your mailbox, inside the conversation. Read it and press Send there.",
        ) + (d.url ? "" : L2(" Abre tu correo y mira en Borradores.", " Open your mail and look in Drafts."));
    } catch (x) {
      note.textContent = x.message;
      b.disabled = false;
    }
  };
  box.replaceChildren(
    ...[
      h("h3", { text: L2("Tu respuesta", "Your answer") }),
      h("div", { class: "muted", text: `${L2("Para", "To")}: ${R.to}` }),
      t,
      talk,
      say,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn", disabled: !!R.busy, onclick: ask }, ic("chat"), L2("Preguntar", "Ask")),
        h("button", { class: "btn", disabled: !!R.busy, onclick: writeIt }, L2("Cambiar el correo", "Change the email")),
      ),
      err,
      R.dead
        ? h("div", {
            class: "muted",
            text: L2(
              "Esa dirección no admite respuestas. Copia el texto y contesta donde te indiquen.",
              "That address does not take answers. Copy the text and answer where they tell you.",
            ),
          })
        : null,
      h(
        "div",
        { class: "row" },
        R.dead
          ? null
          : h(
              "button",
              { class: "btn primary", onclick: open },
              ic("mail"),
              L2("Abrir borrador en mi correo", "Open the draft in my mail"),
            ),
        h("button", { class: "btn", onclick: () => copyText(t.value, t) }, L2("Copiar texto", "Copy text")),
        h(
          "button",
          { class: "btn", style: "margin-left:auto", onclick: () => put({ log: R.log, typed: say.value }) },
          L2("Borrar borrador", "Delete draft"),
        ),
      ),
      note,
    ].filter(Boolean),
  );
}
/* ---- the same, written by hand ---- */
function openProfile() {
  const es = LANG === "es",
    P = state.search || {},
    first = !!state.feat?.setup;
  const ta = (id, rows, v, ph) => {
    const e = h("textarea", { id, rows, placeholder: ph });
    e.value = v || "";
    return e;
  };
  const name = h("input", { type: "text", id: "pf-name", value: P.name || "", autocomplete: "off" });
  const jobs = ta("pf-jobs", 4, (P.jobs || []).join("\n"), es ? "administrativa\nrecepcionista" : "office assistant\nreceptionist");
  const places = ta("pf-places", 2, (P.places || []).join("\n"), es ? "Madrid, España" : "Madrid, Spain");
  const remote = h("input", { type: "checkbox", id: "pf-remote" });
  remote.checked = !!P.remote;
  const tech = h("input", { type: "checkbox", id: "pf-tech" });
  tech.checked = !!P.tech;
  const avoid = h("input", {
    type: "text",
    id: "pf-avoid",
    value: P.avoid || "",
    placeholder: es ? "becario, comercial" : "internship, sales",
  });
  const about = ta(
    "pf-about",
    6,
    P.about,
    es
      ? "Experiencia, estudios, idiomas, horario, sueldo mínimo, lo que no quieres…"
      : "Experience, studies, languages, hours, minimum pay, what you do not want…",
  );
  const f = (id, label, el) => h("div", { class: "field" }, h("label", { class: "label", for: id }, label), el);
  const chk = (el, t) => h("label", { style: "display:flex;gap:8px;align-items:center;font-size:13px" }, el, t);
  const save = async () => {
    if (!jobs.value.trim()) {
      toast(es ? "Escribe al menos un trabajo" : "Write at least one job");
      jobs.focus();
      return;
    }
    if (
      await write(async () => {
        await api("/api/profile", {
          method: "POST",
          body: JSON.stringify({
            language: LANG,
            name: name.value,
            jobs: jobs.value,
            places: places.value,
            remote: remote.checked,
            tech: tech.checked,
            avoid: avoid.value,
            about: about.value,
          }),
        });
        await api("/api/settings", { method: "POST", body: JSON.stringify({ language: LANG }) });
      }, T("saved"))
    ) {
      closeLayer();
      await loadScrape();
      setView("jobs");
      startScrape(true);
    }
  };
  drawer(
    first ? (es ? "Hola. ¿Qué trabajo buscas?" : "Hi. What job are you looking for?") : es ? "Mi perfil" : "My profile",
    first ? (es ? "Se queda en tu ordenador" : "This stays on your computer") : null,
    connectCard(),
    f("pf-name", es ? "Tu nombre" : "Your name", name),
    f("pf-jobs", es ? "Trabajos que buscas (uno por línea)" : "Jobs you are looking for (one per line)", jobs),
    f("pf-places", es ? "Dónde (un lugar por línea)" : "Where (one place per line)", places),
    chk(remote, es ? "También en remoto" : "Remote too"),
    chk(tech, es ? "Busco en informática o tecnología" : "I am looking in IT or tech"),
    f("pf-avoid", es ? "No me enseñes ofertas con estas palabras" : "Do not show me postings with these words", avoid),
    h(
      "div",
      { class: "field" },
      h(
        "label",
        { class: "label", for: "pf-about" },
        es ? "Sobre ti (Claude lo usa para elegir ofertas)" : "About you (Claude uses it to pick postings)",
      ),
      about,
    ),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, es ? "Guardar y buscar" : "Save and search"),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
    ),
  );
}

/* ---- the optional encrypted copy of the job emails (src/mailcopy.ts) ---- */
function renderKeep() {
  const b = $("#ml-keep");
  if (!b) return;
  const K = state.mail?.keep || {};
  b.hidden = !(state.settings.mail || []).length;
  if (b.hidden) return;
  b.onclick = openKeep;
  b.classList.toggle("on", !!K.on);
  b.title = L2("Qué es, por qué y cómo funciona", "What it is, why and how it works");
  b.replaceChildren(
    ic("lock"),
    K.on
      ? K.fill
        ? L2(`Guardando copia cifrada… ${K.fill.done}/${K.fill.total}`, `Saving encrypted copy… ${K.fill.done}/${K.fill.total}`)
        : L2("Copia cifrada activada", "Encrypted copy on")
      : L2("Copia local: desactivada", "Local copy: off"),
  );
  if (K.fill && !ml.keepTimer)
    ml.keepTimer = setTimeout(async () => {
      ml.keepTimer = null;
      try {
        const d = await api("/api/mail/progress");
        state.mail = { ...state.mail, keep: d.keep };
        renderKeep();
      } catch {}
    }, 2500);
}
function openKeep() {
  const K = state.mail?.keep || {},
    li = t => h("li", { text: t });
  const flip = async on => {
    if (
      !on &&
      !confirm(
        L2(
          "¿Desactivo la copia y borro todo lo guardado? Tus correos siguen en tu buzón.",
          "Turn the copy off and delete everything saved? Your emails stay in your mailbox.",
        ),
      )
    )
      return;
    try {
      state.mail = await api("/api/mail/keep", posts({ on }));
      closeLayer();
      renderMail();
      toast(
        on
          ? L2("Copia activada. Se guarda en segundo plano.", "Copy on. It is saved in the background.")
          : L2("Copia desactivada y borrada.", "Copy off and deleted."),
      );
    } catch (e) {
      toast(e.message);
    }
  };
  drawer(
    L2("Copia cifrada de tus correos de trabajo", "Encrypted copy of your job emails"),
    L2("Opcional. Desactivada salvo que la actives.", "Optional. Off unless you turn it on."),
    h(
      "div",
      { class: "nt-sec ml-keep-info" },
      h("p", {
        text: L2(
          "Normalmente Radar no guarda el texto de ningún correo: lo vuelve a leer de tu buzón cada vez. Si activas la copia, guarda en este ordenador el texto de los correos de trabajo que ya encuentra (nunca el resto de tu buzón). Así puedes buscar palabras dentro de ellos y las conversaciones se abren al momento.",
          "Normally Radar keeps the text of no email: it reads it again from your mailbox each time. With the copy on, it keeps on this computer the text of the job emails it already finds (never the rest of your mailbox). So you can search words inside them and conversations open at once.",
        ),
      }),
      h("h3", { text: L2("Cómo se protege", "How it is protected") }),
      h(
        "ul",
        {},
        li(
          L2(
            "Va cifrada (AES-256). La clave se guarda en el almacén seguro del sistema (Administrador de credenciales en Windows, Llavero en Mac), no junto al archivo: si alguien copia la carpeta, una copia de seguridad o un archivo sincronizado, no puede leerla.",
            "It is encrypted (AES-256). The key is kept in the system's secure vault (Credential Manager on Windows, Keychain on Mac), not next to the file: a copied folder, a backup or a synced file cannot be read.",
          ),
        ),
        li(
          L2(
            "Antes de guardar nada se tapan el DNI y el NIE, el IBAN, las tarjetas, el nº de la Seguridad Social, los pasaportes, las contraseñas y los códigos de acceso. Este filtro funciona siempre, también sin copia: en lo que lee Claude y en lo que ves en pantalla, chat incluido.",
            "Before anything is kept, ID numbers, IBANs, cards, social security numbers, passports, passwords and access codes are hidden. This filter always works, also without the copy: in what Claude reads and in what you see, chat included.",
          ),
        ),
        li(
          L2(
            "A los 7 días de que una candidatura pase a rechazada se borra todo lo suyo: correos y chats de LinkedIn. Los correos de trabajo que no están enlazados a ninguna candidatura (por ejemplo, un recruiter que te escribe por una oferta nueva), a los 60 días. El resto de tu buzón nunca se guarda.",
            "7 days after an application is rejected, everything about it goes: emails and LinkedIn chats. Job emails not linked to any application (for example, a recruiter writing about a new opening), after 60 days. The rest of your mailbox is never kept.",
          ),
        ),
        li(L2("Al desactivarla se borran el archivo y su clave.", "Turning it off deletes the file and its key.")),
      ),
      h("h3", { text: L2("Lo que no puede hacer", "What it cannot do") }),
      h("p", {
        class: "muted",
        text: L2(
          "Un programa malicioso que ya funcione con tu usuario podría pedir la clave igual que Radar. Tus correos siguen siempre en tu buzón, actives o no la copia.",
          "A malicious program already running as you could ask for the key just like Radar. Your emails always stay in your mailbox, copy or not.",
        ),
      }),
      K.on
        ? h("p", {
            class: "muted",
            text: K.fill
              ? L2(
                  `Guardando… ${K.fill.done} de ${K.fill.total} conversaciones.`,
                  `Saving… ${K.fill.done} of ${K.fill.total} conversations.`,
                )
              : L2(`${K.threads} conversaciones guardadas.`, `${K.threads} conversations saved.`),
          })
        : null,
      h(
        "div",
        { class: "row", style: "margin-top:8px" },
        K.on
          ? h("button", { class: "btn", onclick: () => flip(false) }, L2("Desactivar y borrar la copia", "Turn off and delete the copy"))
          : h(
              "button",
              { class: "btn primary", onclick: () => flip(true) },
              ic("lock"),
              L2("Activar la copia cifrada", "Turn on the encrypted copy"),
            ),
      ),
    ),
  );
}
