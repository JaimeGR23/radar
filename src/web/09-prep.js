/* ---- interview practice: reviews, study list and practice interviews ---- */
const MEET = ["interview", "test", "call"];
const openTopics = () => (state.practice?.topics || []).filter(t => !t.done);
/** Interviews that are over and nobody has written about yet. */
const toReview = days =>
  eventsList()
    .filter(
      e =>
        e.start &&
        MEET.includes(e.kind) &&
        !["cancelled", "pending"].includes(e.status) &&
        evEnd(e) <= Date.now() &&
        evEnd(e) > Date.now() - days * 864e5 &&
        !state.practice?.reviews?.[e.id],
    )
    .sort((a, b) => evStart(b) - evStart(a));
const practice = (path, body) => api("/api/practice/" + path, posts(body));
function openReview(e) {
  const done = state.notes.find(n => n.id === `review-${e.id}`.slice(0, 64));
  if (done) {
    closeLayer();
    setView("notes");
    state.nedit = done.id;
    $("#n-text").value = done.text;
    $("#n-app").value = done.appKey || "";
    $("#n-pin").checked = !!done.pinned;
    $("#n-text").focus();
    return;
  }
  let how = "";
  const a = appOf(e),
    ta = (id, rows, ph) => h("textarea", { id, rows, placeholder: ph }),
    asked = ta(
      "rv-a",
      6,
      L2("Con tus palabras, aunque no te acuerdes de todo.", "In your own words, even if you do not remember everything."),
    ),
    stuck = ta("rv-s", 4, L2("Una cosa por línea.", "One thing per line."));
  const seg = h(
    "div",
    { class: "seg", role: "group" },
    ...[
      ["good", L2("Bien", "Well")],
      ["fair", L2("Regular", "So-so")],
      ["bad", L2("Mal", "Badly")],
    ].map(([v, t]) =>
      h(
        "button",
        {
          type: "button",
          "aria-pressed": "false",
          onclick: ev => {
            how = v;
            for (const b of seg.children) b.setAttribute("aria-pressed", String(b === ev.currentTarget));
          },
        },
        t,
      ),
    ),
  );
  const go = h(
    "button",
    {
      class: "btn primary",
      onclick: async () => {
        if (!how && !asked.value.trim() && !stuck.value.trim()) return toast(L2("Escribe algo primero", "Write something first"));
        go.disabled = true;
        go.textContent =
          stuck.value.trim() && state.feat?.claude
            ? L2("Preparando tu lista de estudio…", "Preparing your study list…")
            : L2("Guardando…", "Saving…");
        try {
          const r = await practice("review", { id: e.id, how, asked: asked.value, stuck: stuck.value });
          closeLayer();
          await load();
          setView("prep");
          toast(
            r.topics
              ? L2(
                  `Guardado. ${r.topics} ${r.topics > 1 ? "temas" : "tema"} para estudiar`,
                  `Saved. ${r.topics} ${r.topics > 1 ? "topics" : "topic"} to study`,
                )
              : T("saved"),
          );
        } catch (err) {
          toast(err.message);
          go.disabled = false;
          go.textContent = T("save");
        }
      },
    },
    T("save"),
  );
  const f = (id, t, el) => h("div", { class: "field" }, h("label", { class: "label", for: id }, t), el);
  drawer(
    L2("¿Qué tal fue?", "How did it go?"),
    [evLabel(e), fmtShort(new Date(e.start))].join(" · "),
    seg,
    f("rv-a", L2("¿Qué te preguntaron?", "What did they ask?"), asked),
    f("rv-s", L2("¿Qué no supiste explicar?", "What could you not explain?"), stuck),
    h("div", {
      class: "muted",
      text: L2(
        "Lo que no supiste explicar pasa a tu lista de estudio. El resto se guarda en tus notas.",
        "What you could not explain goes to your study list. The rest is kept in your notes.",
      ),
    }),
    h(
      "div",
      { class: "row" },
      go,
      h(
        "button",
        {
          class: "btn",
          onclick: () => {
            closeLayer();
            skipReview(e);
          },
        },
        L2("No preguntar por esta", "Do not ask about this one"),
      ),
    ),
  );
}
const skipReview = e => write(() => practice("review", { id: e.id, skip: true }));
const MOCK_KIND = () => ({
  mixed: L2("Primera entrevista", "First interview"),
  technical: L2("Técnica o práctica", "Technical or practical"),
  hr: L2("Recursos humanos", "Human resources"),
});
const SCORES = () => [
  "",
  L2("Sin respuesta", "No answer"),
  L2("Floja", "Weak"),
  L2("Regular", "Fair"),
  L2("Buena", "Good"),
  L2("Excelente", "Excellent"),
];
function newMock(appKey) {
  if (!state.mkBusy) state.mock = null;
  state.mkForm = { ...state.mkForm, app: appKey };
  setView("prep");
}
async function mockDo(fn) {
  state.mkBusy = true;
  renderPrep(true);
  try {
    await fn();
    state.mkDraft = "";
    await load();
  } catch (e) {
    toast(e.message);
  } finally {
    state.mkBusy = false;
    renderPrep(true);
    const q = [...document.querySelectorAll(".mk-q")].pop(),
      ok = state.lastMain === "prep" && state.view === "prep";
    if (ok && q) {
      (q.previousElementSibling || q).scrollIntoView({
        block: "start",
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
      $("#mk-a")?.focus({ preventScroll: true });
    }
  }
}
const waiting = t =>
  h(
    "div",
    { class: "muted", role: "status", style: "display:flex;gap:10px;align-items:center" },
    h("span", { class: "thinking" }, h("i"), h("i"), h("i")),
    t,
  );
function mockTurn(t, i) {
  const out = [h("div", { class: "mk-q" }, h("span", { text: String(i + 1) }), h("div", { text: t.q }))];
  if (t.score)
    out.push(
      h("div", { class: "mk-a", text: t.a || L2("No lo sé", "I do not know") }),
      h(
        "div",
        { class: "mk-f s" + t.score },
        h("span", {
          class: "lbl " + ["", "red", "red", "", "blue", "green"][t.score],
          text: t.a && t.score === 1 ? L2("Muy floja", "Very weak") : SCORES()[t.score],
        }),
        t.good ? h("p", { text: t.good }) : null,
        t.better ? h("p", {}, h("b", { text: L2("A mejorar: ", "To improve: ") }), t.better) : null,
        t.example
          ? h(
              "details",
              { class: "adv" },
              h("summary", { text: L2("Ver una respuesta mejor", "See a better answer") }),
              h("p", { style: "margin-top:6px", text: t.example }),
            )
          : null,
      ),
    );
  return out;
}
function mockCard(m) {
  const n = m.turns.length,
    box = h("div", { class: "mk" }),
    back = h(
      "button",
      {
        class: "btn small",
        style: "margin-left:auto",
        disabled: !!state.mkBusy,
        onclick: () => {
          state.mock = null;
          renderPrep(true);
        },
      },
      m.end ? L2("Cerrar", "Close") : L2("Seguir luego", "Continue later"),
    );
  if (m.end)
    box.append(
      h(
        "div",
        { class: "mk-end" },
        h("div", { class: "pscore " + (m.end.score >= 70 ? "" : m.end.score >= 50 ? "mid" : "low"), text: String(m.end.score) }),
        h(
          "div",
          {},
          h("div", { text: m.end.summary }),
          h(
            "div",
            { class: "pcols" },
            h(
              "div",
              { class: "ok" },
              h("div", { class: "label", text: L2("Lo que haces bien", "What you do well") }),
              h("ul", {}, ...m.end.strengths.map(x => h("li", { text: x }))),
            ),
            h(
              "div",
              { class: "ko" },
              h("div", { class: "label", text: L2("Lo que puedes mejorar", "What you can improve") }),
              h("ul", {}, ...m.end.improve.map(x => h("li", { text: x }))),
            ),
          ),
        ),
      ),
    );
  m.turns.forEach((t, i) => box.append(...mockTurn(t, i)));
  if (!m.end) {
    const ta = h("textarea", {
      id: "mk-a",
      placeholder: L2("Contesta como lo dirías en voz alta…", "Answer the way you would say it…"),
      "aria-label": L2("Tu respuesta", "Your answer"),
      disabled: !!state.mkBusy,
    });
    ta.value = state.mkDraft || "";
    ta.oninput = () => {
      state.mkDraft = ta.value;
    };
    const send = answer => mockDo(() => practice("answer", { id: m.id, answer })),
      go = () =>
        ta.value.trim()
          ? send(ta.value)
          : toast(L2("Escribe tu respuesta o pulsa «No lo sé»", "Write your answer or press “I do not know”"));
    ta.onkeydown = e => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) {
        e.preventDefault();
        go();
      }
    };
    box.append(
      h(
        "div",
        { class: "mk-t" },
        ta,
        state.mkBusy
          ? waiting(
              L2(
                "Claude está leyendo tu respuesta. Suele tardar menos de medio minuto.",
                "Claude is reading your answer. It usually takes less than half a minute.",
              ),
            )
          : h(
              "div",
              { class: "row" },
              h("button", { class: "btn primary", onclick: go }, L2("Responder", "Answer")),
              h("button", { class: "btn", onclick: () => send("") }, L2("No lo sé", "I do not know")),
            ),
      ),
    );
  }
  return h(
    "div",
    { class: "card" },
    h(
      "h2",
      {},
      h("span", { text: [m.role, m.company].filter(Boolean).join(" · ") }),
      h("span", { class: "count", text: m.end ? MOCK_KIND()[m.kind] : L2(`Pregunta ${n} de ${m.total}`, `Question ${n} of ${m.total}`) }),
      back,
    ),
    box,
  );
}
function mockForm() {
  const next = upcoming().find(e => isTimed(e) && MEET.includes(e.kind) && appOf(e)),
    F = (state.mkForm = { kind: "mixed", total: "6", lang: "", role: "", ...state.mkForm });
  F.app ??= next?.appKey;
  const apps = [...state.apps.values()]
    .filter(a => ["interview", "offer", "applied", "drafted"].includes(a.status))
    .sort(
      (x, y) =>
        (y.key === next?.appKey) - (x.key === next?.appKey) ||
        (y.status === "interview") - (x.status === "interview") ||
        String(x.company).localeCompare(String(y.company)),
    );
  if (!apps.some(a => a.key === F.app)) F.app = apps[0]?.key || "";
  const sel = (id, opts, redraw) =>
      h(
        "select",
        {
          id: "mk-" + id,
          onchange: e => {
            F[id] = e.target.value;
            if (redraw) renderPrep(true);
          },
        },
        ...opts.map(([v, t]) => h("option", { value: v, selected: v === F[id] }, t)),
      ),
    f = (id, t, el, c = "") => h("div", { class: "field " + c }, h("label", { class: "label", for: "mk-" + id }, t), el);
  const role = h("input", {
    type: "text",
    id: "mk-role",
    placeholder: L2("p. ej. Recepcionista en un hotel", "e.g. Hotel receptionist"),
    oninput: e => {
      F.role = e.target.value;
    },
  });
  role.value = F.role;
  const start = () =>
    F.app || F.role.trim()
      ? mockDo(async () => {
          state.mock = (await practice("mock", { appKey: F.app, role: F.role, kind: F.kind, total: F.total, lang: F.lang })).id;
        })
      : toast(L2("Escribe el puesto", "Write the job"));
  return h(
    "div",
    { class: "card" },
    h("h2", {}, L2("Simulacro de entrevista", "Practice interview")),
    h("div", {
      text: L2(
        "Claude hace de entrevistador con la oferta y tu perfil. Contestas por escrito y te corrige cada respuesta.",
        "Claude plays the interviewer, with the posting and your profile. You answer in writing and get every answer corrected.",
      ),
    }),
    next && next.appKey === F.app
      ? h("div", {
          class: "muted",
          style: "margin-top:6px",
          text: L2("Tu próxima entrevista: ", "Your next interview: ") + `${fmtDay(new Date(next.start))}, ${hm(new Date(next.start))}`,
        })
      : null,
    !state.feat?.claude
      ? h("div", { style: "margin-top:14px" }, connectCard())
      : [
          h(
            "div",
            { class: "pr-form" },
            f(
              "app",
              L2("Candidatura", "Application"),
              sel(
                "app",
                [...apps.map(a => [a.key, `${a.company} · ${a.role}`.slice(0, 90)]), ["", L2("Otro puesto…", "Another job…")]],
                true,
              ),
              "wide",
            ),
            F.app ? null : f("role", L2("Puesto", "Job"), role, "wide"),
            f("kind", L2("Tipo", "Type"), sel("kind", Object.entries(MOCK_KIND()))),
            f(
              "total",
              L2("Preguntas", "Questions"),
              sel("total", [
                ["4", "4"],
                ["6", "6"],
                ["10", "10"],
              ]),
            ),
            f(
              "lang",
              L2("Idioma", "Language"),
              sel("lang", [
                ["", L2("El de la oferta", "The posting's")],
                ["es", "Español"],
                ["en", "English"],
              ]),
            ),
          ),
          state.mkBusy
            ? waiting(
                L2(
                  "Claude está leyendo la oferta y preparando las preguntas…",
                  "Claude is reading the posting and preparing the questions…",
                ),
              )
            : h("div", { class: "row" }, h("button", { class: "btn primary", onclick: start }, L2("Empezar", "Start"))),
        ],
  );
}
function topicRow(t) {
  const d = h(
    "details",
    { class: "tp", open: state.tOpen === t.id },
    h(
      "summary",
      {},
      h("span", {}, t.title, t.from ? h("small", { text: t.from }) : null),
      t.times > 1 ? h("span", { class: "lbl red", title: L2("Veces que ha salido", "Times it came up"), text: "×" + t.times }) : null,
    ),
    h(
      "div",
      { class: "tp-b" },
      t.why ? h("p", { class: "muted", text: t.why }) : null,
      t.tip ? h("p", { text: t.tip }) : null,
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            class: "btn small primary",
            onclick: () => write(() => practice("topic", { id: t.id, done: true }), L2("Aprendido", "Learned")),
          },
          L2("Ya lo sé", "I know it"),
        ),
        h(
          "button",
          {
            class: "btn small ai",
            onclick: () =>
              askClaude(
                L2(
                  `Explícame paso a paso «${t.title}», como para poder contarlo en una entrevista. Empieza por la idea principal y hazme una pregunta al final para ver si lo he entendido.`,
                  `Explain “${t.title}” step by step, so that I can tell it in an interview. Start with the main idea and end with a question to check I understood.`,
                ),
              ),
          },
          L2("Explícamelo", "Explain it"),
        ),
        h(
          "button",
          { class: "btn small", onclick: () => write(() => practice("topic", { id: t.id, remove: true }), T("deleted")) },
          L2("Quitar", "Remove"),
        ),
      ),
    ),
  );
  d.addEventListener("toggle", () => {
    if (d.open) state.tOpen = t.id;
    else if (state.tOpen === t.id) state.tOpen = null;
  });
  return d;
}
/* ---- their profile on LinkedIn, InfoJobs or Indeed: pasted by them, read against the jobs they go for ---- */
function adviceCard() {
  const P = state.practice || {},
    a = P.advice,
    F = (state.pfForm = { site: "linkedin", text: "", ...state.pfForm });
  const how = {
    linkedin: L2(
      "En LinkedIn: abre tu perfil, pulsa «Más» → «Guardar en PDF», abre el PDF, selecciona todo y cópialo.",
      "On LinkedIn: open your profile, press “More” → “Save to PDF”, open the PDF, select everything and copy it.",
    ),
    infojobs: L2(
      "En InfoJobs: abre «Mi CV», selecciona todo el texto y cópialo.",
      "On InfoJobs: open “My CV”, select all the text and copy it.",
    ),
    indeed: L2(
      "En Indeed: abre tu perfil, selecciona todo el texto y cópialo.",
      "On Indeed: open your profile, select all the text and copy it.",
    ),
    other: L2("Abre tu perfil, selecciona todo el texto y cópialo.", "Open your profile, select all the text and copy it."),
  };
  const sel = h(
    "select",
    {
      id: "pf-site",
      onchange: e => {
        F.site = e.target.value;
        renderPrep(true);
      },
    },
    ...[
      ["linkedin", "LinkedIn"],
      ["infojobs", "InfoJobs"],
      ["indeed", "Indeed"],
      ["other", L2("Otra web", "Another site")],
    ].map(([v, t]) => h("option", { value: v, selected: v === F.site }, t)),
  );
  const ta = h("textarea", {
    id: "pf-text",
    rows: 6,
    placeholder: L2("Pega aquí el texto de tu perfil…", "Paste the text of your profile here…"),
    "aria-label": L2("Texto de tu perfil", "Text of your profile"),
    disabled: !!state.pfBusy,
    oninput: e => {
      F.text = e.target.value;
    },
  });
  ta.value = F.text;
  const go = async () => {
    if (F.text.trim().length < 200) return toast(L2("Pega el texto completo de tu perfil.", "Paste the whole text of your profile."));
    state.pfBusy = true;
    renderPrep(true);
    try {
      await practice("profile", { site: F.site, text: F.text });
      F.text = "";
      await load();
    } catch (e) {
      toast(e.message);
    } finally {
      state.pfBusy = false;
      renderPrep(true);
    }
  };
  const result = a
    ? h(
        "div",
        { class: "pf-res", style: "margin-top:14px" },
        h("div", {
          class: "muted",
          style: "font-size:12px",
          text: `${{ linkedin: "LinkedIn", infojobs: "InfoJobs", indeed: "Indeed" }[a.site] || L2("Otra web", "Another site")} · ${fmtShort(new Date(a.at))}`,
        }),
        h("p", { text: a.summary }),
        h(
          "ol",
          { style: "padding-left:20px;display:grid;gap:10px" },
          ...a.changes.map(c =>
            h(
              "li",
              {},
              h("b", { text: c.part }),
              h("div", { style: "white-space:pre-wrap", text: c.change }),
              c.why ? h("div", { class: "muted", text: c.why }) : null,
            ),
          ),
        ),
      )
    : null;
  return h(
    "div",
    { class: "card" },
    h("h2", {}, L2("Tu perfil en las webs de empleo", "Your profile on job sites")),
    h("div", {
      text: L2(
        "Claude compara tu perfil con los puestos a los que aplicas y te dice qué cambiar para que te encuentren. Radar no entra en tu cuenta: pegas tú el texto.",
        "Claude compares your profile with the jobs you apply to and tells you what to change so recruiters find you. Radar does not sign in to your account: you paste the text.",
      ),
    }),
    !state.feat?.claude
      ? h("div", { style: "margin-top:14px" }, connectCard())
      : [
          h(
            "div",
            { class: "pr-form" },
            h("div", { class: "field" }, h("label", { class: "label", for: "pf-site" }, L2("Web", "Site")), sel),
            h("div", { class: "field wide" }, h("label", { class: "label", for: "pf-text" }, L2("Tu perfil", "Your profile")), ta),
            h("div", { class: "muted wide", style: "font-size:12px", text: how[F.site] }),
          ),
          state.pfBusy
            ? waiting(
                L2(
                  "Claude está leyendo tu perfil. Suele tardar menos de un minuto.",
                  "Claude is reading your profile. It usually takes less than a minute.",
                ),
              )
            : h(
                "div",
                { class: "row" },
                h(
                  "button",
                  { class: "btn primary", onclick: go },
                  a ? L2("Revisar otra vez", "Review again") : L2("Revisar mi perfil", "Review my profile"),
                ),
              ),
        ],
    result,
  );
}
function renderPrep(force) {
  $("#view-prep .pr-wrap").classList.toggle("ip-on", !!state.prepOpen && state.loaded && state.apps.has(state.prepOpen));
  if (state.prepOpen && state.loaded && ipRender()) return;
  ip.wrap = null;
  const now = document.activeElement;
  if (!force && now && $("#view-prep").contains(now) && /^(INPUT|TEXTAREA|SELECT)$/.test(now.tagName)) return; // someone is writing
  const P = state.practice || { topics: [], mocks: [] },
    m = P.mocks.find(x => x.id === state.mock),
    main = $("#pr-main"),
    old = toReview(21),
    past = [...P.mocks].reverse().filter(x => x !== m);
  if (!state.loaded) {
    main.replaceChildren(h("div", { class: "empty", text: T("loading") }));
    return;
  }
  main.replaceChildren(
    ...[
      m ? null : interviewsCard(),
      m ? mockCard(m) : mockForm(),
      m ? null : adviceCard(),
      !m && old.length
        ? h(
            "div",
            { class: "card" },
            h("h2", {}, L2("¿Qué tal fueron?", "How did they go?"), h("span", { class: "count", text: String(old.length) })),
            h(
              "div",
              { class: "pr-rows" },
              ...old.map(e =>
                h(
                  "div",
                  { class: "pr-row" },
                  h("div", {}, h("b", { text: evLabel(e) }), h("span", { class: "muted", text: fmtShort(new Date(e.start)) })),
                  h("button", { class: "btn small", onclick: () => openReview(e) }, L2("Repasar", "Review")),
                  h("button", { class: "btn small", onclick: () => skipReview(e) }, L2("Omitir", "Skip")),
                ),
              ),
            ),
          )
        : null,
      !m && past.length
        ? h(
            "div",
            { class: "card" },
            h("h2", {}, L2("Simulacros anteriores", "Earlier practice")),
            h(
              "div",
              { class: "pr-rows" },
              ...past.slice(0, 12).map(x =>
                h(
                  "div",
                  { class: "pr-row" },
                  h(
                    "div",
                    {},
                    h("b", { text: [x.role, x.company].filter(Boolean).join(" · ") }),
                    h("span", {
                      class: "muted",
                      text:
                        `${fmtShort(new Date(x.at))} · ${MOCK_KIND()[x.kind]} · ` +
                        (x.end
                          ? `${x.end.score}/100`
                          : L2(`pregunta ${x.turns.length} de ${x.total}`, `question ${x.turns.length} of ${x.total}`)),
                    }),
                  ),
                  h(
                    "button",
                    {
                      class: "btn small" + (x.end ? "" : " primary"),
                      onclick: () => {
                        state.mock = x.id;
                        state.mkDraft = "";
                        renderPrep(true);
                        scrollTo({ top: 0 });
                      },
                    },
                    x.end ? L2("Ver", "See") : L2("Seguir", "Continue"),
                  ),
                  h(
                    "button",
                    {
                      class: "btn small",
                      onclick: () => write(() => api("/api/practice/mock/" + encodeURIComponent(x.id), { method: "DELETE" }), T("deleted")),
                    },
                    L2("Borrar", "Delete"),
                  ),
                ),
              ),
            ),
          )
        : null,
    ].filter(Boolean),
  );
  const todo = openTopics().sort((a, b) => b.times - a.times || String(b.at).localeCompare(String(a.at))),
    known = P.topics.filter(t => t.done),
    add = h("input", {
      type: "text",
      id: "tp-new",
      placeholder: L2("Añadir un tema…", "Add a topic…"),
      "aria-label": L2("Añadir un tema", "Add a topic"),
    });
  $("#pr-side").replaceChildren(
    h(
      "div",
      { class: "card" },
      h("h2", {}, L2("Para estudiar", "To study"), h("span", { class: "count", text: todo.length ? String(todo.length) : "" })),
      h(
        "div",
        { class: "pr-rows" },
        ...(todo.length
          ? todo.map(topicRow)
          : [
              h("div", {
                class: "empty",
                style: "padding:14px 16px",
                text: L2(
                  "Aquí aparece lo que se te resista en las entrevistas y en los simulacros.",
                  "What gives you trouble in interviews and practice appears here.",
                ),
              }),
            ]),
        h(
          "form",
          {
            class: "tp-add",
            onsubmit: e => {
              e.preventDefault();
              const title = add.value.trim();
              if (title) {
                add.blur();
                write(() => practice("topic", { title }), T("saved"));
              }
            },
          },
          add,
          h("button", { class: "btn", type: "submit" }, L2("Añadir", "Add")),
        ),
        known.length
          ? h(
              "details",
              { class: "tp" },
              h("summary", {}, h("span", { class: "muted", text: L2(`Ya aprendidos (${known.length})`, `Learned (${known.length})`) })),
              ...known.map(t =>
                h(
                  "div",
                  { class: "pr-row" },
                  h("div", { text: t.title }),
                  h(
                    "button",
                    { class: "btn small", onclick: () => write(() => practice("topic", { id: t.id, done: false }), T("saved")) },
                    L2("Volver a estudiar", "Study again"),
                  ),
                ),
              ),
            )
          : null,
      ),
    ),
  );
}

