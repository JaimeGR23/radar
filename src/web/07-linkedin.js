/* ---- LinkedIn messages: the email says who wrote; the person pastes the conversation ---- */
const li = {
  old: false,
  edit: new Set(),
  open: new Set(),
  busy: new Set(),
  all: new Set(),
  drafts: new Map(),
  asking: new Map(),
  asks: new Map(),
  pastes: new Map(),
  expand: new Set(),
  adding: false,
  form: { name: "", app: "", text: "" },
};
const LI_WHY = () =>
  L2(
    "LinkedIn no deja que ningún programa abra ni lea tus mensajes por ti: sus normas prohíben el acceso automático y podrían restringirte la cuenta. Por eso Radar solo usa el correo que LinkedIn te manda cuando alguien te escribe (quién es, cuándo y el enlace al chat). Tú abres el chat, copias la conversación y la pegas aquí. Una vez al mes puedes subir el export oficial de LinkedIn (messages.csv) para comprobar que no falta nada.",
    "LinkedIn does not let any program open or read your messages for you: its rules forbid automated access and your account could be restricted. So Radar only uses the email LinkedIn sends when someone writes (who, when and the link to the chat). You open the chat, copy the conversation and paste it here. Once a month you can upload LinkedIn's official export (messages.csv) to check nothing is missing.",
  );
const LI_EXPORT = () =>
  L2(
    "En LinkedIn: Ajustes › Privacidad de datos › Obtener una copia de tus datos › Mensajes. Llega por correo un archivo con messages.csv dentro.",
    "On LinkedIn: Settings › Data privacy › Get a copy of your data › Messages. A file with messages.csv inside arrives by email.",
  );
