/* ---- notes journal ---- */
async function saveNote(n) {
  return write(() => api("/api/notes", { method: "POST", body: JSON.stringify(n) }), T("saved"));
}
function noteBody(text) {
  const el = h("div", { class: "note-b" });
  const parts = String(text).split(/(#[\p{L}\p{N}_-]{2,30})/u);
  for (const part of parts) {
    if (/^#[\p{L}\p{N}_-]{2,30}$/u.test(part)) {
      const tg = part.slice(1).toLowerCase();
      el.append(
        h(
          "span",
          {
            class: "tag",
            onclick: () => {
              state.ntag = tg;
              renderNotes();
            },
          },
          part,
        ),
      );
    } else if (part) el.append(document.createTextNode(part));
  }
  return el;
}
function renderNotes() {
  const sel = $("#n-app"),
    keep = sel.value;
  sel.replaceChildren(
    h("option", { value: "" }, T("noApp")),
    ...[...state.apps.values()]
      .filter(a => OPEN_ST.includes(a.status) || a.key === keep)
      .sort((x, y) => String(x.company).localeCompare(String(y.company)))
      .map(a => h("option", { value: a.key }, `${a.company} · ${a.role}`.slice(0, 70))),
  );
  sel.value = keep;
  $("#n-text").placeholder =
    LANG === "es" ? "¿Qué ha pasado? Una entrevista, una llamada, una idea…" : "What happened? An interview, a call, an idea…";
  $("#nq").placeholder = T("nqPh");
  const tagCount = new Map();
  for (const n of state.notes) for (const t of n.tags || []) tagCount.set(t, (tagCount.get(t) || 0) + 1);
  $("#tags").replaceChildren(
    ...(tagCount.size
      ? [...tagCount]
          .sort((a, b) => b[1] - a[1])
          .map(([t, c]) =>
            h(
              "button",
              {
                "aria-pressed": String(state.ntag === t),
                onclick: () => {
                  state.ntag = state.ntag === t ? null : t;
                  renderNotes();
                },
              },
              `#${t} · ${c}`,
            ),
          )
      : [h("span", { class: "muted", style: "font-size:12px", text: "—" })]),
  );
  $("#ntpl").replaceChildren(
    ...T("tpl").map(([name, body]) =>
      h(
        "button",
        {
          onclick: () => {
            const ta = $("#n-text");
            ta.value = body + (ta.value ? "\n\n" + ta.value : "");
            ta.focus();
          },
        },
        name,
      ),
    ),
  );
  let list = [...state.notes];
  const q = state.nq.trim().toLowerCase();
  if (state.ntag) list = list.filter(n => (n.tags || []).includes(state.ntag));
  if (q) list = list.filter(n => `${n.text} ${state.apps.get(n.appKey)?.company || ""}`.toLowerCase().includes(q));
  list.sort((x, y) => y.pinned - x.pinned || String(y.createdAt).localeCompare(String(x.createdAt)));
  const box = $("#notes-list");
  box.replaceChildren();
  if (!list.length) {
    box.append(h("div", { class: "empty", text: T("noNotes") }));
    return;
  }
  let lastDay = null;
  for (const n of list) {
    const day = n.pinned ? "__pin" : String(n.createdAt).slice(0, 10);
    if (day !== lastDay) {
      box.append(h("div", { class: "nday", text: n.pinned ? T("pinned") : fmtDay(new Date(n.createdAt), { year: "numeric" }) }));
      lastDay = day;
    }
    const a = n.appKey ? state.apps.get(n.appKey) : null;
    box.append(
      h(
        "div",
        { class: "note" + (n.pinned ? " pinned" : "") },
        h(
          "div",
          { class: "note-h" },
          h("span", { text: hm(new Date(n.createdAt)) }),
          a ? h("button", { onclick: () => openApp(a.key) }, `${T("linkedTo")}: ${a.company}`) : null,
          h("span", { class: "sp" }),
          h("button", { onclick: () => saveNote({ ...n, pinned: !n.pinned }) }, n.pinned ? T("unpin") : T("pin")),
          h(
            "button",
            {
              onclick: () => {
                state.nedit = n.id;
                $("#n-text").value = n.text;
                $("#n-app").value = n.appKey || "";
                $("#n-pin").checked = !!n.pinned;
                $("#n-text").focus();
              },
            },
            T("editN"),
          ),
          h(
            "button",
            {
              onclick: ev => {
                const b = ev.currentTarget;
                if (b.dataset.c) {
                  write(() => api("/api/notes/" + encodeURIComponent(n.id), { method: "DELETE" }), T("deleted"));
                } else {
                  b.dataset.c = "1";
                  b.textContent = T("sure");
                  b.style.color = "var(--bad)";
                  setTimeout(() => {
                    if (b.isConnected) {
                      delete b.dataset.c;
                      b.textContent = T("deleteN");
                      b.style.color = "";
                    }
                  }, 3000);
                }
              },
            },
            T("deleteN"),
          ),
        ),
        noteBody(n.text),
      ),
    );
  }
}