/* ---- one real interview: the prep sheet Claude researched, the documents sent, and a private study chat ---- */
const ip = { open: new Set(), wrap: null, sheet: null, chat: null, key: null, busy: false, ctl: null, live: null, draft: {}, err: null }; // what stays between redraws
const prepOf = k => state.preps?.[k] || null;
/** Interviews worth preparing: the ones coming (also without a date yet), then applications in the interview stage. */
function interviewsToPrep() {
  const evs = eventsList()
    .filter(
      e =>
        !e.virtual &&
        MEET.includes(e.kind) &&
        appOf(e) &&
        e.status !== "cancelled" &&
        e.status !== "done" &&
        (e.status === "pending" || !(e.start || e.date) || (evEnd(e)?.getTime() ?? 0) > Date.now() - 3 * 36e5),
    )
    .sort((a, b) => (evStart(a)?.getTime() ?? 9e15) - (evStart(b)?.getTime() ?? 9e15));
  const seen = new Set(),
    out = [];
  for (const e of evs)
    if (!seen.has(e.appKey)) {
      seen.add(e.appKey);
      out.push({ key: e.appKey, ev: e });
    }
  for (const a of state.apps.values())
    if (a.status === "interview" && !seen.has(a.key)) {
      seen.add(a.key);
      out.push({ key: a.key, ev: null });
    }
  for (const k of Object.keys(state.preps || {}))
    if (!seen.has(k) && state.apps.has(k) && OPEN_ST.includes(state.apps.get(k).status)) {
      seen.add(k);
      out.push({ key: k, ev: null });
    }
  return out;
}
const whenLine = e =>
  !e
    ? L2("Sin fecha en el calendario", "No date in the calendar")
    : !evStart(e) || e.status === "pending"
      ? L2("Fecha por fijar", "Date to be set")
      : `${fmtDay(evStart(e))}${isTimed(e) ? ", " + hm(evStart(e)) : ""} · ${relTime(evStart(e))}`;
