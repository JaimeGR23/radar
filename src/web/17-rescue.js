/* ---- rescue and learn: a dropped posting back on the list, and the criterion it shows they have now ---- */
const crit = { pending: null };
/** Back on the list; then Claude looks at what may have changed in their taste and asks before changing anything. */
async function rescueJob(j, { search = false } = {}) {
  const key = search ? j.seenKey || j.key : j.key;
  let r;
  try {
    r = await api("/api/jobs/rescue", posts({ key }));
  } catch (e) {
    toast(e.message);
    return;
  }
  if (search) j.seenStatus = "new";
  await loadJobs();
  renderJobs();
  if (search && state.hist) await runHistory();
  toast(L2("Rescatada: vuelve a tu lista", "Rescued: back on your list"), async () => {
    await api("/api/jobs/unrescue", posts({ key }));
    await loadJobs();
    renderJobs();
    if (search && state.hist) await runHistory();
  });
  if (state.feat?.claude) openCriteria({ ...j, key }, r?.was);
}
/** o (optional): {ask(note), intro, wait, title, kicker, from} to learn from something else than a rescue. */
function openCriteria(j, was, o = {}) {
  const box = h("div", { class: "crit" }),
    mine = () => state.scrape?.criteria || [];
  let think = null,
    picked = new Set(),
    done = null,
    note = "";
  const ask = () =>
    (o.ask ? o.ask(note) : api("/api/criteria/think", posts({ key: j.key, note })))
      .then(
        r => {
          think = r;
          picked = new Set(r.changes.map((_, i) => i));
        },
        e => {
          think = { error: e.message };
        },
      )
      .finally(() => {
        if (box.isConnected) paint();
      });
  const paint = () => {
    box.replaceChildren(
      ...[
        o.intro
          ? h("p", { class: "muted", text: o.intro })
          : h("p", {
              class: "muted",
              text: L2(
                `Has rescatado «${j.title}» (${j.company || "?"}). ${was?.by === "words" ? "La había dejado fuera el filtro de palabras de tus búsquedas." : was?.by === "first-look" ? "La había descartado el primer vistazo rápido." : "Claude la había descartado."} Puede que tu criterio haya cambiado desde que configuraste la búsqueda: Claude mira qué ha cambiado y te lo propone. No se cambia nada hasta que lo aceptes.`,
                `You rescued “${j.title}” (${j.company || "?"}). ${was?.by === "words" ? "Your searches' word filter had left it out." : was?.by === "first-look" ? "The quick first look had dropped it." : "Claude had dropped it."} Your criteria may have changed since you set up the search: Claude looks at what changed and proposes it. Nothing changes until you accept.`,
              ),
            }),
        !think
          ? waiting(
              o.wait || L2("Claude está mirando qué ha cambiado en tu criterio…", "Claude is looking at what changed in your criteria…"),
            )
          : think.error
            ? h("div", { class: "ins-note", style: "color:var(--bad)", text: say(think.error) })
            : h(
                "div",
                {},
                h("p", {
                  style: "font-weight:500",
                  text: think.summary || L2("No parece un cambio de criterio.", "It does not look like a change of criteria."),
                }),
                ...think.changes.map((c, i) => {
                  const cb = h("input", { type: "checkbox" });
                  cb.checked = picked.has(i);
                  cb.disabled = !!done;
                  cb.onchange = () => {
                    cb.checked ? picked.add(i) : picked.delete(i);
                    paint();
                  };
                  return h(
                    "label",
                    { class: "crit-c" },
                    cb,
                    h(
                      "div",
                      {},
                      h("div", { text: c.text || c.word }),
                      h("div", {
                        class: "muted",
                        style: "font-size:12px",
                        text: [
                          {
                            rule: L2("Tu criterio", "Your criteria"),
                            unexclude: L2(
                              `Quitar «${c.word}» de las palabras que descartan títulos`,
                              `Take “${c.word}” out of the words that leave titles out`,
                            ),
                            unplace: L2(`Quitar «${c.word}» de los lugares descartados`, `Take “${c.word}” out of the places left out`),
                            include: L2(
                              `Añadir «${c.word}» a las palabras que dejan pasar títulos`,
                              `Add “${c.word}” to the words that let titles in`,
                            ),
                          }[c.kind],
                          c.why,
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      }),
                    ),
                  );
                }),
              ),
        think && !think.error && !done
          ? (() => {
              const t = h("textarea", {
                rows: 2,
                placeholder:
                  o.placeholder ||
                  L2(
                    "Si quieres, dile a Claude qué ha cambiado (por ejemplo: «ahora me valen los puestos de CAD en España»)",
                    "If you like, tell Claude what changed (for example: “CAD jobs in Spain are fine now”)",
                  ),
              });
              t.value = note;
              t.oninput = () => {
                note = t.value;
              };
              return h(
                "div",
                { class: "field", style: "margin-top:10px" },
                t,
                h(
                  "div",
                  { class: "row", style: "margin-top:6px" },
                  h(
                    "button",
                    {
                      class: "btn",
                      onclick: () => {
                        if (!note.trim()) return t.focus();
                        think = null;
                        paint();
                        ask();
                      },
                    },
                    L2("Proponer otra vez con esto", "Propose again with this"),
                  ),
                ),
              );
            })()
          : null,
        think && !think.error && !done
          ? h(
              "div",
              { class: "row" },
              think.changes.length
                ? h(
                    "button",
                    { class: "btn primary", disabled: !picked.size, onclick: apply },
                    L2("Cambiar mi criterio", "Change my criteria"),
                  )
                : null,
              h("button", { class: "btn", onclick: closeLayer }, o.skip || L2("Solo esta oferta", "Just this posting")),
            )
          : null,
        done
          ? h(
              "div",
              {},
              h("p", {
                text: L2(
                  "Hecho. Las próximas búsquedas y revisiones usan tu nuevo criterio.",
                  "Done. Next searches and reviews use your new criteria.",
                ),
              }),
              h(
                "div",
                { class: "row" },
                h(
                  "button",
                  {
                    class: "btn primary",
                    onclick: async () => {
                      try {
                        const t = await api("/api/triage", posts({ scope: "all" }));
                        state.scrape = { ...(state.scrape || {}), triage: t };
                        closeLayer();
                        setView("jobs");
                        renderScrapeCard();
                        pollScrape();
                      } catch (e) {
                        toast(e.message);
                      }
                    },
                  },
                  L2("Revisar otra vez las de las últimas 3 semanas", "Review the last 3 weeks again"),
                ),
                h("button", { class: "btn", onclick: closeLayer }, L2("Ahora no", "Not now")),
              ),
              h("div", {
                class: "muted",
                style: "font-size:12px;margin-top:6px",
                text: L2(
                  "Claude vuelve a leer las ofertas recientes que había descartado, con el criterio nuevo.",
                  "Claude reads again the recent postings it had dropped, with the new criteria.",
                ),
              }),
            )
          : null,
        mine().length ? criteriaList() : null,
      ].filter(Boolean),
    );
  };
  const apply = async () => {
    const changes = think.changes.filter((_, i) => picked.has(i));
    try {
      done = await api("/api/criteria/apply", posts({ changes, from: o.from || `${j.title} · ${j.company || ""}` }));
      await loadScrape();
    } catch (e) {
      toast(e.message);
    }
    paint();
  };
  paint();
  drawer(
    o.title || L2("¿Ha cambiado tu criterio?", "Have your criteria changed?"),
    o.kicker || L2("Rescatar y aprender", "Rescue and learn"),
    box,
  );
  ask();
}
/** What they decided, each with a way to take it back. */
function criteriaList() {
  const list = state.scrape?.criteria || [];
  return h(
    "div",
    { class: "field crit-list" },
    h("span", {
      class: "label",
      text: L2(
        "Tu criterio, aprendido de lo que rescatas y de tus resultados",
        "Your criteria, learned from what you rescue and from your results",
      ),
    }),
    ...list.map((c, i) =>
      h(
        "div",
        { class: "crit-row" },
        h("span", { text: c.text }),
        h("span", { class: "muted", style: "font-size:12px", text: fmtYmd(c.at, { day: "numeric", month: "short" }) }),
        h(
          "button",
          {
            class: "icon-btn",
            "aria-label": L2("Quitar", "Remove"),
            onclick: async () => {
              try {
                await api("/api/criteria/remove", posts({ i, text: c.text }));
                await loadScrape();
                const el = document.querySelector(".crit-list");
                el?.replaceWith(criteriaList());
              } catch (e) {
                toast(e.message);
              }
            },
          },
          "✕",
        ),
      ),
    ),
  );
}
/** Dropped by Claude or by the first look: each with its reason, to rescue what should not have gone. */
function droppedSection() {
  const all = state.jobs.filter(j => j.rank_verdict === "skip" && j.status === "skipped" && !j.repeated),
    shown = new Set(all.map(j => j.key));
  const list = all
    .filter(j => !j.rank_copied || !shown.has(j.rank_copied))
    .sort((a, b) => String(b.rank_date).localeCompare(String(a.rank_date)) || (Number(b.rank_score) || 0) - (Number(a.rank_score) || 0));
  if (!list.length) return null;
  const first = list.filter(j => j.rank_first).length;
  return h(
    "details",
    { class: "adv dropped", style: "margin-top:12px" },
    h("summary", { text: L2(`Descartadas por Claude (${list.length})`, `Dropped by Claude (${list.length})`) }),
    h("div", {
      class: "ins-note",
      style: "margin-top:6px",
      text: L2(
        `Cada una con su motivo. ${first ? `${first} las descartó el primer vistazo rápido (solo lo que seguro no es para ti). ` : ""}Si alguna sí te interesa, rescátala: Claude aprende de ello.`,
        `Each with its reason. ${first ? `${first} were dropped by the quick first look (only what is surely not for you). ` : ""}If one does interest you, rescue it: Claude learns from it.`,
      ),
    }),
    h(
      "div",
      { class: "box", style: "margin-top:8px" },
      ...list.slice(0, 150).map(j => {
        const url = safeUrl(j.url);
        return h(
          "div",
          { class: "maybe-row" },
          h("div", { class: "pscore low", text: j.rank_first ? "–" : String(Number(j.rank_score) || 0) }),
          h(
            "div",
            { style: "min-width:0" },
            url
              ? h("a", { class: "jtitle", href: url, target: "_blank", rel: "noopener noreferrer", text: j.title })
              : h("span", { class: "jtitle", text: j.title }),
            h(
              "div",
              { class: "jmeta" },
              h("span", { text: [j.company, j.location].filter(Boolean).join(" · ") }),
              j.rank_first ? h("span", { class: "lbl", text: L2("primer vistazo", "first look") }) : null,
            ),
            j.radar_why ? h("div", { class: "ag-sub", style: "margin-top:2px", text: j.radar_why }) : null,
          ),
          h("div", { class: "jacts" }, h("button", { class: "btn", onclick: () => rescueJob(j) }, L2("Rescatar", "Rescue"))),
        );
      }),
    ),
  );
}

/** Stop (or start again) searches by name; the toast undoes it. */
async function pauseSearches(labels, on) {
  try {
    await api("/api/scrape/pause", posts({ labels, on }));
  } catch (e) {
    toast(e.message);
    return;
  }
  await loadScrape().catch(() => {});
  renderSearchInsights();
  toast(
    on
      ? L2(
          labels.length === 1 ? "Búsqueda pausada" : `${labels.length} búsquedas pausadas`,
          labels.length === 1 ? "Search paused" : `${labels.length} searches paused`,
        )
      : L2("Búsqueda activada", "Search turned on"),
    async () => {
      await api("/api/scrape/pause", posts({ labels, on: !on }));
      await loadScrape().catch(() => {});
      renderSearchInsights();
    },
  );
}
/* ---- Insights: what the search costs and which searches bring something ---- */
async function renderSearchInsights() {
  const el = $("#ins-search");
  if (!el) return;
  let c, a;
  try {
    [c, a] = await Promise.all([api("/api/costs?days=30"), api("/api/scrape/audit")]);
  } catch {
    el.hidden = true;
    return;
  }
  el.hidden = !(c.total || a.measured || a.paused?.length);
  if (el.hidden) return;
  const usd = n => `$${(Number(n) || 0).toFixed(2)}`,
    NAMES = {
      search: L2("Buscar, elegir webs y tu criterio", "Searching, sites and your criteria"),
      triage: L2("Leer ofertas (Claude)", "Reading postings (Claude)"),
      sift: L2("Primer vistazo (Haiku)", "First look (Haiku)"),
      chat: L2("Chat", "Chat"),
      docs: L2("CV y cartas", "CVs and letters"),
      mail: L2("Correo y LinkedIn", "Email and LinkedIn"),
      prep: L2("Preparar entrevistas", "Interview prep"),
      other: L2("Otros", "Other"),
    };
  const kinds = Object.entries(c.byKind || {}).sort((x, y) => y[1].usd - x[1].usd),
    top = Math.max(0.01, ...kinds.map(([, v]) => v.usd));
  const run = (c.runs || [])[0],
    weak = (a.list || []).filter(q => q.weak);
  el.replaceChildren(
    ...[
      h("h2", { text: L2("Lo que cuesta la búsqueda", "What the search costs") }),
      h("p", {
        class: "muted",
        style: "font-size:13px",
        text: L2(
          `Últimos 30 días: ${usd(c.total)} en total${c.perPosting != null ? ` · ${usd(c.perPosting)} por oferta leída` : ""}. Con un plan de Claude no pagas esto aparte: es lo que costaría por la API, y sirve para ver cuánto de tu plan usa cada cosa.`,
          `Last 30 days: ${usd(c.total)} in all${c.perPosting != null ? ` · ${usd(c.perPosting)} per posting read` : ""}. On a Claude plan you do not pay this on top: it is what the API would charge, a measure of how much of your plan each thing uses.`,
        ),
      }),
      ...kinds.map(([k, v], i) =>
        h(
          "div",
          { class: "hb" },
          h(
            "div",
            { style: "min-width:0" },
            h("div", { class: "hb-name", text: NAMES[k] || k }),
            h("div", {
              class: "hb-sub",
              text: L2(`${v.calls} ${v.calls === 1 ? "respuesta" : "respuestas"}`, `${v.calls} ${v.calls === 1 ? "answer" : "answers"}`),
            }),
          ),
          h("div", { class: "hb-track" }, h("i", { style: `width:${(100 * v.usd) / top}%;background:var(--f${Math.min(4, i + 1)})` })),
          h("div", { class: "hb-val", text: usd(v.usd) }),
        ),
      ),
      run
        ? h("div", {
            class: "ins-note",
            text: L2(
              `Última revisión: ${run.read} leídas${run.closed ? `, ${run.closed} ya cerradas` : ""}, ${run.copied} repetidas (veredicto copiado, gratis), ${run.firstLookNo} descartadas en el primer vistazo, ${run.careful} leídas a fondo por Claude · ${usd(run.usd)}.`,
              `Last review: ${run.read} read${run.closed ? `, ${run.closed} already closed` : ""}, ${run.copied} repeats (verdict copied, free), ${run.firstLookNo} dropped at first look, ${run.careful} read closely by Claude · ${usd(run.usd)}.`,
            ),
          })
        : null,
      a.measured
        ? h(
            "div",
            { style: "margin-top:16px" },
            h("div", { class: "ins-sub-h", text: L2("Tus búsquedas", "Your searches") }),
            h("p", {
              class: "muted",
              style: "font-size:13px",
              text: weak.length
                ? L2(
                    `${weak.length} de ${a.searches} búsquedas no han traído nada que acabara en tu lista tras 5 o más búsquedas. Pausarlas hace la búsqueda más rápida y puedes volver a activarlas cuando quieras.`,
                    `${weak.length} of ${a.searches} searches have brought nothing that reached your list after 5 or more runs. Pausing them makes searching faster, and you can turn them back on whenever you like.`,
                  )
                : L2(
                    `Medidas ${a.measured} de ${a.searches} búsquedas desde ${fmtYmd(a.since || todayYmd(), { day: "numeric", month: "short" })}. Todas aportan algo por ahora (se valora tras 5 búsquedas).`,
                    `${a.measured} of ${a.searches} searches measured since ${fmtYmd(a.since || todayYmd(), { day: "numeric", month: "short" })}. All bring something so far (judged after 5 runs).`,
                  ),
            }),
            ...weak.slice(0, 12).map(q =>
              h(
                "div",
                { class: "crit-row" },
                h("span", { text: q.label }),
                h("span", {
                  class: "muted",
                  style: "font-size:12px",
                  text: L2(
                    `${q.runs} veces · ${q.raw} resultados · ${q.stored} nuevas solo de aquí`,
                    `${q.runs} runs · ${q.raw} results · ${q.stored} new only from here`,
                  ),
                }),
              ),
            ),
            weak.length
              ? h(
                  "div",
                  { class: "row", style: "margin-top:8px" },
                  h(
                    "button",
                    {
                      class: "btn primary",
                      onclick: () =>
                        pauseSearches(
                          weak.map(q => q.label),
                          true,
                        ),
                    },
                    L2(
                      weak.length === 1 ? "Pausar esta búsqueda" : `Pausar estas ${weak.length} búsquedas`,
                      weak.length === 1 ? "Pause this search" : `Pause these ${weak.length} searches`,
                    ),
                  ),
                  h("button", { class: "btn", onclick: openScrapeCfg }, L2("Abrir «Qué busco»", "Open “What I search for”")),
                )
              : null,
          )
        : null,
      a.paused?.length
        ? h(
            "details",
            { class: "adv", style: "margin-top:12px" },
            h("summary", { text: L2(`Búsquedas pausadas (${a.paused.length})`, `Paused searches (${a.paused.length})`) }),
            ...a.paused.map(l =>
              h(
                "div",
                { class: "crit-row" },
                h("span", { text: l }),
                h("button", { class: "btn", onclick: () => pauseSearches([l], false) }, L2("Activar", "Turn on")),
              ),
            ),
          )
        : null,
    ].filter(Boolean),
  );
}

/* ---- learn from results: what got interviews, what got nothing; Claude proposes, they accept ---- */
function learnFromResults(n) {
  openCriteria({ title: "", company: "" }, null, {
    ask: note => api("/api/outcomes/learn", posts({ note })),
    intro: L2(
      `Claude mira tus ${n.sent} candidaturas enviadas (${n.interviews} llegaron a entrevista, ${n.answered} tuvieron respuesta) y busca qué tienen en común las que funcionaron y las que no. Con pocos casos lo dirá. No se cambia nada hasta que lo aceptes.`,
      `Claude looks at your ${n.sent} sent applications (${n.interviews} reached an interview, ${n.answered} got an answer) and looks for what the ones that worked have in common, and the ones that did not. With few cases it will say so. Nothing changes until you accept.`,
    ),
    wait: L2("Claude está mirando tus resultados…", "Claude is looking at your results…"),
    title: L2("¿Qué te está funcionando?", "What is working for you?"),
    kicker: L2("Aprender de tus resultados", "Learn from your results"),
    from: L2("tus resultados", "your results"),
    skip: L2("Ahora no", "Not now"),
    placeholder: L2(
      "Si quieres, dile a Claude qué mirar (por ejemplo: «las de gameplay eran de antes de mejorar el CV»)",
      "If you like, tell Claude what to look at (for example: “the gameplay ones were before I improved my CV”)",
    ),
  });
}
async function renderLearnCard() {
  const el = $("#ins-learn");
  if (!el) return;
  let n;
  try {
    n = await api("/api/outcomes/learn");
  } catch {
    el.hidden = true;
    return;
  }
  el.hidden = !state.feat?.claude || !n.sent;
  if (el.hidden) return;
  el.replaceChildren(
    ...[
      h("h2", { text: L2("Aprender de tus resultados", "Learn from your results") }),
      h("p", {
        class: "muted",
        style: "font-size:13px",
        text: n.ok
          ? L2(
              `${n.sent} enviadas, ${n.interviews} con entrevista, ${n.answered} con respuesta. Claude puede mirar qué tienen en común las que funcionaron y proponerte ajustes en tu búsqueda.`,
              `${n.sent} sent, ${n.interviews} with an interview, ${n.answered} answered. Claude can look at what the ones that worked have in common and propose changes to your search.`,
            )
          : L2(
              `Con al menos 8 enviadas y 3 respuestas, Claude podrá decirte qué te está funcionando (ahora: ${n.sent} y ${n.answered}).`,
              `With at least 8 sent and 3 answers, Claude can tell you what is working (now: ${n.sent} and ${n.answered}).`,
            ),
      }),
      n.ok
        ? h("button", { class: "btn primary", onclick: () => learnFromResults(n) }, L2("Ver qué me funciona", "See what works for me"))
        : null,
    ].filter(Boolean),
  );
}
/** Claude's doubts about what they want, asked as questions: the answer becomes a criterion and the postings that raised
 *  the doubt are judged again (src/questions.ts). */
function questionsCard() {
  const qs = state.scrape?.questions || [];
  if (!qs.length || !state.feat?.claude) return null;
  const many = (n, es1, esN, en1, enN) => (n === 1 ? L2(es1, en1) : L2(esN.replace("#", n), enN.replace("#", n)));
  return h(
    "section",
    { class: "box q-card", "aria-label": L2("Preguntas de Claude", "Claude's questions") },
    h(
      "div",
      { class: "q-h" },
      h("b", { text: L2("Claude te pregunta", "Claude asks you") }),
      h("span", {
        class: "muted",
        text:
          "· " +
          L2(
            "tu respuesta queda como criterio y vuelve a mirar las ofertas que lo preguntaron",
            "your answer becomes a criterion and the postings that raised it are judged again",
          ),
      }),
    ),
    ...qs.map(q => {
      const note = h("input", {
        type: "text",
        class: "q-note",
        hidden: true,
        placeholder: L2("¿De qué depende?", "What does it depend on?"),
        "aria-label": L2("De qué depende", "What it depends on"),
      });
      const go = async answer => {
        if (answer === "depends" && note.hidden) {
          note.hidden = false;
          note.focus();
          return;
        }
        try {
          const r = await api("/api/questions/answer", { method: "POST", body: JSON.stringify({ id: q.id, answer, note: note.value }) });
          toast(
            answer === "skip"
              ? L2("No te lo vuelvo a preguntar en un mes", "I will not ask again for a month")
              : L2("Anotado. ", "Noted. ") +
                  many(
                    r.judging,
                    "Vuelvo a mirar 1 oferta…",
                    "Vuelvo a mirar # ofertas…",
                    "Judging 1 posting again…",
                    "Judging # postings again…",
                  ),
          );
          await loadScrape();
          renderPicks();
          if (r.judging) pollScrape();
        } catch (e) {
          toast(e.message);
        }
      };
      note.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) go("depends");
      });
      return h(
        "div",
        { class: "q-row" },
        h("div", { class: "q-text", text: q.text }),
        h("div", {
          class: "muted q-sub",
          text: many(q.keys.length, "Te lo pregunta 1 oferta", "Te lo preguntan # ofertas", "1 posting raised it", "# postings raised it"),
        }),
        h(
          "div",
          { class: "q-acts" },
          h("button", { class: "btn", onclick: () => go("yes") }, L2("Sí", "Yes")),
          h("button", { class: "btn", onclick: () => go("no") }, "No"),
          h("button", { class: "btn", onclick: () => go("depends") }, L2("Depende", "It depends")),
          h("button", { class: "btn q-skip", onclick: () => go("skip") }, L2("Ahora no", "Not now")),
        ),
        note,
      );
    }),
  );
}
/** What the chat keeps from one conversation and one day to the next: what they told it (each until the day it stops
 *  mattering) and how they asked it to work, each with a way to remove it. */
