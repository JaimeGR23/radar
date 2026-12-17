/* ---------------- find anything: Ctrl+K ---------------- */
/** Lower case, without accents, so "dueno" finds "dueño" and "lopez" finds "López". */
const fold = s =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
/** The same, letter for letter, so a place found in it is the same place in the original text. */
const foldSame = s =>
  String(s ?? "")
    .split("")
    .map(c => fold(c)[0] || " ")
    .join("");
const fd = { q: "", i: 0, hits: [] };
/** Everything worth finding, as {kind, title, sub, text, go}. Built when the box opens, so it is always current. */
function findPool() {
  const out = [],
    add = (kind, title, sub, text, go, when) =>
      out.push({
        kind,
        title: String(title || ""),
        sub: String(sub || ""),
        raw: String(text || ""),
        text: fold(`${title} ${sub} ${text || ""}`),
        go,
        when: when || "",
      });
  const views = [
    ["overview", L2("Resumen", "Overview")],
    ["calendar", L2("Calendario", "Calendar")],
    ["apps", L2("Candidaturas", "Applications")],
    ["mail", L2("Correo", "Email")],
    ["jobs", L2("Ofertas", "Postings")],
    ["prep", L2("Preparación", "Practice")],
    ["notes", L2("Notas", "Notes")],
    ["insights", L2("Estadísticas", "Insights")],
    ["profile", L2("Tu perfil y documentos", "Your profile and documents")],
  ];
  for (const [v, t] of views) add("go", L2("Ir a ", "Go to ") + t, "", v, () => setView(v));
  add("do", L2("Nueva cita en el calendario", "New event in the calendar"), "", L2("entrevista evento añadir", "interview event add"), () =>
    openEventForm({}),
  );
  add("do", L2("Nueva candidatura", "New application"), "", L2("añadir aplicar", "add apply"), openNewApp);
  if (followDueCount())
    add(
      "do",
      L2("Escribir seguimientos", "Write follow-ups"),
      L2(`${followDueCount()} sin noticias`, `${followDueCount()} quiet`),
      L2("correo recordatorio", "email reminder"),
      () => {
        fu.pick = null;
        openFollowUps();
      },
    );
  add("do", L2("Preguntar a Claude", "Ask Claude"), "", L2("chat ayuda", "chat help"), () => setView("chat"));
  for (const a of state.apps.values()) {
    add(
      "app",
      a.company,
      `${a.role} · ${stLabel(a.status)}`,
      `${a.location || ""} ${a.channel || ""} ${a.contact_person || ""} ${a.notes || ""}`,
      () => openApp(a.key),
      a.date,
    );
    out.at(-1).open = OPEN_ST.includes(a.status);
  }
  for (const e of eventsList())
    if (!e.virtual && e.status !== "cancelled")
      add(
        "event",
        evLabel(e),
        [e.start || e.date ? fmtShort(evStart(e)) : L2("sin fecha", "no date"), appOf(e)?.company].filter(Boolean).join(" · "),
        `${e.with || ""} ${e.where || ""} ${e.notes || ""} ${T("k_" + e.kind)}`,
        () => openEvent(e.id),
        e.start || e.date,
      );
  for (const n of state.notes) {
    const a = state.apps.get(n.appKey),
      line =
        String(n.text || "")
          .split("\n")
          .find(l => l.trim()) || "";
    add(
      "note",
      line.slice(0, 90),
      [fmtShort(new Date(n.createdAt)), a?.company].filter(Boolean).join(" · "),
      `${n.text} ${(n.tags || []).join(" ")}`,
      () => {
        setView("notes");
        state.nq = line.slice(0, 40);
        $("#nq").value = state.nq;
        renderNotes();
      },
      n.createdAt,
    );
  }
  for (const g of mailGroups())
    add(
      "mail",
      g.name,
      [g.role, (g.wait || g.last).subject].filter(Boolean).join(" · "),
      g.items.map(i => `${i.from || ""} ${i.subject || ""} ${i.say || ""}`).join(" "),
      () => openTalk(g.last.id),
      g.last.at,
    );
  for (const c of state.mail?.chats || [])
    add(
      "chat",
      c.name,
      [state.apps.get(c.appKey)?.company, "LinkedIn"].filter(Boolean).join(" · "),
      (c.msgs || [])
        .slice(-6)
        .map(m => m.text)
        .join(" ") +
        " " +
        (c.text || ""),
      () => {
        setView("mail");
        requestAnimationFrame(() => $("#ml-li")?.scrollIntoView({ block: "start", behavior: "smooth" }));
      },
      c.at,
    );
  for (const j of state.jobs || [])
    add(
      "job",
      j.title,
      [j.company, j.location].filter(Boolean).join(" · "),
      j.summary || "",
      () => {
        const ta = trackerAppFor(j),
          u = safeUrl(j.url);
        if (ta) openApp(ta.key);
        else if (u) api("/api/open", posts({ url: u })).catch(e => toast(e.message));
      },
      j.seenAt || j.at,
    );
  for (const [k, p] of Object.entries(state.preps || {}))
    if (p.sheet)
      add(
        "prep",
        L2("Preparación: ", "Preparation: ") + p.company,
        p.role,
        `${p.sheet.summary || ""} ${(p.sheet.questions || []).map(q => q.q).join(" ")} ${(p.sheet.cvTerms || []).map(t => t.term).join(" ")}`,
        () => openPrep(k),
        p.at,
      );
  return out;
}
const FIND_KIND = {
  go: ["", ""],
  do: ["", ""],
  app: ["Candidaturas", "Applications"],
  event: ["Calendario", "Calendar"],
  prep: ["Preparación", "Practice"],
  mail: ["Correo", "Email"],
  chat: ["LinkedIn", "LinkedIn"],
  note: ["Notas", "Notes"],
  job: ["Ofertas", "Postings"],
};
const FIND_ORDER = ["do", "go", "app", "event", "prep", "mail", "chat", "note", "job"];
/** Every word must appear; a word at the start of the title counts most. */
function findRank(pool, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length)
    return [
      ...pool.filter(x => x.kind === "do"),
      ...pool
        .filter(x => x.open)
        .sort((a, b) => String(b.when).localeCompare(String(a.when)))
        .slice(0, 6),
    ];
  const scored = [];
  for (const x of pool) {
    const t = fold(x.title);
    let s = 0,
      ok = true;
    for (const w of words) {
      const at = x.text.indexOf(w);
      if (at < 0) {
        ok = false;
        break;
      }
      s += t.startsWith(w)
        ? 40
        : new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(t)
          ? 25
          : t.includes(w)
            ? 12
            : fold(x.sub).includes(w)
              ? 6
              : 1;
    }
    if (ok) scored.push([s + (x.kind === "app" || x.kind === "go" ? 3 : 0), x]);
  }
  scored.sort((a, b) => b[0] - a[0] || String(b[1].when).localeCompare(String(a[1].when)));
  const per = new Map(),
    keep = [];
  for (const [, x] of scored) {
    const n = per.get(x.kind) || 0;
    if (n < 6) {
      per.set(x.kind, n + 1);
      keep.push(x);
    }
  }
  return keep;
}
/** The matching words in bold. */
function findMark(text, q) {
  const words = fold(q)
    .split(/\s+/)
    .filter(w => w.length > 1);
  if (!words.length) return [text];
  const f = foldSame(text),
    on = new Array(text.length).fill(false);
  for (const w of words) {
    let i = f.indexOf(w);
    while (i >= 0) {
      for (let k = i; k < i + w.length && k < on.length; k++) on[k] = true;
      i = f.indexOf(w, i + w.length);
    }
  }
  const parts = [];
  let cur = "",
    st = on[0];
  for (let i = 0; i < text.length; i++) {
    if (on[i] !== st) {
      parts.push(st ? h("mark", { text: cur }) : cur);
      cur = "";
      st = on[i];
    }
    cur += text[i];
  }
  parts.push(st ? h("mark", { text: cur }) : cur);
  return parts;
}
/** Where a word was found when it is not in the title or the line under it: a few words around it. */
function findWhere(x, q) {
  const words = fold(q)
      .split(/\s+/)
      .filter(w => w.length > 1),
    seen = fold(`${x.title} ${x.sub}`);
  const w = words.find(w => !seen.includes(w));
  if (!w) return "";
  const raw = x.raw.replace(/\s+/g, " "),
    at = foldSame(raw).indexOf(w);
  if (at < 0) return "";
  const a = Math.max(0, raw.lastIndexOf(" ", Math.max(0, at - 18))),
    b = Math.min(raw.length, at + w.length + 60);
  return (a > 0 ? "…" : "") + raw.slice(a, b).trim() + (b < raw.length ? "…" : "");
}
function openFind() {
  if ($("#layer .find")) return;
  closeLayer();
  const pool = findPool();
  fd.q = "";
  fd.i = 0;
  const inp = h("input", {
    type: "text",
    class: "find-in",
    autocomplete: "off",
    spellcheck: "false",
    placeholder: L2(
      "Busca una empresa, una persona, una nota, un correo… o una acción",
      "Search a company, a person, a note, an email… or an action",
    ),
    "aria-label": L2("Buscar", "Search"),
    role: "combobox",
    "aria-expanded": "true",
    "aria-controls": "find-list",
  });
  const list = h("div", { class: "find-list", id: "find-list", role: "listbox" });
  const foot = h(
    "div",
    { class: "find-foot" },
    h("span", {}, h("kbd", { text: "↑" }), h("kbd", { text: "↓" }), L2(" moverse", " move")),
    h("span", {}, h("kbd", { text: L2("Intro", "Enter") }), L2(" abrir", " open")),
    h("span", {}, h("kbd", { text: "Esc" }), L2(" cerrar", " close")),
  );
  const icon = h("span", { class: "find-ico" });
  icon.innerHTML = $("#find-btn svg")?.outerHTML || "";
  const d = h(
    "dialog",
    { class: "find", "aria-label": L2("Buscar en Radar", "Search Radar") },
    h("div", { class: "find-top" }, icon, inp),
    list,
    foot,
  );
  const go = x => {
    closeLayer();
    x.go();
  };
  const paint = () => {
    fd.hits = findRank(pool, fd.q);
    fd.i = Math.min(fd.i, Math.max(0, fd.hits.length - 1));
    const kids = [];
    let last = null;
    if (!fd.hits.length)
      kids.push(
        h("div", {
          class: "find-none",
          text: L2(
            `Nada con «${fd.q}». Prueba con otra palabra, o pregúntale a Claude.`,
            `Nothing for “${fd.q}”. Try another word, or ask Claude.`,
          ),
        }),
        h(
          "button",
          {
            class: "find-row",
            onclick: () => {
              closeLayer();
              setView("chat");
              $("#ch-input").value = fd.q;
            },
          },
          h("span", { class: "find-t", text: L2("Preguntar a Claude: ", "Ask Claude: ") + fd.q }),
        ),
      );
    const kinds = FIND_ORDER.filter(k => fd.hits.some(x => x.kind === k)),
      order = kinds.flatMap(k => fd.hits.filter(x => x.kind === k));
    fd.hits = order;
    order.forEach((x, i) => {
      const head = x.kind === "go" || x.kind === "do" ? L2("Acciones", "Actions") : L2(...FIND_KIND[x.kind]);
      if (head !== last) {
        kids.push(h("div", { class: "find-g", text: head }));
        last = head;
      }
      const row = h(
        "button",
        {
          class: "find-row" + (i === fd.i ? " on" : ""),
          role: "option",
          "aria-selected": String(i === fd.i),
          id: "find-" + i,
          onclick: () => go(x),
          onmousemove: () => {
            if (fd.i !== i) {
              fd.i = i;
              mark();
            }
          },
        },
        h("span", { class: "find-t" }, ...findMark(x.title, fd.q)),
        x.sub ? h("span", { class: "find-s" }, ...findMark(x.sub, fd.q)) : null,
        (w => (w ? h("span", { class: "find-w" }, ...findMark(w, fd.q)) : null))(findWhere(x, fd.q)),
      );
      kids.push(row);
    });
    list.replaceChildren(...kids);
    mark();
  };
  const mark = () => {
    list.querySelectorAll(".find-row[role=option]").forEach((r, i) => {
      r.classList.toggle("on", i === fd.i);
      r.setAttribute("aria-selected", String(i === fd.i));
    });
    const on = list.querySelector(`#find-${fd.i}`);
    on?.scrollIntoView({ block: "nearest" });
    inp.setAttribute("aria-activedescendant", on ? on.id : "");
  };
  inp.addEventListener("input", () => {
    fd.q = inp.value;
    fd.i = 0;
    paint();
  });
  inp.addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = fd.hits.length;
      if (n) {
        fd.i = (fd.i + (e.key === "ArrowDown" ? 1 : n - 1)) % n;
        mark();
      }
    } else if (e.key === "Enter") {
      e.preventDefault();
      const x = fd.hits[fd.i];
      if (x) go(x);
      else if (fd.q.trim()) {
        closeLayer();
        setView("chat");
        $("#ch-input").value = fd.q;
      }
    }
  });
  d.addEventListener("cancel", e => {
    e.preventDefault();
    closeLayer();
  });
  outside(d, closeLayer);
  $("#layer").append(d);
  try {
    d.showModal();
  } catch {
    d.setAttribute("open", "");
  }
  paint();
  inp.focus();
}
document.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === "k" || e.key === "K")) {
    e.preventDefault();
    if ($("#layer .find")) closeLayer();
    else openFind();
  }
});
$("#find-btn").onclick = openFind;
if (/Mac/i.test(navigator.platform || navigator.userAgent)) {
  $("#find-btn .find-k").textContent = "⌘K";
  $("#find-btn").title = "⌘K";
}