function openPrep(key) {
  state.prepOpen = key;
  state.mock = null;
  setView("prep");
  renderPrep(true);
  scrollTo({ top: 0 });
}
function closePrep() {
  state.prepOpen = null;
  ip.wrap = null;
  renderPrep(true);
}
/** The list at the top of the preparation page. */
function interviewsCard() {
  const list = interviewsToPrep();
  const st = p =>
    !p
      ? null
      : p.status === "working"
        ? h("span", { class: "lbl blue", text: L2("Preparando…", "Preparing…") })
        : p.sheet
          ? h("span", { class: "lbl green", text: L2("Ficha lista", "Sheet ready") })
          : p.status === "error"
            ? h("span", { class: "lbl red", text: L2("Falló", "Failed") })
            : null;
  return h(
    "div",
    { class: "card ip-list" },
    h("h2", {}, L2("Tus entrevistas", "Your interviews"), list.length ? h("span", { class: "count", text: String(list.length) }) : null),
    h("div", {
      class: "muted",
      style: "margin:-4px 0 10px",
      text: L2(
        "Para cada una, Claude investiga la empresa, el puesto y a quien te entrevista, te dice qué pueden preguntarte y te acompaña a estudiar.",
        "For each one, Claude researches the company, the job and who interviews you, tells you what they may ask and helps you study.",
      ),
    }),
    list.length
      ? h(
          "div",
          { class: "pr-rows" },
          ...list.map(({ key, ev }) => {
            const a = state.apps.get(key),
              p = prepOf(key);
            return h(
              "div",
              { class: "pr-row" },
              h(
                "div",
                {},
                h("b", { text: `${a.company} · ${a.role}` }),
                h("span", { class: "muted", text: whenLine(ev) + (ev?.with ? ` · ${ev.with}` : "") }),
              ),
              st(p),
              h(
                "button",
                { class: "btn small" + (p?.sheet ? "" : " primary"), onclick: () => openPrep(key) },
                p?.sheet || p?.status === "working" ? L2("Abrir", "Open") : L2("Preparar", "Prepare"),
              ),
            );
          }),
        )
      : h("div", {
          class: "empty",
          style: "padding:10px 0",
          text: L2(
            "Cuando tengas una entrevista en el calendario aparecerá aquí.",
            "When you have an interview in the calendar it shows here.",
          ),
        }),
  );
}
/* the sheet */
const LEVEL = () => ({
  strong: [L2("Lo tienes", "You have it"), "green"],
  partial: [L2("En parte", "Partly"), "blue"],
  gap: [L2("Te falta", "Missing"), "red"],
});
const QKIND = () => ({
  technical: L2("Técnica", "Technical"),
  experience: L2("Experiencia", "Experience"),
  behavioral: L2("Situación", "Behavioral"),
  motivation: L2("Motivación", "Motivation"),
  company: L2("Empresa", "Company"),
});
/** A section that remembers whether it was open. */
function ipSec(id, title, count, ...body) {
  const d = h(
    "details",
    { class: "card ip-sec", open: ip.open.has(id) || (!ip.open.has("~" + id) && ["sum", "q", "cv"].includes(id)) },
    h("summary", {}, h("h2", {}, title, count ? h("span", { class: "count", text: String(count) }) : null)),
    h("div", { class: "ip-b" }, ...body),
  );
  d.addEventListener("toggle", () => {
    ip.open.delete(d.open ? "~" + id : id);
    ip.open.add(d.open ? id : "~" + id);
  });
  return d;
}
const studyBtn = (t, ask) => h("button", { class: "btn small ai", onclick: () => ipAsk(ask) }, ic("chat"), t);
function ipSheet(p, a, ev) {
  const s = p.sheet,
    out = [];
  const docs = h(
    "div",
    { class: "ip-docs" },
    a.cvPdf
      ? h(
          "a",
          { class: "btn", href: `/api/file?path=${encodeURIComponent(a.cvPdf)}` },
          ic("doc"),
          L2("El CV que enviaste", "The CV you sent"),
        )
      : h("span", { class: "muted", text: L2("No encuentro el CV que enviaste.", "The CV you sent was not found.") }),
    a.coverPdf ? h("a", { class: "btn", href: `/api/file?path=${encodeURIComponent(a.coverPdf)}` }, L2("La carta", "The letter")) : null,
    a.posting
      ? h(
          "a",
          { class: "btn", href: `/api/file?path=${encodeURIComponent(a.posting)}`, target: "_blank", rel: "noopener" },
          L2("La oferta (guardada)", "The posting (kept)"),
        )
      : a.source && /^https:/.test(a.source)
        ? h("a", { class: "btn", href: a.source }, L2("La oferta", "The posting"))
        : null,
    h(
      "button",
      {
        class: "btn",
        onclick: () => {
          state.prepOpen = null;
          ip.wrap = null;
          newMock(a.key);
        },
      },
      L2("Simulacro de esta entrevista", "Practice this interview"),
    ),
  );
  const busy = p.status === "working",
    mins = busy ? Math.max(0, Math.round((Date.now() - new Date(p.startedAt)) / 60000)) : 0;
  out.push(
    h(
      "div",
      { class: "card ip-head" },
      h("button", { class: "lnk", onclick: closePrep }, "← " + L2("Todas tus entrevistas", "All your interviews")),
      h("div", { class: "ip-title", role: "heading", "aria-level": "2" }, h("span", { text: a.company }), h("small", { text: a.role })),
      h(
        "div",
        { class: "ip-when" },
        h("b", { text: whenLine(ev) }),
        ev?.with ? h("span", { text: L2("con ", "with ") + ev.with }) : null,
        ev?.where ? h("span", { text: ev.where }) : null,
      ),
      docs,
      busy
        ? h(
            "div",
            { class: "ip-busy", role: "status" },
            h("span", { class: "thinking" }, h("i"), h("i"), h("i")),
            h(
              "div",
              {},
              h("b", { text: L2("Claude está investigando…", "Claude is researching…") }),
              h("div", {
                class: "muted",
                text: L2(
                  `La empresa, el puesto, cómo suelen ser sus entrevistas y quién te entrevista. Suele tardar entre 2 y 6 minutos${mins ? ` (lleva ${mins} min)` : ""}. Puedes seguir usando Radar.`,
                  `The company, the job, how their interviews usually go and who interviews you. It usually takes 2 to 6 minutes${mins ? ` (${mins} min so far)` : ""}. You can keep using Radar.`,
                ),
              }),
            ),
          )
        : p.status === "error"
          ? h(
              "div",
              { class: "ip-err", role: "alert" },
              h("div", { text: L2("No se pudo preparar: ", "Could not prepare: ") + say(p.error || "") }),
              h("button", { class: "btn small primary", onclick: () => ipStart(a.key) }, L2("Volver a intentarlo", "Try again")),
            )
          : !s
            ? h(
                "div",
                { class: "ip-start" },
                !state.feat?.claude
                  ? connectCard()
                  : [
                      h("p", {
                        text: L2(
                          "Claude lee la oferta y el CV que enviaste, busca en internet la empresa, cómo suelen ser sus entrevistas y quién te entrevista, y te prepara una ficha. Después puedes estudiar con él cada punto.",
                          "Claude reads the posting and the CV you sent, looks up the company, how its interviews usually go and who interviews you, and prepares a sheet. Then you can study every point with it.",
                        ),
                      }),
                      h(
                        "button",
                        { class: "btn primary", onclick: () => ipStart(a.key) },
                        L2("Preparar con Claude", "Prepare with Claude"),
                      ),
                    ],
              )
            : null,
    ),
  );
  if (!s) return out;
  out.push(
    ipSec(
      "sum",
      L2("En resumen", "In short"),
      0,
      h("p", { class: "ip-lead", text: s.summary }),
      s.stage ? h("p", {}, h("b", { text: L2("Qué entrevista será: ", "What it will be: ") }), s.stage) : null,
      h(
        "div",
        { class: "muted ip-meta" },
        L2("Preparada ", "Prepared ") + fmtShort(new Date(p.at || p.startedAt)) + " · ",
        h(
          "button",
          {
            class: "lnk",
            onclick: () =>
              confirm(
                L2(
                  "Claude volverá a investigar y hará una ficha nueva. ¿Seguir?",
                  "Claude will research again and make a new sheet. Go on?",
                ),
              ) && ipStart(a.key),
          },
          L2("Volver a investigar", "Research again"),
        ),
      ),
    ),
  );
  const c = s.company || {};
  out.push(
    ipSec(
      "co",
      L2("La empresa", "The company"),
      0,
      c.about ? h("p", { text: c.about }) : null,
      c.facts?.length ? h("ul", {}, ...c.facts.map(x => h("li", { text: x }))) : null,
      c.news?.length
        ? [h("div", { class: "label", text: L2("Novedades", "News") }), h("ul", {}, ...c.news.map(x => h("li", { text: x })))]
        : null,
      c.culture ? [h("div", { class: "label", text: L2("Cómo trabajan", "How they work") }), h("p", { text: c.culture })] : null,
    ),
  );
  const iv = s.interviewer || {};
  if (iv.name || iv.about)
    out.push(
      ipSec(
        "who",
        L2("Quién te entrevista", "Who interviews you"),
        0,
        h(
          "p",
          {},
          h("b", { text: iv.name || L2("Sin confirmar", "Not confirmed") }),
          iv.found ? null : h("span", { class: "lbl", style: "margin-left:8px", text: L2("sin confirmar", "not confirmed") }),
        ),
        iv.about ? h("p", { text: iv.about }) : null,
        iv.angle ? [h("div", { class: "label", text: L2("Cómo enfocarlo", "How to approach it") }), h("p", { text: iv.angle })] : null,
      ),
    );
  if (s.process?.length)
    out.push(
      ipSec("proc", L2("Cómo suele ser", "What to expect"), 0, h("ol", { class: "ip-steps" }, ...s.process.map(x => h("li", { text: x })))),
    );
  if (s.match?.length)
    out.push(
      ipSec(
        "fit",
        L2("El puesto y tú", "The job and you"),
        s.match.length,
        h(
          "div",
          { class: "ip-fit" },
          ...s.match.map(m => {
            const [t, c] = LEVEL()[m.level] || LEVEL().partial;
            return h(
              "div",
              { class: "ip-fit-r" },
              h("div", {}, h("b", { text: m.need }), h("div", { class: "muted", text: m.you })),
              h("span", { class: "lbl " + c, text: t }),
              m.level !== "strong"
                ? studyBtn(
                    L2("Prepararlo", "Prepare it"),
                    L2(
                      `La oferta pide «${m.need}» y ahí voy justo. ¿Qué debería saber como mínimo y cómo lo cuento con honestidad en la entrevista?`,
                      `The posting asks for “${m.need}” and I am short there. What should I know at least, and how do I talk about it honestly in the interview?`,
                    ),
                  )
                : null,
            );
          }),
        ),
      ),
    );
  if (s.questions?.length)
    out.push(
      ipSec(
        "q",
        L2("Lo que pueden preguntarte", "What they may ask"),
        s.questions.length,
        h(
          "div",
          { class: "ip-qs" },
          ...s.questions.map((q, i) => {
            const d = h(
              "details",
              { class: "ip-q", open: ip.open.has("q" + i) },
              h(
                "summary",
                {},
                h("span", { class: "ip-n", text: String(i + 1) }),
                h("span", { class: "ip-qt", text: q.q }),
                h("span", { class: "lbl", text: QKIND()[q.kind] || q.kind }),
              ),
              h(
                "div",
                { class: "ip-qb" },
                q.why ? h("p", { class: "muted", text: q.why }) : null,
                h("p", {}, h("b", { text: L2("Cómo responder: ", "How to answer: ") }), q.how),
                h(
                  "div",
                  { class: "row" },
                  studyBtn(
                    L2("Practicarla", "Practise it"),
                    L2(
                      `Hazme esta pregunta como lo haría el entrevistador, espera mi respuesta y corrígeme: «${q.q}»`,
                      `Ask me this question as the interviewer would, wait for my answer and correct me: “${q.q}”`,
                    ),
                  ),
                  h(
                    "button",
                    {
                      class: "btn small",
                      onclick: () =>
                        ipAsk(
                          L2(
                            `Para responder bien a «${q.q}», ¿qué tengo que saber? Explícamelo paso a paso.`,
                            `To answer “${q.q}” well, what do I need to know? Explain it step by step.`,
                          ),
                        ),
                    },
                    L2("Qué tengo que saber", "What I need to know"),
                  ),
                ),
              ),
            );
            d.addEventListener("toggle", () => {
              d.open ? ip.open.add("q" + i) : ip.open.delete("q" + i);
            });
            return d;
          }),
        ),
      ),
    );
  if (s.cvTerms?.length)
    out.push(
      ipSec(
        "cv",
        L2("De tu CV pueden preguntarte", "From your CV they may ask"),
        s.cvTerms.length,
        h("div", {
          class: "muted",
          style: "margin-bottom:8px",
          text: L2(
            "Lo que pusiste en el CV que enviaste y que deberías poder explicar en voz alta.",
            "What you wrote in the CV you sent and should be able to explain out loud.",
          ),
        }),
        h(
          "div",
          { class: "ip-qs" },
          ...s.cvTerms.map((t, i) => {
            const known = openTopics().some(x => norm(x.title) === norm(t.term));
            const d = h(
              "details",
              { class: "ip-q", open: ip.open.has("t" + i) },
              h(
                "summary",
                {},
                h("span", { class: "ip-qt", text: t.term }),
                known ? h("span", { class: "lbl red", text: L2("en tus temas", "in your topics") }) : null,
              ),
              h(
                "div",
                { class: "ip-qb" },
                h("p", { text: t.explain }),
                t.say ? h("blockquote", { class: "ip-say" }, h("b", { text: L2("Cómo decirlo: ", "How to say it: ") }), t.say) : null,
                h(
                  "div",
                  { class: "row" },
                  studyBtn(
                    L2("Estudiarlo con Claude", "Study it with Claude"),
                    L2(
                      `Explícame «${t.term}» paso a paso, para poder explicarlo en la entrevista. Lo tengo en el CV que envié.`,
                      `Explain “${t.term}” step by step so I can explain it in the interview. It is in the CV I sent.`,
                    ),
                  ),
                  known
                    ? null
                    : h(
                        "button",
                        {
                          class: "btn small",
                          onclick: () =>
                            write(
                              () =>
                                practice("topic", {
                                  title: t.term,
                                  tip: t.explain,
                                  why: L2("En el CV que enviaste a ", "In the CV you sent to ") + a.company,
                                  from: a.company,
                                }),
                              L2("Añadido a tus temas", "Added to your topics"),
                            ),
                        },
                        L2("A mis temas", "To my topics"),
                      ),
                ),
              ),
            );
            d.addEventListener("toggle", () => {
              d.open ? ip.open.add("t" + i) : ip.open.delete("t" + i);
            });
            return d;
          }),
        ),
      ),
    );
  if (s.ask?.length)
    out.push(
      ipSec(
        "ask",
        L2("Preguntas para hacerles", "Questions to ask them"),
        s.ask.length,
        h("ul", {}, ...s.ask.map(x => h("li", { text: x }))),
      ),
    );
  if (s.checklist?.length)
    out.push(
      ipSec(
        "chk",
        L2("Antes de empezar", "Before it starts"),
        s.checklist.length,
        h(
          "div",
          { class: "ip-check" },
          ...s.checklist.map((x, i) => {
            const id = `ipc-${i}`,
              cb = h("input", { type: "checkbox", id, checked: (p.checked || []).includes(i) });
            cb.onchange = () => api("/api/prep/tick", posts({ appKey: a.key, i, done: cb.checked })).catch(e => toast(e.message));
            return h("label", { for: id }, cb, h("span", { text: x }));
          }),
        ),
      ),
    );
  if (s.sources?.length)
    out.push(
      ipSec(
        "src",
        L2("Fuentes", "Sources"),
        s.sources.length,
        h("ul", { class: "ip-src" }, ...s.sources.map(x => h("li", {}, h("a", { href: x.url, title: x.url, text: x.title || x.url })))),
      ),
    );
  return out;
}
async function ipStart(key) {
  try {
    await api("/api/prep/start", posts({ appKey: key, eventId: interviewsToPrep().find(x => x.key === key)?.ev?.id || null }));
    await load();
    renderPrep(true);
  } catch (e) {
    toast(e.message);
  }
}
function ipRender() {
  const key = state.prepOpen,
    a = state.apps.get(key),
    main = $("#pr-main");
  if (!a) {
    state.prepOpen = null;
    return false;
  }
  const p = prepOf(key) || { appKey: key, status: "none", chat: { turns: [] }, checked: [] },
    ev = interviewsToPrep().find(x => x.key === key)?.ev || null;
  if (!ip.wrap || ip.key !== key || !main.contains(ip.wrap)) {
    ip.key = key;
    ip.sheet = h("div", { class: "ip-sheet" });
    ip.chat = ipChatBox();
    ip.wrap = h("div", { class: "ip" }, ip.sheet, ip.chat);
    main.replaceChildren(ip.wrap);
  }
  const keep = ip.sheet.contains(document.activeElement);
  if (keep) return true; // a checkbox or a button in use: next time
  ip.sheet.replaceChildren(...ipSheet(p, a, ev));
  ipPaint();
  return true;
}
/* the study chat: kept on the server with the sheet, one per interview */
/** Radar's "save as a topic" block, and the text without it. */
function topicBlocks(text) {
  const topics = [];
  const clean = String(text).replace(/```topic\s*\n([\s\S]*?)```/g, (_, b) => {
    try {
      const t = JSON.parse(b.trim());
      if (t?.title) topics.push(t);
    } catch {}
    return "";
  });
  return { clean: clean.trim(), topics };
}
function ipChatBox() {
  const msgs = h("div", { class: "ip-msgs", role: "log", "aria-live": "polite" }),
    quick = h("div", { class: "ip-quick" });
  const ta = h("textarea", {
    rows: 2,
    placeholder: L2(
      "Pregunta lo que quieras: un concepto, una duda, «hazme una pregunta»…",
      "Ask anything: a concept, a doubt, “ask me a question”…",
    ),
    "aria-label": L2("Tu mensaje", "Your message"),
  });
  ta.value = ip.draft[state.prepOpen] || "";
  ta.oninput = () => {
    ip.draft[ip.key] = ta.value;
  };
  ta.onkeydown = e => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      go();
    }
  };
  const go = () => {
    const t = ta.value.trim();
    if (t) {
      ta.value = "";
      ip.draft[ip.key] = "";
      ipAsk(t);
    }
  };
  const send = h("button", { class: "btn primary", onclick: go }, L2("Enviar", "Send")),
    stop = h("button", { class: "btn", hidden: true, onclick: () => ip.ctl?.abort() }, L2("Parar", "Stop"));
  const box = h(
    "aside",
    { class: "card ip-chat", "aria-label": L2("Estudiar con Claude", "Study with Claude") },
    h(
      "div",
      { class: "ip-ch" },
      h(
        "div",
        {},
        h("h2", {}, ic("chat"), L2("Estudia con Claude", "Study with Claude")),
        h("div", {
          class: "muted",
          text: L2(
            "Solo tuya y de esta entrevista. Conoce la ficha y tu CV.",
            "Yours only, for this interview. It knows the sheet and your CV.",
          ),
        }),
      ),
      h(
        "button",
        {
          class: "btn small",
          title: L2("Empezar una conversación nueva", "Start a new conversation"),
          onclick: async () => {
            if (ip.busy || !confirm(L2("¿Borrar esta conversación y empezar de nuevo?", "Delete this conversation and start again?")))
              return;
            await api("/api/prep/chat/clear", posts({ appKey: ip.key })).catch(e => toast(e.message));
            await load();
            ipPaint();
          },
        },
        L2("Nueva", "New"),
      ),
    ),
    msgs,
    quick,
    h(
      "div",
      { class: "ip-form" },
      ta,
      h(
        "div",
        { class: "row" },
        h("span", {
          class: "muted",
          style: "font-size:12px;margin-right:auto",
          text: L2("Intro para enviar · Mayús+Intro, otra línea", "Enter to send · Shift+Enter, new line"),
        }),
        stop,
        send,
      ),
    ),
  );
  box._ = { msgs, quick, ta, send, stop };
  return box;
}
function ipTurn(t, last) {
  if (t.role === "user") return h("div", { class: "msg user" }, ...hidden(redact(t.text)));
  const { clean, topics } = topicBlocks(t.text),
    m = h("div", { class: "msg bot ip-md" });
  m.innerHTML = md(clean);
  for (const tp of topics) {
    const known = openTopics().some(x => norm(x.title) === norm(tp.title));
    m.append(
      h(
        "div",
        { class: "ip-topic" },
        h("span", {
          text: known
            ? L2(`«${tp.title}» ya está en tus temas`, `“${tp.title}” is in your topics`)
            : L2(`¿Guardar «${tp.title}» en tus temas para repasarlo?`, `Save “${tp.title}” in your topics to review it?`),
        }),
        known
          ? null
          : h(
              "button",
              {
                class: "btn small",
                onclick: e => {
                  e.currentTarget.disabled = true;
                  write(
                    () =>
                      practice("topic", {
                        title: tp.title,
                        tip: tp.tip || "",
                        why: L2("Lo estudiaste para ", "You studied it for ") + (state.apps.get(ip.key)?.company || ""),
                        from: state.apps.get(ip.key)?.company || "",
                      }),
                    L2("Guardado en tus temas", "Saved in your topics"),
                  );
                },
              },
              L2("Guardar", "Save"),
            ),
      ),
    );
  }
  return m;
}
function ipPaint() {
  if (!ip.chat) return;
  const { msgs, quick, send, stop, ta } = ip.chat._,
    p = prepOf(ip.key),
    s = p?.sheet,
    turns = p?.chat?.turns || [];
  const kids = turns.map((t, i) => ipTurn(t, i === turns.length - 1));
  if (!turns.length && !ip.live)
    kids.push(
      h(
        "div",
        { class: "ip-hello" },
        h("p", {}, h("b", { text: L2("Aquí estudias a tu ritmo.", "Study here at your own pace.") })),
        h("p", {
          class: "muted",
          text: L2(
            "Pídeme que te explique cualquier cosa de la ficha o de tu CV, que te haga preguntas como el entrevistador o que te corrija una respuesta. Te explico paso a paso, con un ejemplo y cómo decirlo en la entrevista.",
            "Ask me to explain anything in the sheet or your CV, to ask you questions as the interviewer would, or to correct an answer. I explain step by step, with an example and how to say it in the interview.",
          ),
        }),
      ),
    );
  if (ip.live) kids.push(...ip.live);
  if (ip.err) kids.push(h("div", { class: "msg bot ip-errm", role: "alert", text: ip.err }));
  const shown = `${ip.key}|${turns.length}|${!!ip.live}|${!!ip.err}`,
    keep = ip.shown === shown && !ip.toTop,
    was = msgs.scrollTop;
  ip.shown = shown;
  msgs.replaceChildren(...kids);
  const starters = !s
    ? []
    : turns.length
      ? [
          L2("Explícamelo más simple", "Explain it more simply"),
          L2("Ponme otro ejemplo", "Give me another example"),
          L2("Hazme una pregunta sobre esto", "Ask me a question about this"),
          L2("¿Cómo lo digo en la entrevista?", "How do I say it in the interview?"),
        ]
      : [
          L2("¿Qué es lo más importante que debo dominar para esta entrevista?", "What matters most to master for this interview?"),
          L2(
            "Hazme una entrevista de práctica: una pregunta cada vez y me corriges",
            "Give me a practice interview: one question at a time, and correct me",
          ),
          ...(s.cvTerms || []).slice(0, 2).map(t => L2(`Explícame «${t.term}» paso a paso`, `Explain “${t.term}” step by step`)),
          ...(s.match || [])
            .filter(m => m.level === "gap")
            .slice(0, 1)
            .map(m => L2(`¿Cómo explico que me falta «${m.need}»?`, `How do I explain that I lack “${m.need}”?`)),
        ];
  quick.replaceChildren(...(ip.busy ? [] : starters.map(q => h("button", { type: "button", onclick: () => ipAsk(q) }, q))));
  send.hidden = ip.busy;
  stop.hidden = !ip.busy;
  ta.disabled = !p;
  // to study, an answer is read from its start: the question stays at the top and the answer grows below it
  const asked = [...msgs.querySelectorAll(".msg.user")].pop();
  msgs.scrollTop = keep ? was : asked && (ip.live || ip.toTop) ? asked.offsetTop - msgs.offsetTop - 8 : msgs.scrollHeight;
  ip.toTop = false;
}
/** Reads an AG-UI stream (see src/assistant.ts): calls `on.text` with everything said so far. */
async function aguiStream(url, body, signal, on) {
  let acc = "",
    final = null,
    err = null;
  try {
    const r = await fetch(url, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-radar": "1" },
      body: JSON.stringify(body),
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
        if (ev.type === "TEXT_MESSAGE_START") {
          if (acc && !acc.endsWith("\n")) acc += "\n\n";
        } else if (ev.type === "TEXT_MESSAGE_CONTENT") {
          acc += ev.delta || "";
          on.text?.(acc);
        } else if (ev.type === "TOOL_CALL_START") on.tool?.(ev.toolCallName, ev.detail);
        else if (ev.type === "RUN_FINISHED") final = ev.result?.text ?? acc;
        else if (ev.type === "RUN_ERROR") err = ev.message;
      }
    }
  } catch (e) {
    err = e.name === "AbortError" ? "stopped" : e.message;
  }
  return { text: acc, final, err };
}
async function ipAsk(text) {
  const key = ip.key || state.prepOpen;
  if (!key) return;
  if (ip.busy) return toast(L2("Claude está respondiendo, espera un momento", "Claude is answering, one moment"));
  if (!prepOf(key)) return toast(L2("Prepara primero la ficha", "Prepare the sheet first"));
  ip.busy = true;
  ip.err = null;
  ip.ctl = new AbortController();
  const bubble = h("div", { class: "msg bot ip-md" }, h("span", { class: "thinking" }, h("i"), h("i"), h("i"))),
    tools = h("div", { class: "toolline", hidden: true });
  ip.live = [h("div", { class: "msg user" }, ...hidden(redact(text))), tools, bubble];
  ipPaint();
  const stick = () => {};
  const r = await aguiStream("/api/prep/chat", { appKey: key, message: text }, ip.ctl.signal, {
    text: acc => {
      bubble.innerHTML = md(topicBlocks(acc.replace(/```topic[\s\S]*$/, "")).clean || "…");
      stick();
    },
    tool: (name, detail) => {
      tools.hidden = false;
      tools.textContent = `${(T("toolLabel") || {})[name] || name} ${String(detail || "").slice(0, 100)}`;
      stick();
    },
  });
  ip.busy = false;
  ip.live = null;
  ip.ctl = null;
  if (r.err === "stopped") ip.err = L2("Parado. Lo que no terminó no se guarda.", "Stopped. What did not finish is not kept.");
  else if (r.err) ip.err = L2("Claude no pudo responder: ", "Claude could not answer: ") + say(r.err);
  if (r.err && r.err !== "stopped") ip.draft[key] = text; // to try again
  await load();
  if (ip.chat && r.err) ip.chat._.ta.value = ip.draft[key] || "";
  ip.toTop = true;
  ipPaint();
  claudeUse?.();
}