async function openChatMemory() {
  let facts = [];
  try {
    facts = (await api("/api/chat/facts", { method: "POST", body: "{}" })).facts || [];
  } catch (e) {
    toast(e.message);
  }
  const day = x => fmtYmd(x, { weekday: "short", day: "numeric", month: "short" });
  const list = h("div", { class: "field crit-list" }, h("span", { class: "label", text: L2("Lo que le has contado", "What you told it") }));
  if (!facts.length)
    list.append(
      h("div", {
        class: "ag-sub",
        text: L2(
          "Nada todavía. Cuando le cuentes algo que importe otro día (un día libre, un viaje, una decisión), lo guardará aquí.",
          "Nothing yet. When you tell it something that matters on another day (a day off, a trip, a decision), it keeps it here.",
        ),
      }),
    );
  for (const f of facts)
    list.append(
      h(
        "div",
        { class: "crit-row" },
        h(
          "span",
          {},
          f.text,
          h(
            "small",
            { class: "fact-when" },
            [
              f.at ? L2(`dicho el ${day(f.at)}`, `told ${day(f.at)}`) : "",
              f.until ? L2(`hasta el ${day(f.until)}`, `until ${day(f.until)}`) : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ),
        ),
        h(
          "button",
          {
            class: "icon-btn",
            "aria-label": L2("Quitar", "Remove"),
            onclick: async () => {
              try {
                await api("/api/chat/facts", { method: "POST", body: JSON.stringify({ remove: f.text }) });
                openChatMemory();
              } catch (e) {
                toast(e.message);
              }
            },
          },
          "✕",
        ),
      ),
    );
  drawer(
    L2("Lo que recuerda el chat", "What the chat remembers"),
    null,
    h("div", {
      class: "ag-sub",
      text: L2(
        "El chat lee esto con cada mensaje, también otro día o en una conversación nueva. Se lo cuentas hablando con él; aquí puedes quitar lo que ya no sea verdad. Lo que tiene fecha se borra solo cuando pasa.",
        "The chat reads this with every message, also on another day or in a new conversation. You tell it by talking to it; here you can remove what is no longer true. What has a date goes away by itself once it is past.",
      ),
    }),
    list,
    chatRulesList(),
  );
}
/** What they asked the chat to always do ("pregúntame antes de cambiar la búsqueda"), with a way to remove each. */
function chatRulesList() {
  const box = h(
    "div",
    { class: "field crit-list chat-rules", hidden: true },
    h("span", { class: "label", text: L2("Lo que le pediste al chat que haga siempre", "What you asked the chat to always do") }),
  );
  api("/api/chat/rules", { method: "POST", body: "{}" })
    .then(r => {
      if (!r.rules?.length) return;
      box.hidden = false;
      box.append(
        ...r.rules.map(t =>
          h(
            "div",
            { class: "crit-row" },
            h("span", { text: t }),
            h(
              "button",
              {
                class: "icon-btn",
                "aria-label": L2("Quitar", "Remove"),
                onclick: async () => {
                  try {
                    await api("/api/chat/rules", { method: "POST", body: JSON.stringify({ remove: t }) });
                    box.replaceWith(chatRulesList());
                  } catch (e) {
                    toast(e.message);
                  }
                },
              },
              "✕",
            ),
          ),
        ),
      );
    })
    .catch(() => {});
  return box;
}