const markChat = (id, p) => write(() => api("/api/linkedin/mark", posts({ id, ...p })));
/** Gone from Radar without a trace; if they write again, it shows as new. */
async function discardChat(c) {
  try {
    await api("/api/linkedin/discard", posts({ id: c.id }));
    await load();
    renderAll();
    toast(
      L2(
        `Chat con ${c.name} borrado de Radar. Si vuelve a escribir, aparecerá otra vez.`,
        `Chat with ${c.name} deleted from Radar. If they write again, it shows again.`,
      ),
      async () => {
        try {
          await api("/api/linkedin/restore", posts({ chat: c }));
          await load();
          renderAll();
        } catch (e) {
          toast(e.message);
        }
      },
    );
  } catch (e) {
    toast(e.message);
  }
}
function importChats() {
  const inp = h("input", { type: "file", accept: ".csv,text/csv", style: "display:none" });
  document.body.append(inp);
  inp.addEventListener("change", async () => {
    const f = inp.files[0];
    inp.remove();
    if (!f) return;
    try {
      const r = await api("/api/linkedin/import", posts({ csv: await f.text() }));
      await load();
      toast(
        L2(
          `${r.conversations} conversaciones en el export; ${r.matched} de Radar comprobadas`,
          `${r.conversations} conversations in the export; ${r.matched} of Radar's checked`,
        ),
      );
      renderAll();
    } catch (e) {
      toast(e.message);
    }
  });
  inp.click();
}
function chatAppPick(c) {
  const apps = [...state.apps.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return h(
    "select",
    {
      class: "ml-li-app",
      "aria-label": L2("Candidatura", "Application"),
      onchange: e => markChat(c.id, { appKey: e.target.value || null }),
    },
    h("option", { value: "", text: L2("Sin candidatura", "No application") }),
    ...apps.map(a => h("option", { value: a.key, selected: a.key === c.appKey, text: `${a.company}${a.role ? " · " + a.role : ""}` })),
  );
}
const checkTag = c =>
  c.check === "same"
    ? h("span", { class: "ml-li-ok", text: L2("✓ Coincide con LinkedIn", "✓ Matches LinkedIn") })
    : c.check === "more"
      ? h("span", { class: "ml-wait", text: L2("El export tiene mensajes que no pegaste", "The export has messages you did not paste") })
      : !c.text && c.export?.length
        ? h("span", { class: "ml-li-ok", text: L2("Texto del export de LinkedIn", "Text from LinkedIn's export") })
        : null;
const chatSlots = () => `(${TZ})\n` + slotsText(findSlots({ durationMin: 60, from: todayYmd(), to: addDaysYmd(todayYmd(), 14) }), TZ, 60);
const chatState = c => c.state || (c.done ? "closed" : "new");
const chatsWaiting = () => (state.mail?.chats || []).filter(c => ["new", "reply"].includes(chatState(c)));
const firstName = c => String(c.name || "").split(/\s+/)[0];
const STATE_TAG = {
  new: c => [L2("Mensaje nuevo", "New message"), "hot"],
  reply: c => [L2("Te toca responder", "Your turn to reply"), "hot"],
  waiting: c => [L2(`Esperando a ${firstName(c)}`, `Waiting for ${firstName(c)}`), ""],
  closed: c => [L2("Cerrada", "Closed"), ""],
};
const stateTag = c => {
  const [t, k] = STATE_TAG[chatState(c)](c);
  return h("span", { class: "ml-li-st " + k, text: t });
};
const msgWhen = m =>
  m.at
    ? new Date(m.at).toLocaleString(LOC(), {
        weekday: "short",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TZ,
      })
    : m.time || "";
/** The conversation as a chat: the person on one side, the other on the other. The last few, the rest on request. */
function chatThread(c, last = 4, where = "m") {
  const all = c.msgs || [];
  if (!all.length) return null;
  const open = li.all.has(c.id),
    shown = open ? all : all.slice(-last);
  return h(
    "div",
    { class: "ml-talk ml-li-talk", "data-k": `${where}th-${c.id}` },
    all.length > shown.length
      ? h(
          "button",
          {
            class: "lnk",
            onclick: () => {
              li.all.add(c.id);
              renderAll();
            },
          },
          (n => (n === 1 ? L2("Ver el anterior", "See the earlier one") : L2(`Ver los ${n} anteriores`, `See the ${n} earlier ones`)))(
            all.length - shown.length,
          ),
        )
      : null,
    ...shown.map(m =>
      h(
        "div",
        { class: "msg " + (m.me ? "user" : "bot") },
        h("span", { class: "ml-li-meta", text: `${m.me ? L2("Tú", "You") : m.from}${msgWhen(m) ? " · " + msgWhen(m) : ""}` }),
        h("div", { class: "ml-li-said" }, ...hidden(m.text)),
      ),
    ),
  );
}
async function pasteChat(c, text) {
  li.busy.add(c.id);
  renderChats();
  try {
    const r = await api("/api/linkedin/paste", posts({ id: c.id, text, slots: chatSlots() }));
    li.pastes.delete(c.id);
    li.edit.delete(c.id);
    await load();
    toast(
      r.error
        ? r.error
        : r.msgs?.length
          ? L2(`${r.msgs.length} mensajes en la conversación`, `${r.msgs.length} messages in the conversation`)
          : L2("Texto guardado", "Text saved"),
    );
  } catch (e) {
    toast(e.message);
  }
  li.busy.delete(c.id);
  renderAll();
}
/** Claude writes the answer again: a new one, or with what the person asks ("this Wednesday I can't"). */
async function rethink(c, ask) {
  li.busy.add(c.id);
  if (ask) li.asking.set(c.id, ask);
  renderAll();
  try {
    const r = await api(
      "/api/linkedin/think",
      posts({ id: c.id, slots: chatSlots(), ...(ask ? { ask, draft: li.drafts.get(c.id) ?? c.draft } : {}) }),
    );
    if (r?.error) toast(r.error);
    else li.drafts.delete(c.id);
    await load();
  } catch (e) {
    toast(e.message);
  }
  li.busy.delete(c.id);
  li.asking.delete(c.id);
  renderAll();
}
function chatDraft(c) {
  if (chatState(c) !== "reply") return null;
  const busy = li.busy.has(c.id);
  if (!c.draft)
    return state.feat?.claude && (c.msgs?.length || c.text)
      ? h(
          "div",
          { class: "acts" },
          h(
            "button",
            { class: "btn small ai", disabled: busy, onclick: () => rethink(c) },
            busy ? L2("Pensando…", "Thinking…") : L2("Proponer respuesta", "Suggest an answer"),
          ),
        )
      : null;
  const text = li.drafts.get(c.id) ?? c.draft;
  const ta = h("textarea", {
    rows: Math.min(8, 2 + text.split("\n").length),
    class: "ml-li-draft-t",
    "aria-label": L2("Respuesta propuesta", "Suggested answer"),
    readOnly: busy,
    "data-k": "dr-" + c.id,
  });
  ta.value = text;
  ta.oninput = () => li.drafts.set(c.id, ta.value);
  /* what Claude says about the answer, and what the person told it */
  const asking = li.asking.get(c.id),
    said = (c.talk || []).filter(x => x.ask || x.note);
  const talk =
    said.length || busy
      ? h(
          "div",
          { class: "ml-talk", "aria-live": "polite" },
          ...said
            .flatMap(x => [
              x.ask ? h("div", { class: "msg user", text: x.ask }) : null,
              x.note ? h("div", { class: "msg bot" }, h("b", { class: "ml-who", text: "Claude" }), h("span", {}, ...hidden(x.note))) : null,
            ])
            .filter(Boolean),
          ...(busy
            ? [
                asking ? h("div", { class: "msg user", text: asking }) : null,
                h(
                  "div",
                  { class: "msg bot ml-wait", role: "status" },
                  h("span", { class: "dots" }, h("i"), h("i"), h("i")),
                  h("span", {
                    text: asking
                      ? L2("Claude está cambiando la respuesta…", "Claude is changing the answer…")
                      : L2("Claude está escribiendo otra respuesta…", "Claude is writing another answer…"),
                  }),
                ),
              ].filter(Boolean)
            : []),
        )
      : null;
  const ask = h("input", {
    type: "text",
    disabled: busy,
    placeholder: L2(
      "Dile algo a Claude: «este miércoles no puedo», «más corto»…",
      'Tell Claude something: "not this Wednesday", "shorter"…',
    ),
    "aria-label": L2("Pide un cambio a Claude", "Ask Claude for a change"),
    "data-k": "ask-" + c.id,
  });
  ask.value = li.asks.get(c.id) || "";
  ask.oninput = () => li.asks.set(c.id, ask.value);
  const send = () => {
    const v = ask.value.trim();
    if (v && !busy) {
      li.asks.delete(c.id);
      rethink(c, v);
    }
  };
  ask.onkeydown = e => {
    if (e.key === "Enter") send();
  };
  return h(
    "div",
    { class: "ml-li-draft" },
    h("span", {
      class: "label",
      text: L2(
        "Respuesta propuesta por Claude · revísala y envíala tú en LinkedIn",
        "Answer suggested by Claude · check it and send it yourself on LinkedIn",
      ),
    }),
    ta,
    talk,
    h("div", { class: "dv-ask" }, ask, h("button", { class: "btn small", disabled: busy, onclick: send }, L2("Cambiar", "Change"))),
    h(
      "div",
      { class: "acts" },
      h("button", { class: "btn small primary", onclick: () => copyText(ta.value, ta) }, L2("Copiar", "Copy")),
      h(
        "button",
        { class: "btn small", onclick: () => api("/api/open", posts({ url: c.url })).catch(e => toast(e.message)) },
        L2("Abrir chat", "Open chat"),
      ),
      h(
        "button",
        { class: "lnk", disabled: busy, onclick: () => rethink(c) },
        busy && !asking ? L2("Pensando…", "Thinking…") : L2("Empezar otra desde cero", "Start another from scratch"),
      ),
    ),
  );
}
/** A meeting agreed in the chat: already in the calendar (said so), or a button to put it there. Its own event: the one it was added as,
 *  one added by hand from this chat ("Correct it first"), or one at that time for the same application. Another event at that time is a clash, not this meeting. */
const liveEvents = () => eventsList().filter(e => e.status !== "cancelled" && e.start);
const near = (e, m) => Math.abs(new Date(e.start) - new Date(m.start)) < 60000;
function meetEvent(c) {
  const m = c.meeting,
    ev = liveEvents(),
    own = m.eventId && ev.find(e => e.id === m.eventId);
  return (
    own ||
    ev.find(e => e.where === "LinkedIn" && e.with === c.name && new Date(e.start) > Date.now() - 3600e3) ||
    ev.find(e => near(e, m) && (c.appKey ? e.appKey === c.appKey : e.with === c.name))
  );
}
const meetLen = m => (m.minutes ? (m.minutes % 60 ? `${m.minutes} min` : `${m.minutes / 60} h`) : "");
function chatMeet(c) {
  const m = c.meeting;
  if (!m || new Date(m.start) < Date.now() - 3600e3) return null;
  const e = meetEvent(c),
    when = whenLong(m.start) + (meetLen(m) ? ` (${meetLen(m)})` : "");
  if (e)
    return h(
      "div",
      { class: "ml-noted" },
      h("span", { class: "ok", text: "✓ " + L2("En tu calendario", "In your calendar") }),
      h(
        "button",
        { class: "lnk", onclick: () => openEvent(e.id) },
        h("b", { text: whenLong(e.start) }),
        e.title ? " · " + e.title : m.what ? " · " + m.what : "",
      ),
    );
  const clash = liveEvents().find(x => {
    const a = new Date(x.start).getTime(),
      b = x.end ? new Date(x.end).getTime() : a + 3600e3,
      s = new Date(m.start).getTime(),
      f = s + (m.minutes || 60) * 60000;
    return a < f && s < b;
  });
  return h(
    "div",
    { class: "ml-noted need" },
    h("span", {}, L2("Cita acordada: ", "Agreed meeting: "), h("b", { text: when }), m.what ? " · " + m.what : ""),
    h(
      "button",
      {
        class: "btn small primary",
        onclick: async () => {
          try {
            await api("/api/linkedin/meeting", posts({ id: c.id }));
            await load();
            renderAll();
            toast(L2("Apuntada en tu calendario", "Added to your calendar"), null);
          } catch (e) {
            toast(e.message);
          }
        },
      },
      L2("Apuntar en el calendario", "Add to calendar"),
    ),
    h(
      "button",
      {
        class: "lnk",
        onclick: () =>
          openEventForm({
            appKey: c.appKey,
            kind: "interview",
            start: m.start,
            end: m.minutes ? new Date(new Date(m.start).getTime() + m.minutes * 60000).toISOString() : null,
            title: m.what || "",
            with: c.name,
            where: "LinkedIn",
          }),
      },
      L2("Corregir antes", "Correct it first"),
    ),
    clash
      ? h("span", {
          class: "bad",
          style: "flex-basis:100%",
          text: L2(`Ojo: a esa hora ya tienes «${evLabel(clash)}».`, `Careful: you already have "${evLabel(clash)}" at that time.`),
        })
      : null,
  );
}
function chatBody(c) {
  const exp =
    c.export?.length && (!(c.msgs?.length || c.text) || c.check === "more")
      ? h(
          "details",
          {},
          h("summary", { text: L2(`Export de LinkedIn (${c.export.length} mensajes)`, `LinkedIn's export (${c.export.length} messages)`) }),
          h(
            "div",
            { class: "ml-li-text" },
            ...c.export.map(m =>
              h(
                "p",
                {},
                h("b", {
                  text: `${m.from} · ${m.at ? new Date(m.at).toLocaleString(LOC(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : ""}`,
                }),
                h("br"),
                ...hidden(m.text),
              ),
            ),
          ),
        )
      : null;
  return [
    c.say ? h("div", { class: "ml-say" }, ...hidden(c.say)) : null,
    chatMeet(c),
    chatThread(c),
    c.text
      ? h(
          "details",
          { open: li.open.has(c.id), ontoggle: e => (e.target.open ? li.open.add(c.id) : li.open.delete(c.id)) },
          h("summary", { text: L2("Texto pegado", "Pasted text") }),
          h("div", { class: "ml-li-text" }, ...hidden(c.text)),
        )
      : null,
    exp,
    chatDraft(c),
  ];
}
const PASTE_HINT = () =>
  L2(
    "En LinkedIn, selecciona con el ratón los mensajes que quieras guardar, cópialos (Ctrl+C) y pégalos aquí. Radar se queda solo con los mensajes. Si ya pegaste antes, basta con los nuevos.",
    "On LinkedIn, select with the mouse the messages you want to keep, copy them (Ctrl+C) and paste them here. Radar keeps only the messages. If you pasted before, the new ones are enough.",
  );
function chatRow(c) {
  const app = state.apps.get(c.appKey),
    st = chatState(c),
    has = !!(c.msgs?.length || c.text),
    editing = li.edit.has(c.id) || (st === "new" && !has && !c.export?.length),
    busy = li.busy.has(c.id);
  const ta = editing ? h("textarea", { rows: 5, placeholder: PASTE_HINT(), disabled: busy, "data-k": "pa-" + c.id }) : null;
  if (ta) {
    ta.value = li.pastes.get(c.id) || "";
    ta.oninput = () => li.pastes.set(c.id, ta.value);
  }
  const save = () => {
    const t = ta.value.trim();
    if (t) pasteChat(c, t);
    else ta.focus();
  };
  if (ta)
    ta.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
    });
  const stBtn = (label, s, title, extra) =>
    h(
      "button",
      {
        class: "btn small",
        title,
        onclick: () => {
          const x = typeof extra === "function" ? extra() : extra;
          markChat(c.id, { state: s, ...x });
          if (x?.sent) li.drafts.delete(c.id);
        },
      },
      label,
    );
  const sent = li.drafts.get(c.id) ?? c.draft;
  // waiting for them: small, the last message and what comes next; the whole chat on request
  if (st === "waiting" && !li.expand.has(c.id) && !editing) {
    const last = (c.msgs || []).at(-1);
    return h(
      "li",
      { class: "ml-chat st-waiting small", id: "chat-" + c.id },
      h(
        "div",
        { class: "ml-who" },
        h("b", { text: c.name }),
        stateTag(c),
        app ? h("button", { class: "lnk", onclick: () => openApp(app.key) }, app.company) : null,
        h("time", { text: mailDate(c.at) }),
      ),
      last
        ? h(
            "div",
            { class: "ml-talk ml-li-talk" },
            h(
              "div",
              { class: "msg " + (last.me ? "user" : "bot") },
              h("span", {
                class: "ml-li-meta",
                text: `${last.me ? L2("Tú", "You") : last.from}${msgWhen(last) ? " · " + msgWhen(last) : ""}`,
              }),
              h("div", { class: "ml-li-said" }, ...hidden(last.text)),
            ),
          )
        : null,
      chatMeet(c),
      h("div", {
        class: "muted pf-small",
        text: L2(
          `Cuando ${firstName(c)} conteste, LinkedIn te avisará por correo y este chat volverá arriba.`,
          `When ${firstName(c)} answers, LinkedIn emails you and this chat comes back to the top.`,
        ),
      }),
      h(
        "div",
        { class: "acts" },
        h(
          "button",
          {
            class: "btn small",
            onclick: () => {
              li.expand.add(c.id);
              renderChats();
            },
          },
          L2("Ver conversación", "See conversation"),
        ),
        h(
          "button",
          {
            class: "btn small",
            onclick: () => {
              li.edit.add(c.id);
              li.expand.add(c.id);
              renderChats();
            },
          },
          L2("Añadir mensajes", "Add messages"),
        ),
        stBtn(L2("Me toca a mí", "My turn"), "reply"),
        stBtn(L2("Cerrar", "Close"), "closed"),
        h(
          "button",
          {
            class: "lnk ml-li-drop",
            title: L2(
              "No te interesa: lo borra de Radar sin dejar registro. Si vuelve a escribir, aparecerá otra vez.",
              "Not interested: deletes it from Radar without a trace. If they write again, it shows again.",
            ),
            onclick: () => discardChat(c),
          },
          L2("Borrar de Radar", "Delete from Radar"),
        ),
      ),
    );
  }
  return h(
    "li",
    { class: "ml-chat st-" + st, id: "chat-" + c.id },
    h(
      "div",
      { class: "ml-who" },
      h("b", { text: c.name }),
      stateTag(c),
      c.count > 1 && st === "new" ? h("span", { class: "ml-wait", text: L2(`${c.count} avisos`, `${c.count} notices`) }) : null,
      checkTag(c),
      h("time", { text: mailDate(c.at) }),
    ),
    c.headline ? h("div", { class: "muted ml-li-head", text: c.headline }) : null,
    h(
      "div",
      { class: "row ml-li-link" },
      chatAppPick(c),
      app ? h("button", { class: "lnk", onclick: () => openApp(app.key) }, L2("Ver candidatura", "See application")) : null,
    ),
    ...chatBody(c),
    ta ? h("div", { class: "ml-li-paste" }, ta) : null,
    h(
      "div",
      { class: "acts" },
      st === "reply" && c.draft
        ? null
        : h(
            "button",
            {
              class: "btn small" + (st === "new" && !has ? " primary" : ""),
              title: L2("Abre la conversación en LinkedIn, en tu navegador", "Opens the conversation on LinkedIn, in your browser"),
              onclick: () => api("/api/open", posts({ url: c.url })).catch(e => toast(e.message)),
            },
            L2("Abrir chat", "Open chat"),
          ),
      ta
        ? h(
            "button",
            { class: "btn small primary", disabled: busy, onclick: save },
            busy
              ? state.feat?.claude
                ? L2("Leyendo…", "Reading…")
                : L2("Guardando…", "Saving…")
              : L2("Guardar mensajes", "Save messages"),
          )
        : h(
            "button",
            {
              class: "btn small",
              onclick: () => {
                li.edit.add(c.id);
                renderChats();
              },
            },
            has ? L2("Añadir mensajes", "Add messages") : L2("Pegar mensajes", "Paste messages"),
          ),
      editing && has
        ? h(
            "button",
            {
              class: "lnk",
              onclick: () => {
                li.edit.delete(c.id);
                renderChats();
              },
            },
            L2("Cancelar", "Cancel"),
          )
        : null,
      st === "reply"
        ? stBtn(
            L2("Ya le he respondido", "I have replied"),
            "waiting",
            sent
              ? L2(
                  "Añade al chat la respuesta de arriba como enviada y lo deja esperando su respuesta.",
                  "Adds the answer above to the chat as sent and leaves it waiting for their answer.",
                )
              : L2(
                  "Lo deja esperando su respuesta. Pega tu mensaje si quieres que quede guardado.",
                  "Leaves it waiting for their answer. Paste your message if you want it kept.",
                ),
            sent
              ? () => {
                  const t = (li.drafts.get(c.id) ?? c.draft ?? "").trim();
                  return t ? { sent: t } : {};
                }
              : undefined,
          )
        : null,
      st === "waiting" ? stBtn(L2("Me toca a mí", "My turn"), "reply") : null,
      st === "waiting"
        ? h(
            "button",
            {
              class: "lnk",
              onclick: () => {
                li.expand.delete(c.id);
                li.edit.delete(c.id);
                renderChats();
              },
            },
            L2("Hacer pequeño", "Make small"),
          )
        : null,
      st === "closed"
        ? stBtn(L2("Reabrir", "Reopen"), c.msgs?.length && c.msgs[c.msgs.length - 1].me ? "waiting" : "reply")
        : stBtn(
            L2("Cerrar", "Close"),
            "closed",
            L2(
              "No queda nada pendiente. Se guarda en Cerradas; si vuelve a escribir, sale otra vez.",
              "Nothing left to do. It goes to Closed; if they write again, it shows again.",
            ),
          ),
      h(
        "button",
        {
          class: "lnk ml-li-drop",
          title: L2(
            "No te interesa: lo borra de Radar sin dejar registro. Si vuelve a escribir, aparecerá otra vez.",
            "Not interested: deletes it from Radar without a trace. If they write again, it shows again.",
          ),
          onclick: () => discardChat(c),
        },
        L2("Borrar de Radar", "Delete from Radar"),
      ),
    ),
  );
}
const ST_ORDER = { new: 0, reply: 1, waiting: 2, closed: 3 };
/** A chat by hand: the name, the application if there is one, and the messages selected in LinkedIn. */
function newChatForm() {
  const name = h("input", {
    type: "text",
    id: "li-new-name",
    "data-k": "li-new-name",
    placeholder: L2("Nombre de la persona", "The person's name"),
  });
  const app = h(
    "select",
    { "data-k": "li-new-app" },
    h("option", { value: "" }, L2("— Sin candidatura —", "— No application —")),
    ...[...state.apps.values()]
      .filter(a => OPEN_ST.includes(a.status))
      .sort((x, y) => String(x.company).localeCompare(String(y.company)))
      .map(a => h("option", { value: a.key }, `${a.company} · ${a.role}`.slice(0, 80))),
  );
  const ta = h("textarea", {
    rows: 5,
    "data-k": "li-new-text",
    placeholder: L2(
      "Abre el chat en LinkedIn, selecciona los mensajes con el ratón, cópialos y pégalos aquí",
      "Open the chat on LinkedIn, select the messages with the mouse, copy them and paste them here",
    ),
  });
  const F = li.form;
  name.value = F.name;
  app.value = F.app;
  ta.value = F.text;
  name.oninput = () => (F.name = name.value);
  app.onchange = () => (F.app = app.value);
  ta.oninput = () => (F.text = ta.value);
  const go = async () => {
    if (!name.value.trim()) return name.focus();
    if (!ta.value.trim()) return ta.focus();
    li.busy.add("new");
    renderChats();
    try {
      const r = await api("/api/linkedin/new", posts({ name: name.value, appKey: app.value || null, text: ta.value, slots: chatSlots() }));
      li.adding = false;
      li.form = { name: "", app: "", text: "" };
      await load();
      toast(r.error || L2(`Chat con ${r.name} añadido`, `Chat with ${r.name} added`));
    } catch (e) {
      toast(e.message);
    }
    li.busy.delete("new");
    renderAll();
  };
  return h(
    "div",
    { class: "ml-chat ml-li-new" },
    h("div", { class: "row", style: "gap:8px;flex-wrap:wrap" }, name, app),
    ta,
    h(
      "div",
      { class: "row" },
      h(
        "button",
        { class: "btn small primary", disabled: li.busy.has("new"), onclick: go },
        li.busy.has("new") ? L2("Leyendo…", "Reading…") : L2("Guardar chat", "Save chat"),
      ),
      h("span", {
        class: "muted pf-small",
        text: L2(
          "Solo se guardan los mensajes. Claude te propone una respuesta si te toca.",
          "Only the messages are kept. Claude suggests an answer if it is your turn.",
        ),
      }),
    ),
  );
}
function renderChats() {
  const box = $("#ml-li");
  if (!box) return;
  const all = [...(state.mail?.chats || [])].sort(
    (a, b) => ST_ORDER[chatState(a)] - ST_ORDER[chatState(b)] || String(b.at).localeCompare(String(a.at)),
  );
  const open = all.filter(c => chatState(c) !== "closed"),
    old = all.filter(c => chatState(c) === "closed"),
    hot = chatsWaiting().length,
    at = state.mail?.exportAt;
  box.hidden = !all.length && !(state.settings.mail || []).length;
  if (box.hidden) return;
  box.classList.toggle("hot", !!hot);
  const kept = keepUi(box); // Radar draws again when data changes: what you are typing and where you were stay
  box.replaceChildren(
    ...[
      h(
        "header",
        {},
        h("h3", { text: L2("Mensajes de LinkedIn", "LinkedIn messages") }),
        h("button", { class: "ml-help", type: "button", title: LI_WHY(), "aria-label": LI_WHY(), onclick: () => toast(LI_WHY()) }, "?"),
        hot ? h("span", { class: "Counter hot", text: String(hot) }) : null,
        h("span", { class: "grow" }),
        h(
          "button",
          {
            class: "btn small",
            title: L2("Para una conversación que Radar no ha visto en tu correo", "For a conversation Radar has not seen in your email"),
            onclick: () => {
              li.adding = !li.adding;
              renderChats();
              setTimeout(() => $("#li-new-name")?.focus(), 0);
            },
          },
          li.adding ? L2("Cancelar", "Cancel") : L2("+ Añadir un chat", "+ Add a chat"),
        ),
        h(
          "button",
          { class: "lnk", title: LI_EXPORT(), onclick: importChats },
          at ? L2("Subir otro messages.csv", "Upload another messages.csv") : L2("Subir messages.csv", "Upload messages.csv"),
        ),
      ),
      li.adding ? newChatForm() : null,
      at
        ? h("p", {
            class: "muted pf-small",
            text: L2("Comprobado con el export de LinkedIn ", "Checked against LinkedIn's export ") + fmtShort(new Date(at)),
          })
        : null,
      open.length
        ? h("ul", {}, ...open.map(chatRow))
        : h("p", {
            class: "muted",
            text: all.length
              ? L2("No tienes conversaciones de LinkedIn pendientes.", "No LinkedIn conversations pending.")
              : L2(
                  "Cuando alguien te escriba por LinkedIn, aparecerá aquí al revisar el correo.",
                  "When someone writes to you on LinkedIn, it shows here when you check your email.",
                ),
          }),
      old.length
        ? h(
            "button",
            {
              class: "lnk",
              onclick: () => {
                li.old = !li.old;
                renderChats();
              },
            },
            li.old ? L2("Ocultar cerradas", "Hide closed ones") : L2(`Cerradas (${old.length})`, `Closed (${old.length})`),
          )
        : null,
      li.old && old.length ? h("ul", { class: "ml-li-old" }, ...old.map(chatRow)) : null,
    ].filter(Boolean),
  );
  restoreUi(box, kept);
}
/** Before drawing a part again: the field being typed in (caret included), and how far each scrolling part was scrolled. */
const scroller = el => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement;
};
function keepUi(box) {
  const a = document.activeElement,
    page = scroller(box);
  return {
    k: box.contains(a) ? a.dataset?.k : null,
    s: a?.selectionStart,
    e: a?.selectionEnd,
    at: a?.scrollTop,
    page,
    top: page?.scrollTop,
    scroll: new Map(
      [...box.querySelectorAll("[data-k]")].map(x => [
        x.dataset.k,
        { top: x.scrollTop, end: x.scrollTop + x.clientHeight >= x.scrollHeight - 4 },
      ]),
    ),
  };
}
function restoreUi(box, K) {
  for (const x of box.querySelectorAll("[data-k]")) {
    const was = K.scroll.get(x.dataset.k);
    if (was) x.scrollTop = was.end ? x.scrollHeight : was.top;
    else if (x.classList.contains("ml-li-talk")) x.scrollTop = x.scrollHeight;
  } // a chat opens at its newest message
  if (K.k) {
    const f = box.querySelector(`[data-k="${CSS.escape(K.k)}"]`);
    if (f && !f.disabled) {
      f.focus({ preventScroll: true });
      try {
        f.setSelectionRange(K.s, K.e);
      } catch {}
      if (K.at != null) f.scrollTop = K.at;
    }
  }
  if (K.page && K.top != null) K.page.scrollTop = K.top;
}
/** In an application: its LinkedIn conversations. */
function appChats(a) {
  const cs = (state.mail?.chats || []).filter(c => c.appKey === a.key);
  if (!cs.length) return null;
  return h(
    "div",
    {},
    h("span", { class: "label" }, `LinkedIn · ${cs.length}`),
    ...cs.map(c =>
      h(
        "div",
        { class: "ml-chat ap-chat" },
        h("div", { class: "ml-who" }, h("b", { text: c.name }), stateTag(c), h("time", { text: mailDate(c.at) })),
        c.say ? h("div", { class: "ml-say" }, ...hidden(c.say)) : null,
        chatMeet(c),
        chatThread(c, 3, "a"),
        chatDraft(c),
        h(
          "div",
          { class: "acts" },
          h(
            "button",
            {
              class: "btn small",
              onclick: () => {
                closeLayer();
                setView("mail");
                requestAnimationFrame(() => document.getElementById("chat-" + c.id)?.scrollIntoView({ block: "center" }));
              },
            },
            L2("Ir al chat en Correo", "Go to the chat in Email"),
          ),
        ),
      ),
    ),
  );
}
