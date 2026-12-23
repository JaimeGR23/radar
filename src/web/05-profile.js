/* ---------------- profile: what Radar knows about you, and how to tell it more ---------------- */
const TOPIC_UI = () =>
  LANG === "es"
    ? {
        basics: ["Dónde vives y cómo te mueves", "Pueblo o ciudad, carnet, coche"],
        now: ["Tu situación ahora", "Si trabajas, cuándo podrías empezar"],
        experience: ["Experiencia", "En qué has trabajado y cuánto tiempo"],
        education: ["Estudios y cursos", "También los cursos cortos"],
        skills: ["Lo que se te da bien", "Programas, máquinas, trato con la gente"],
        languages: ["Idiomas", "Y cómo te defiendes en cada uno"],
        enjoy: ["Lo que te gusta", "Y lo que no, en un trabajo"],
        conditions: ["Tus condiciones", "Horario, sueldo, contrato, distancia"],
        limits: ["Lo que no aceptarías", "Para no enseñártelo"],
        contact: ["Datos de contacto", "Teléfono y correo, para tu CV"],
        about: ["Algo más", "Cualquier otra cosa que ayude"],
      }
    : {
        basics: ["Where you live and how you travel", "Town, driving licence, car"],
        now: ["Your situation now", "If you are working, when you could start"],
        experience: ["Experience", "What jobs you have had and for how long"],
        education: ["Studies and courses", "Short courses count too"],
        skills: ["What you are good at", "Programs, machines, dealing with people"],
        languages: ["Languages", "And how well you manage in each"],
        enjoy: ["What you like", "And what you do not, in a job"],
        conditions: ["Your conditions", "Hours, pay, contract, distance"],
        limits: ["What you would not accept", "So you do not see it"],
        contact: ["Contact details", "Phone and email, for your CV"],
        about: ["Anything else", "Whatever may help"],
      };
const L2 = (es, en) => (LANG === "es" ? es : en);
/** Start a fresh conversation, with the profile in view so it fills in as they answer. */
async function talk(msg) {
  if (chat.busy) return toast(L2("Claude está respondiendo, espera un momento", "Claude is answering, one moment"));
  chat.turns = [];
  chat.sessionId = null;
  chat.proposals = {};
  chat.mode = "chat";
  saveChat();
  api("/api/settings", { method: "POST", body: JSON.stringify({ language: LANG }) }).catch(() => {});
  if (innerWidth > 1100) setView("profile");
  askClaude(msg);
}
const interview = () =>
  talk(
    state.feat.setup
      ? L2("Hazme las preguntas para conocerme y buscarme trabajo.", "Ask me the questions to get to know me and find me a job.")
      : L2("Sigue con las preguntas para completar mi perfil.", "Go on with the questions to complete my profile."),
  );
function pickCv() {
  const inp = h("input", { type: "file", accept: ".pdf,.docx,.odt,.txt,.png,.jpg,.jpeg", style: "display:none" });
  document.body.append(inp);
  inp.addEventListener("change", async () => {
    const f = inp.files[0];
    inp.remove();
    if (!f) return;
    try {
      toast(L2("Guardando tu CV…", "Saving your CV…"));
      const r = await fetch("/api/upload?name=" + encodeURIComponent(f.name), { method: "POST", headers: { "x-radar": "1" }, body: f });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      talk(
        L2(
          `Este es mi CV: ${d.path}. Léelo, rellena mi perfil y pregúntame lo que falte.`,
          `This is my CV: ${d.path}. Read it, fill in my profile and ask me what is missing.`,
        ),
      );
    } catch (e) {
      toast(e.message);
    }
  });
  inp.click();
}
async function openImport() {
  const list = h(
    "div",
    { style: "display:flex;flex-direction:column;gap:10px" },
    h("div", {
      class: "muted",
      text: L2("Buscando en tu ordenador… Puede tardar unos segundos.", "Looking on your computer… This can take a few seconds."),
    }),
  );
  const copy = async (dir, btn) => {
    btn.disabled = true;
    btn.textContent = L2("Copiando…", "Copying…");
    try {
      const r = await api("/api/import", { method: "POST", body: JSON.stringify({ dir }) });
      closeLayer();
      await load();
      toast(L2(`Copiado. ${r.apps} candidaturas`, `Copied. ${r.apps} applications`));
      talk(
        L2(
          `Ya usaba ai-job-search y mis datos están copiados aquí: ${r.files.join(", ")}. Léelos, rellena mi perfil y mi búsqueda, y pregúntame solo lo que falte o pueda haber cambiado.`,
          `I already used ai-job-search and my data is copied here: ${r.files.join(", ")}. Read it, fill in my profile and my search, and ask me only what is missing or may have changed.`,
        ),
      );
    } catch (e) {
      toast(e.message);
      btn.disabled = false;
      btn.textContent = L2("Copiar", "Copy");
    }
  };
  const row = f =>
    h(
      "div",
      { class: "box", style: "padding:12px" },
      h("b", { text: f.name || L2("Datos encontrados", "Data found") }),
      h("div", { class: "muted", style: "font-size:12px;word-break:break-all;margin:4px 0 10px", text: f.dir }),
      h("button", { class: "btn primary", onclick: e => copy(f.dir, e.currentTarget) }, L2("Copiar estos datos", "Copy this data")),
    );
  const none = () =>
    h("div", {
      text: L2("Ahí no hay datos de ai-job-search. Prueba con otra carpeta.", "There is no ai-job-search data there. Try another folder."),
    });
  drawer(
    L2("Traer mis datos de ai-job-search", "Bring my data from ai-job-search"),
    null,
    h("p", {
      text: L2(
        "Copio tu perfil, tus candidaturas y tus documentos. La carpeta original no se toca.",
        "I copy your profile, applications and documents. The original folder is not changed.",
      ),
    }),
    list,
    h(
      "button",
      {
        class: "btn",
        style: "margin-top:12px",
        onclick: async () => {
          try {
            const r = await api("/api/import/pick", { method: "POST", body: "{}" });
            if (r.dir) list.replaceChildren(r.found ? row(r.found) : none());
          } catch (e) {
            toast(e.message);
          }
        },
      },
      L2("Está en otra carpeta…", "It is in another folder…"),
    ),
  );
  try {
    const { found } = await api("/api/import/find", { method: "POST", body: "{}" });
    if (list.isConnected)
      list.replaceChildren(
        ...(found.length
          ? found.map(row)
          : [
              h("div", {
                text: L2("No la he encontrado sola. Dime tú en qué carpeta está.", "I could not find it by myself. Show me the folder."),
              }),
            ]),
      );
  } catch (e) {
    toast(e.message);
  }
}
function privacyCard() {
  return h(
    "section",
    { class: "pf-sec pf-priv" },
    h("h2", {}, ic("lock"), L2("Radar guarda tus datos solo en este ordenador", "Radar stores your data only on this computer")),
    h("p", {
      text: L2(
        "Radar no tiene cuentas ni servidores, y quien lo hizo no puede ver nada tuyo.",
        "Radar has no accounts and no servers, and whoever made it cannot see anything of yours.",
      ),
    }),
    h("p", {
      class: "muted",
      text: L2(
        "Para ayudarte, Claude tiene que leer lo que le cuentas, tu perfil y las ofertas: eso se envía a Anthropic, la empresa de Claude, con tu propia cuenta y según sus condiciones. Si conectas tu correo, también los correos que parecen de trabajo. A las páginas de empleo solo les llega el oficio y el lugar que buscas.",
        "To help you, Claude has to read what you tell it, your profile and the postings: that is sent to Anthropic, the company behind Claude, with your own account and under its terms. If you connect your mailbox, so are the emails that look job-related. Job sites only receive the job and place you search for.",
      ),
    }),
    h(
      "button",
      { class: "btn small", onclick: () => api("/api/folder", { method: "POST", body: "{}" }).catch(e => toast(e.message)) },
      L2("Ver la carpeta con mis datos", "Show the folder with my data"),
    ),
  );
}
/** Sites that cannot be searched automatically: open them with the search already written. */
function siteLinks() {
  const P = state.search || {},
    q = P.jobs?.[0];
  if (!q) return null;
  const e = encodeURIComponent,
    place = (P.places?.[0] || "").split(",")[0],
    spain = /espa|spain/i.test((P.places || []).join(" "));
  const sites = [
    ["Google", `https://www.google.com/search?udm=8&q=${e(`${L2("empleo", "jobs")} ${q} ${place}`)}`],
    ["Indeed", `https://${spain ? "es" : "www"}.indeed.com/jobs?q=${e(q)}&l=${e(place)}`],
    ...(spain ? [["InfoJobs", `https://www.infojobs.net/jobsearch/search-results/list.xhtml?keyword=${e(q)}`]] : []),
  ];
  const S = state.sites,
    mine = S?.sites?.length ? S.sites.filter(x => !x.auto) : null;
  const again = state.feat.claude
    ? h(
        "button",
        {
          class: "lnk",
          style: "font-size:12px",
          title: L2(
            "Claude vuelve a buscar en internet qué webs tienen más ofertas de lo que buscas",
            "Claude looks up again which sites carry the most postings for what you want",
          ),
          onclick: async e => {
            e.target.disabled = true;
            e.target.textContent = L2("Mirando…", "Looking…");
            try {
              await api("/api/sites", { method: "POST" });
              await load();
            } catch (err) {
              toast(say(err.message));
            }
            renderProfile();
          },
        },
        L2("Elegir webs otra vez", "Choose sites again"),
      )
    : null;
  if (mine)
    return h(
      "div",
      { class: "pf-sites" },
      h("span", {
        class: "muted",
        text: L2("Webs que Claude recomienda para esto (ábrelas tú):", "Sites Claude recommends for this (open them yourself):"),
      }),
      ...(mine.length ? mine : []).map(x => h("a", { class: "btn small", href: x.url, title: x.why }, x.name)),
      again,
    );
  return h(
    "div",
    { class: "pf-sites" },
    h("span", { class: "muted", text: L2("Mira también en:", "Look here too:") }),
    ...sites.map(([n, u]) => h("a", { class: "btn small", href: u }, n)),
    again,
  );
}
function startCard() {
  const ready = state.feat.claude,
    opt = (icon, t, sub, fn) =>
      h(
        "button",
        { class: "pf-opt", disabled: !ready, onclick: fn },
        ic(icon),
        h("b", { text: t }),
        h("span", { class: "muted", text: sub }),
      );
  return h(
    "div",
    { class: "card pf-start" },
    h("h1", { text: L2("Hola. Vamos a encontrarte trabajo.", "Hi. Let's find you a job.") }),
    h("p", {
      class: "muted",
      text: L2(
        "No hace falta saber de ordenadores. Claude te pregunta, tú contestas como hablas, y él busca y ordena las ofertas por ti.",
        "You do not need to know about computers. Claude asks, you answer in your own words, and it finds and sorts the postings for you.",
      ),
    }),
    h("div", { class: "pf-step" }, h("b", { text: "1. " + L2("Conecta Claude", "Connect Claude") }), connectCard()),
    h(
      "div",
      { class: "pf-step" },
      h("b", { text: "2. " + L2("Elige cómo empezar", "Choose how to start") }),
      h(
        "div",
        { class: "pf-opts" },
        opt(
          "chat",
          L2("Hazme preguntas", "Ask me questions"),
          L2("Unos 10 minutos. Puedes parar cuando quieras.", "About 10 minutes. Stop whenever you want."),
          interview,
        ),
        opt(
          "doc",
          L2("Tengo un CV", "I have a CV"),
          L2("Lo lee y solo pregunta lo que falte.", "It reads it and asks only what is missing."),
          pickCv,
        ),
        opt(
          "box",
          L2("Ya usaba ai-job-search", "I already used ai-job-search"),
          L2("Trae lo que ya tenías. Si no te suena, elige otra.", "Brings over what you had. If you do not know it, choose another."),
          openImport,
        ),
      ),
    ),
    h(
      "button",
      { class: "lnk", onclick: openProfile },
      L2("Prefiero escribirlo yo, sin Claude", "I prefer to write it myself, without Claude"),
    ),
  );
}
/* ---- icons (one stroke style everywhere) ---- */
const IC = {
  edit: "M11.5 2.5l2 2L6 12l-2.7.7L4 10z",
  pin: "M8 14.5s4.8-4.3 4.8-8A4.8 4.8 0 0 0 3.2 6.5c0 3.7 4.8 8 4.8 8zM8 8.3a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z",
  clock: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 4.8V8l2.2 1.5",
  mail: "M2 4h12v8.5H2zM2.3 4.5L8 9l5.7-4.5",
  cam: "M2 5h2.7l1-1.5h4.6l1 1.500H14v7.500H2zM8 10.8a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z",
  doc: "M4 1.800h5.500L12.500 5v9.200H4zM9.300 2v3.200h3M6 8.300h4.500M6 10.800h4.500",
  chat: "M2 3h12v8H7.500L4.500 13.500V11H2z",
  box: "M2.500 5L8 2l5.500 3v6L8 14l-5.500-3zM2.500 5L8 8l5.500-3M8 8v6",
  lock: "M4 7.300h8v6.200H4zM5.500 7.300V5a2.500 2.500 0 0 1 5 0v2.300",
  plus: "M8 3.500v9M3.500 8h9",
  coin: "M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM10 5.800C9.500 5.200 8.800 5 8 5c-1 0-1.900.5-1.900 1.400C6.100 8.500 10 7.400 10 9.600 10 10.500 9 11 8 11c-.9 0-1.700-.3-2.200-1M8 4v8",
};
const ic = n => {
  const s = h("span", { class: "ic", "aria-hidden": "true" });
  s.innerHTML = `<svg viewBox="0 0 16 16"><path d="${IC[n]}"/></svg>`;
  return s;
};
/* ---- the profile page ---- */
const COLS = () => {
  const kv = [L2("Dato", "What"), L2("Respuesta", "Answer")];
  return {
    experience: [L2("Puesto", "Job"), L2("Empresa", "Company"), L2("Fechas", "Dates"), L2("Qué hacías", "What you did")],
    education: [L2("Estudios", "Studies"), L2("Centro", "School"), L2("Fechas", "Dates")],
    languages: [L2("Idioma", "Language"), L2("Nivel", "Level")],
    basics: kv,
    now: kv,
    conditions: kv,
    contact: kv,
  };
};
/** The lines of a topic, each one split into its columns. */
const rowsOf = (id, n = COLS()[id]?.length || 1) =>
  String((state.topics || []).find(t => t.id === id)?.text || "")
    .split("\n")
    .filter(l => l.trim() && !/^[\s|:-]+$/.test(l))
    .map(l => {
      const p = l
        .replace(/^\s*[-*•]\s+/, "")
        .replace(/\*\*|`/g, "")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/^\s*\||\|\s*$/g, "")
        .split("|")
        .map(x => x.trim());
      return p.length > n ? [...p.slice(0, n - 1), p.slice(n - 1).join(", ")] : p;
    })
    .filter(r => r.some(Boolean));
const kvRow = r => {
  if (r[1]) return r;
  const m = /^([^:]{2,30}):\s+(.+)$/.exec(r[0]);
  return m ? [m[1], m[2]] : ["", r[0]];
};
function editTopic(id) {
  const [title, hint] = TOPIC_UI()[id],
    cols = COLS()[id] || [title],
    free = id === "about",
    list = h("div", { class: "ed-list" });
  const add = (r = []) => {
    const el = h(
      "div",
      { class: "ed-row" + (cols.length > 2 ? " tall" : "") },
      ...cols.map((c, i) => {
        const f = h(i === 3 ? "textarea" : "input", { "aria-label": c, placeholder: c, ...(i === 3 ? { rows: 3 } : { type: "text" }) });
        f.value = r[i] || "";
        return f;
      }),
      h("button", { class: "btn small", onclick: () => el.remove() }, L2("Quitar", "Remove")),
    );
    list.append(el);
    return el;
  };
  const ta = free ? h("textarea", { rows: 10, "aria-label": title }) : null;
  if (ta) ta.value = (state.topics || []).find(t => t.id === id)?.text || "";
  else {
    const rows = rowsOf(id).map(r => (cols.length === 2 && id !== "languages" ? kvRow(r) : r));
    rows.forEach(r => add(r));
    if (!rows.length) add();
  }
  const save = async () => {
    const text = free
      ? ta.value
      : [...list.children]
          .map(r => [...r.querySelectorAll("input,textarea")].map(f => f.value.replace(/\s*[|\n]\s*/g, " ").trim()))
          .filter(r => r.some(Boolean))
          .map(r => r.join(" | ").replace(/( \| )+$/, ""))
          .join("\n");
    if (await write(() => api("/api/profile", { method: "POST", body: JSON.stringify({ facts: { [id]: text } }) }), T("saved")))
      closeLayer();
  };
  drawer(
    title,
    null,
    h("p", { class: "muted", style: "margin:0", text: hint }),
    free ? ta : list,
    free
      ? null
      : h(
          "button",
          { class: "btn small", style: "align-self:flex-start", onclick: () => add().querySelector("input").focus() },
          ic("plus"),
          L2("Añadir otra línea", "Add another line"),
        ),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: closeLayer }, T("cancel")),
      state.feat.claude
        ? h(
            "button",
            {
              class: "btn",
              style: "margin-left:auto",
              onclick: () => {
                closeLayer();
                talk(L2(`Pregúntame sobre esto: ${title.toLowerCase()}.`, `Ask me about this: ${title.toLowerCase()}.`));
              },
            },
            ic("chat"),
            L2("Que me pregunte Claude", "Let Claude ask me"),
          )
        : null,
    ),
  );
}
function pickPhoto(then) {
  const inp = h("input", { type: "file", accept: "image/*", style: "display:none" });
  document.body.append(inp);
  inp.addEventListener("change", async () => {
    const f = inp.files[0];
    inp.remove();
    if (!f) return;
    try {
      const b = await createImageBitmap(f),
        s = Math.min(b.width, b.height),
        c = document.createElement("canvas");
      c.width = c.height = 480;
      c.getContext("2d").drawImage(b, (b.width - s) / 2, Math.max(0, (b.height - s) / 3), s, s, 0, 0, 480, 480);
      const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.88)),
        r = await fetch("/api/photo", { method: "POST", headers: { "x-radar": "1" }, body: blob });
      if (!r.ok) throw new Error();
      await load();
      then?.();
    } catch (e) {
      toast(L2("Esa foto no se ha podido usar. Prueba con una JPG o PNG.", "That picture could not be used. Try a JPG or PNG."));
    }
  });
  inp.click();
}
let tidying = false,
  tidied = false;
async function tidyProfile() {
  tidying = tidied = true;
  renderProfile();
  try {
    await api("/api/profile/tidy", { method: "POST", body: JSON.stringify({ lang: LANG }) });
    await load();
  } catch (e) {
    toast(e.message);
  }
  tidying = false;
  renderProfile();
}
function renderProfile() {
  const box = $("#profile-body");
  if (!state.loaded) return;
  if (state.feat.setup) {
    box.replaceChildren(startCard(), privacyCard());
    return;
  }
  if (state.untidy && state.feat.claude && !tidied) {
    tidyProfile();
    return;
  }
  const P = state.search || {},
    jobs = P.jobs || [],
    U = TOPIC_UI(),
    has = id => rowsOf(id).length > 0,
    on = Object.entries(state.portals || {})
      .filter(([, v]) => v)
      .map(([k]) => PORTAL_NAMES()[k]);
  const missing = (state.topics || []).filter(t => t.id !== "about" && !has(t.id)).map(t => t.id);
  const pen = (label, fn) =>
    h(
      "button",
      { class: "pf-pen", title: L2("Cambiar", "Edit"), "aria-label": `${L2("Cambiar", "Edit")}: ${label}`, onclick: fn },
      ic("edit"),
    );
  const sec = (id, title, ...body) =>
    h(
      "section",
      { class: "pf-sec" },
      h(
        "div",
        { class: "pf-sh" },
        h("h2", { text: title }),
        pen(title, () => editTopic(id)),
      ),
      ...body,
    );
  const line = id =>
    h(
      "ol",
      { class: "pf-time" },
      ...rowsOf(id).map(([a, b, c, d]) =>
        h(
          "li",
          {},
          h("div", { class: "pf-tt" }, h("b", { text: a }), c ? h("span", { class: "pf-when", text: c }) : null),
          b ? h("div", { class: "muted", text: b }) : null,
          d ? h("p", { text: d }) : null,
        ),
      ),
    );
  const list = id => h("ul", { class: "pf-ideas" }, ...rowsOf(id, 1).map(r => h("li", { text: r[0] })));
  const facts = id =>
    h(
      "dl",
      { class: "pf-facts" },
      ...rowsOf(id)
        .map(kvRow)
        .map(([k, v]) => h("div", {}, k ? h("dt", { text: k }) : null, h("dd", { text: v }))),
    );
  const chips = a => h("div", { class: "pf-chips" }, ...a.map(x => h("span", { text: x })));
  const level = t =>
    /nativ|matern|bilin|c2/i.test(t)
      ? 5
      : /c1|fluid|fluent|avanz|advanc/i.test(t)
        ? 4
        : /b2|alto|upper|bien|good/i.test(t)
          ? 3
          : /b1|medio|interm/i.test(t)
            ? 2
            : /a1|a2|b[aá]sic|poco/i.test(t)
              ? 1
              : 0;
  const langs = () =>
    h(
      "div",
      { class: "pf-langs" },
      ...rowsOf("languages").map(([a, b]) => {
        const n = level(b || a);
        return h(
          "div",
          {},
          h("div", {}, h("b", { text: a }), b ? h("span", { class: "muted", text: b }) : null),
          n
            ? h("div", { class: "pf-lv", "aria-hidden": "true" }, ...[1, 2, 3, 4, 5].map(i => h("i", { class: i <= n ? "on" : "" })))
            : null,
        );
      }),
    );
  const basics = rowsOf("basics").map(kvRow),
    now = rowsOf("now").map(kvRow),
    place = (basics.find(([k]) => /vive|ciudad|localidad|residen|ubicaci|lugar|pueblo|town|city|live|location/i.test(k)) ||
      basics[0] ||
      [])[1],
    work = rowsOf("experience"),
    job = work.find(r => r[1] && now.some(n => n[1]?.includes(r[1]))) || work[0],
    mail = rowsOf("contact")
      .map(kvRow)
      .map(r => r[1]);
  const initials = (P.name || "?")
    .split(/\s+/)
    .slice(0, 2)
    .map(x => x[0])
    .join("")
    .toUpperCase();
  const photo = h(
    "button",
    {
      class: "pf-photo",
      title: L2("Cambiar la foto", "Change the picture"),
      "aria-label": L2("Cambiar la foto", "Change the picture"),
      onclick: () => pickPhoto(),
    },
    state.photo ? h("img", { src: "/api/photo?" + state.photo, alt: "" }) : h("span", { text: initials }),
    h("i", {}, ic("cam")),
  );
  const bit = (i, t) => (t ? h("span", {}, ic(i), h("span", { text: t })) : null);
  box.replaceChildren(
    h(
      "header",
      { class: "pf-hero" },
      h("div", { class: "pf-band", "aria-hidden": "true" }),
      h(
        "div",
        { class: "pf-id" },
        photo,
        h(
          "div",
          { class: "pf-who" },
          h("h1", { text: P.name || L2("Tu perfil", "Your profile") }),
          job ? h("div", { class: "pf-job", text: [job[0], job[1]].filter(Boolean).join(" · ") }) : null,
          h(
            "div",
            { class: "pf-bits" },
            bit("pin", place),
            bit("clock", now[0]?.[1]),
            bit("mail", mail.find(x => x?.includes("@")) || mail[0]),
          ),
        ),
        state.feat.claude
          ? h(
              "div",
              { class: "pf-do" },
              h(
                "button",
                { class: "btn primary", onclick: interview },
                ic("chat"),
                missing.length ? L2("Completar con Claude", "Complete it with Claude") : L2("Repasar con Claude", "Go over it with Claude"),
              ),
              h("button", { class: "btn", onclick: pickCv }, ic("doc"), L2("Leer un CV", "Read a CV")),
            )
          : null,
      ),
    ),
    ...(tidying
      ? [
          h("div", {
            class: "pf-note",
            text: L2(
              "Claude está ordenando tu perfil. Tarda alrededor de un minuto.",
              "Claude is tidying your profile. It takes about a minute.",
            ),
          }),
        ]
      : []),
    ...(state.feat.claude ? [] : [connectCard()]),
    ...(missing.length && !tidying
      ? [
          h(
            "div",
            { class: "pf-miss" },
            h("b", { text: L2("Me falta saber", "I still need to know") }),
            ...missing.map(id => h("button", { title: U[id][1], onclick: () => editTopic(id) }, ic("plus"), U[id][0])),
          ),
        ]
      : []),
    h(
      "div",
      { class: "pf-cols" },
      h(
        "div",
        {},
        h(
          "section",
          { class: "pf-sec pf-want" },
          h(
            "div",
            { class: "pf-sh" },
            h("h2", { text: L2("Trabajo que busco", "The job I want") }),
            pen(L2("Trabajo que busco", "The job I want"), state.feat.ownProfile ? openProfile : openScrapeCfg),
          ),
          chips(jobs.slice(0, 10)),
          jobs.length > 10
            ? h(
                "details",
                {},
                h("summary", { text: L2(`Ver ${jobs.length - 10} más`, `See ${jobs.length - 10} more`) }),
                chips(jobs.slice(10)),
              )
            : null,
          h(
            "div",
            { class: "pf-bits" },
            bit(
              "pin",
              [
                ...(P.places || []).slice(0, 5),
                ...((P.places || []).length > 5 ? [L2(`${P.places.length - 5} lugares más`, `${P.places.length - 5} more places`)] : []),
                ...(P.remote ? [L2("en remoto", "remote")] : []),
              ].join(" · "),
            ),
          ),
          on.length && jobs.length
            ? h("div", { class: "muted pf-small", text: L2("Radar busca solo en ", "Radar searches by itself on ") + on.join(", ") })
            : h("div", {
                class: "muted pf-small",
                text: L2(
                  "Cuando le digas a Claude qué trabajo buscas, aparece aquí.",
                  "Once you tell Claude what job you want, it shows here.",
                ),
              }),
          siteLinks(),
        ),
        has("experience") ? sec("experience", L2("Experiencia", "Experience"), line("experience")) : null,
        has("education") ? sec("education", L2("Formación", "Education"), line("education")) : null,
        has("enjoy") || has("limits")
          ? h(
              "div",
              { class: "pf-two" },
              has("enjoy") ? sec("enjoy", U.enjoy[0], list("enjoy")) : null,
              has("limits") ? sec("limits", U.limits[0], list("limits")) : null,
            )
          : null,
        has("about") ? sec("about", L2("Algo más", "Anything else"), list("about")) : null,
      ),
      h(
        "aside",
        {},
        has("skills") ? sec("skills", U.skills[0], chips(rowsOf("skills", 1).map(r => r[0]))) : null,
        has("languages") ? sec("languages", U.languages[0], langs()) : null,
        ...["conditions", "now", "basics", "contact"].filter(has).map(id => sec(id, U[id][0], facts(id))),
        photoCard(),
        contactsCard(),
        lookCard(),
        h(
          "section",
          { class: "pf-sec" },
          h("div", { class: "pf-sh" }, h("h2", { text: "Radar" })),
          h(
            "div",
            { class: "pf-links" },
            h("button", { class: "lnk", onclick: openAlerts }, L2("Avisos de ofertas nuevas", "Alerts for new postings")),
            h("button", { class: "lnk", onclick: openMailboxes }, L2("Correo para las respuestas", "Email for the answers")),
            h("button", { class: "lnk", onclick: openBackup }, L2("Copia de seguridad", "Backup")),
            state.feat.ownProfile && state.feat.claude
              ? h("button", { class: "lnk", onclick: openImport }, L2("Traer datos de ai-job-search", "Bring data from ai-job-search"))
              : null,
            state.oldFiles
              ? h(
                  "button",
                  {
                    class: "lnk",
                    onclick: () => {
                      if (
                        confirm(
                          L2(
                            `Se borrarán ${state.oldFiles} documentos de candidaturas que ya te rechazaron. Las candidaturas se quedan. ¿Los borro?`,
                            `${state.oldFiles} documents of applications that were already rejected will be deleted. The applications stay. Delete them?`,
                          ),
                        )
                      )
                        write(() => api("/api/tidy", { method: "POST", body: "{}" }), T("deleted"));
                    },
                  },
                  L2(`Borrar ${state.oldFiles} documentos de rechazadas`, `Delete ${state.oldFiles} documents of rejected ones`),
                )
              : null,
            updateLine(),
          ),
        ),
      ),
    ),
    privacyCard(),
  );
}
function photoCard() {
  const c = h("input", { type: "checkbox", id: "cv-photo" }),
    save = v => write(() => api("/api/settings", posts({ cvPhoto: v })), T("saved"));
  c.checked = !!state.settings.cvPhoto;
  c.onchange = () => {
    if (c.checked && !state.photo) {
      c.checked = false;
      pickPhoto(() => save(true));
    } else save(c.checked);
  };
  return h(
    "section",
    { class: "pf-sec" },
    h("div", { class: "pf-sh" }, h("h2", { text: L2("Foto en los CV", "Picture on CVs") })),
    h("label", { class: "dv-chk", for: "cv-photo" }, c, L2("Poner mi foto en los CV", "Put my picture on my CVs")),
    h("p", {
      class: "muted pf-small",
      style: "margin:8px 0 0",
      text: L2(
        "Vale para los CV nuevos. En España ayuda en hostelería, tiendas y trato con clientes. En informática, Reino Unido o Estados Unidos, mejor sin foto. En cada CV verás qué aconseja Claude y podrás cambiarlo.",
        "Applies to new CVs. In Spain it helps in hospitality, shops and work with customers. In software, the UK or the US, better without. Each CV shows what Claude advises, and you can change it there.",
      ),
    }),
  );
}
/** Once after an update: what the new version brings (src/changes.ts), also the versions skipped. */
function showNews() {
  const list = state.news || [];
  if (!list.length) return;
  state.news = [];
  api("/api/news/seen", posts({})).catch(() => {});
  drawer(
    L2("Novedades de Radar", "What's new in Radar"),
    L2(`Ahora tienes la versión ${state.app?.version || ""}`, `You now have version ${state.app?.version || ""}`),
    ...list.map(c =>
      h(
        "div",
        { class: "nt-sec news" },
        list.length > 1 ? h("h3", { text: L2("Versión ", "Version ") + c.version }) : null,
        h("ul", {}, ...c.lines.map(l => h("li", { text: l }))),
      ),
    ),
  );
}
function updateLine() {
  const u = state.app?.update || {},
    t = {
      checking: L2("buscando una versión nueva", "looking for a new version"),
      downloading: L2("descargando la versión nueva", "downloading the new version"),
      ready: L2("la versión nueva se usará al volver a abrir Radar", "the new version starts when you open Radar again"),
      latest: L2("es la última", "it is the latest"),
      private: L2("todavía no hay versiones publicadas", "no published versions yet"),
      move: L2(
        "para que se actualice sola, cierra Radar y arrástralo a Aplicaciones",
        "to update by itself, close Radar and drag it to Applications",
      ),
      error: L2("no se ha podido actualizar", "it could not update"),
    }[u.state];
  return h("div", { class: "muted pf-small", text: `${L2("Versión", "Version")} ${state.app?.version || ""}${t ? ": " + t : ""}` });
}

/* ---- CV, letter, message and the posting itself, seen inside the app ---- */
const making = new Map(),
  posts = b => ({ method: "POST", body: JSON.stringify(b) });
const docKeyOf = j => j.docKey || j.seenKey || j.key;
async function pdfInto(box, path) {
  box.replaceChildren(h("div", { class: "dv-wait", text: L2("Abriendo…", "Opening…") }));
  try {
    const lib = await import("/pdf.mjs");
    lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";
    const r = await fetch("/api/file?path=" + encodeURIComponent(path));
    if (!r.ok) throw new Error(L2("El documento ya no está.", "The document is gone."));
    const pdf = await lib.getDocument({ data: await r.arrayBuffer(), isEvalSupported: false }).promise,
      pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i),
        v = p.getViewport({ scale: (794 / p.getViewport({ scale: 1 }).width) * Math.max(1.5, devicePixelRatio) }),
        c = h("canvas", { class: "dv-page", role: "img", "aria-label": `${i}/${pdf.numPages}` });
      c.width = v.width;
      c.height = v.height;
      await p.render({ canvasContext: c.getContext("2d"), viewport: v }).promise;
      pages.push(c);
    }
    box.replaceChildren(...pages);
  } catch (e) {
    box.replaceChildren(h("div", { class: "dv-wait", text: e.message }));
  }
}
function viewer(title, sub) {
  const d = h("dialog", { class: "dv", "aria-label": title }),
    body = h("div", { class: "dv-in" });
  d.append(
    h(
      "div",
      { class: "dr-h" },
      h("div", { style: "min-width:0;flex:1" }, sub ? h("div", { class: "label", text: sub }) : null, h("h2", { text: title })),
      h("button", { class: "icon-btn", onclick: closeLayer, "aria-label": L2("Cerrar", "Close") }, "✕"),
    ),
    body,
  );
  d.addEventListener("cancel", e => {
    e.preventDefault();
    closeLayer();
  });
  outside(d, closeLayer);
  openDrawerApp = null;
  $("#layer").replaceChildren(d);
  d.showModal();
  return body;
}
const savePdfAs = async (b, btn) => {
  btn.disabled = true;
  try {
    const r = await api("/api/doc/pdf", posts(b));
    toast(L2("Guardado en ", "Saved in ") + r.file.split(/[\\/]/).slice(-2).join(" / "));
  } catch (e) {
    toast(e.message);
  }
  btn.disabled = false;
};
function openPdf(path) {
  const page = h("div", { class: "dv-paper" });
  viewer(/cover|letter/i.test(path) ? L2("Carta", "Cover letter") : "CV", path.split("/").slice(-2)[0]).append(
    h(
      "div",
      { class: "dv-bar" },
      h(
        "button",
        { class: "btn", style: "margin-left:auto", onclick: e => savePdfAs({ path }, e.currentTarget) },
        L2("Guardar PDF", "Save PDF"),
      ),
    ),
    page,
  );
  pdfInto(page, path);
}
document.addEventListener("click", e => {
  const a = e.target.closest?.('a[href^="/api/file?path="]');
  if (!a) return;
  const p = new URL(a.href).searchParams.get("path");
  if (/\.pdf$/i.test(p)) {
    e.preventDefault();
    openPdf(p);
  }
});
async function openDocs(j, app) {
  const who = { company: j.company || "", title: j.title || j.role || "", url: j.url || j.source || "" },
    key = docKeyOf(j),
    box = viewer(who.title, who.company);
  app = app || preparedApp(j);
  let D = null,
    tab = "",
    bad = "",
    saving = Promise.resolve();
  try {
    D = await api("/api/doc", posts(who));
  } catch (e) {
    toast(e.message);
    return;
  }
  const contact = h("input", { type: "text", placeholder: L2("Teléfono, correo, ciudad", "Phone, email, town") });
  contact.value = D.contact || "";
  const known = state.search?.name || state.profile?.name,
    named = h("input", { type: "text", autocomplete: "name", placeholder: L2("Nombre y apellidos", "Full name") });
  const make = async change => {
    if (!D.doc?.cv && !known && named.value.trim())
      await api("/api/profile", posts({ name: named.value.trim() }))
        .then(() => {
          state.search = { ...state.search, name: named.value.trim() };
        })
        .catch(() => {});
    if (!D.doc?.cv && contact.value.trim() && contact.value.trim() !== D.contact)
      await api(
        "/api/profile",
        posts({
          facts: {
            contact: contact.value
              .split(/\s*[·,;]\s*/)
              .filter(Boolean)
              .join("\n"),
          },
        }),
      ).catch(() => {});
    const p = saving.then(() => api("/api/doc/make", posts({ ...who, lang: LANG, ...(change ? { change } : {}) })));
    making.set(key, p);
    bad = "";
    draw();
    try {
      await p;
      if (!box.isConnected)
        toast(
          L2(`Ya tienes el CV y la carta para ${who.company || who.title}`, `Your CV and letter for ${who.company || who.title} are ready`),
        );
    } catch (e) {
      bad = L2("No ha salido bien. Prueba otra vez. ", "It did not work. Try again. ") + e.message;
      toast(bad);
    }
    making.delete(key);
    await load();
    if (box.isConnected) {
      D = await api("/api/doc", posts(who));
      if (!bad && !["cv", "letter", "message"].includes(tab)) tab = "cv";
      draw();
    }
  };
  const edit = (path, value) => {
    saving = saving
      .then(() => api("/api/doc/text", posts({ ...who, path, value })))
      .then(
        r => {
          D = { ...D, ...r };
        },
        e => toast(e.message),
      );
    return saving;
  };
  const wait = () =>
    h(
      "div",
      { class: "dv-wait" },
      h("b", { text: L2("Claude está escribiendo tu CV, la carta y el mensaje", "Claude is writing your CV, letter and message") }),
      h("span", {
        text: L2(
          "Tarda uno o dos minutos. Puedes cerrar esto y seguir con otra cosa.",
          "It takes a minute or two. You can close this and go on with something else.",
        ),
      }),
    );
  const paper = kind => {
    const f = h("iframe", { class: "dv-frame", title: kind, src: `/api/doc/html?${new URLSearchParams({ ...who, kind })}` });
    f.addEventListener("load", () => {
      const d = f.contentDocument;
      if (!d?.body) return;
      const size = () => {
        f.style.height = d.documentElement.scrollHeight + "px";
      };
      size();
      for (const el of d.querySelectorAll("[data-p]")) {
        el.contentEditable = "plaintext-only";
        let was = el.textContent;
        el.addEventListener("input", size);
        el.addEventListener("keydown", e => {
          if (e.key === "Enter") {
            e.preventDefault();
            el.blur();
          }
        });
        el.addEventListener("blur", () => {
          if (el.textContent !== was) {
            was = el.textContent;
            edit(el.dataset.p, was);
          }
        });
      }
    });
    return f;
  };
  const draw = () => {
    const doc = D.doc || {},
      busy = making.has(key),
      tabs = [
        ...(app?.cvPdf ? [["cvpdf", L2("CV en PDF", "CV as PDF")]] : []),
        ...(app?.coverPdf ? [["coverpdf", L2("Carta en PDF", "Letter as PDF")]] : []),
        ...(doc.cv
          ? [
              ["cv", "CV"],
              ["letter", L2("Carta", "Letter")],
              ["message", L2("Mensaje", "Message")],
            ]
          : [["new", app?.cvPdf ? L2("Crear otro", "Make another") : L2("CV y carta", "CV and letter")]]),
        ...(doc.posting ? [["posting", L2("La oferta", "The posting")]] : []),
      ];
    if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
    const bar = h(
        "div",
        { class: "dv-bar" },
        h(
          "div",
          { class: "seg", role: "group" },
          ...tabs.map(([k, t]) =>
            h(
              "button",
              {
                "aria-pressed": String(k === tab),
                onclick: () => {
                  tab = k;
                  draw();
                },
              },
              t,
            ),
          ),
        ),
      ),
      right = h("div", { class: "dv-acts" }),
      page = h("div", { class: "dv-paper" });
    bar.append(right);
    const pdf = b =>
        right.append(
          h(
            "button",
            {
              class: "btn primary",
              onclick: async e => {
                const t = e.currentTarget;
                await saving;
                savePdfAs(b, t);
              },
            },
            L2("Guardar PDF", "Save PDF"),
          ),
        ),
      copy = t =>
        right.append(
          h(
            "button",
            {
              class: "btn",
              onclick: async () => {
                await saving;
                await copyText(t(), right);
                toast(L2("Copiado", "Copied"));
              },
            },
            L2("Copiar texto", "Copy text"),
          ),
        );
    const mine = ["cv", "letter", "message"].includes(tab);
    if (busy && (mine || tab === "new")) page.append(wait());
    else if (tab === "cvpdf" || tab === "coverpdf") {
      const path = tab === "cvpdf" ? app.cvPdf : app.coverPdf;
      pdf({ path, company: who.company });
      pdfInto(page, path);
    } else if (tab === "cv") {
      const c = h("input", { type: "checkbox" }),
        set = photo =>
          api("/api/doc/text", posts({ ...who, photo })).then(
            r => {
              D = { ...D, ...r };
              draw();
            },
            e => {
              toast(e.message);
              draw();
            },
          );
      c.checked = !!(doc.photo && state.photo);
      c.onchange = () => {
        if (c.checked && !state.photo) {
          c.checked = false;
          pickPhoto(() => set(true));
        } else set(c.checked);
      };
      right.append(h("label", { class: "dv-chk" }, c, L2("Con foto", "With picture")));
      pdf({ ...who, kind: "cv" });
      page.append(paper("cv"));
    } else if (tab === "letter") {
      copy(() => D.letter);
      pdf({ ...who, kind: "letter" });
      page.append(paper("letter"));
    } else if (tab === "message") {
      const ta = h("textarea", { class: "dv-msg", rows: 12, "aria-label": L2("Mensaje", "Message") });
      ta.value = doc.message || "";
      ta.onchange = () => edit("message", ta.value);
      copy(() => ta.value);
      page.append(ta);
    } else if (tab === "posting") page.append(h("div", { class: "dv-text", text: doc.posting }));
    else
      page.append(
        h(
          "div",
          { class: "dv-new" },
          h("h3", { text: L2("Un CV y una carta para esta oferta", "A CV and a letter for this posting") }),
          h("p", {
            text: L2(
              "Claude lee la oferta y escribe los dos con lo que hay en tu perfil, sin inventarse nada. Después puedes cambiar lo que quieras.",
              "Claude reads the posting and writes both from your profile, making nothing up. You can change anything afterwards.",
            ),
          }),
          ...(state.feat.claude
            ? [
                ...(known
                  ? []
                  : [
                      h(
                        "label",
                        { class: "field" },
                        h("span", { class: "label", text: L2("Tu nombre, para el CV", "Your name, for the CV") }),
                        named,
                      ),
                    ]),
                h(
                  "label",
                  { class: "field" },
                  h("span", { class: "label", text: L2("Tus datos de contacto, para el CV", "Your contact details, for the CV") }),
                  contact,
                ),
                h(
                  "div",
                  { class: "row" },
                  h("button", { class: "btn primary", onclick: () => make() }, L2("Crear CV y carta", "Make CV and letter")),
                  state.feat.apply && who.url
                    ? h(
                        "button",
                        {
                          class: "btn",
                          title: T("redoTip"),
                          onclick: () => {
                            closeLayer();
                            workTask(
                              `/apply ${who.url}`,
                              `${T("pkPrep")} · ${who.title} (${who.company})`,
                              app?.cvPdf ? { redo: true } : undefined,
                            );
                          },
                        },
                        L2("Con tu plantilla LaTeX", "With your LaTeX template"),
                      )
                    : null,
                ),
              ]
            : [connectCard()]),
        ),
      );
    const ask = h("input", {
        type: "text",
        placeholder: L2("Pide un cambio: «más corta», «menciona mi carnet»…", "Ask for a change: “shorter”, “mention my driving licence”…"),
        "aria-label": L2("Pedir un cambio", "Ask for a change"),
      }),
      go = () => {
        if (ask.value.trim()) make(ask.value.trim());
      };
    ask.addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.isComposing) go();
    });
    box.replaceChildren(
      ...[
        bar,
        bad ? h("div", { class: "dv-bad", role: "alert", text: bad }) : null,
        mine && !busy
          ? h("div", { class: "muted dv-tip", text: L2("Pulsa cualquier texto para cambiarlo.", "Click any text to change it.") })
          : null,
        tab === "cv" && !busy && doc.photoAdvice
          ? h(
              "div",
              { class: "muted dv-tip" },
              h("b", {
                text: doc.photoAdvice.use
                  ? L2("Claude aconseja poner foto aquí. ", "Claude advises a picture here. ")
                  : L2("Claude aconseja no poner foto aquí. ", "Claude advises no picture here. "),
              }),
              doc.photoAdvice.why,
            )
          : null,
        page,
        mine && !busy && state.feat.claude
          ? h("div", { class: "dv-ask" }, ask, h("button", { class: "btn", onclick: go }, L2("Cambiar", "Change")))
          : null,
      ].filter(Boolean),
    );
  };
  if (making.has(key))
    making.get(key).then(
      async () => {
        await new Promise(ok => setTimeout(ok));
        if (box.isConnected) {
          D = await api("/api/doc", posts(who));
          tab = "cv";
          draw();
        }
      },
      () => {},
    );
  draw();
}
/* ---- what it pays ---- */
const paying = new Set();
function payText(s) {
  const f = n =>
    new Intl.NumberFormat(LANG, { style: "currency", currency: s.currency, maximumFractionDigits: s.period === "hour" ? 2 : 0 }).format(n);
  return (
    (s.min === s.max ? f(s.max) : `${f(s.min)} – ${f(s.max)}`) +
    " " +
    { year: L2("al año", "a year"), month: L2("al mes", "a month"), hour: L2("la hora", "an hour") }[s.period]
  );
}
const askPay = async j => {
  const k = docKeyOf(j);
  if (paying.has(k)) return;
  paying.add(k);
  document.querySelectorAll(`[data-pay="${CSS.escape(k)}"]`).forEach(b => {
    b.disabled = true;
    b.lastChild.textContent = L2("Buscando el sueldo…", "Looking up the pay…");
  });
  try {
    await api(
      "/api/salary",
      posts({ company: j.company || "", title: j.title || j.role, url: j.url || j.source || "", location: j.location || "", lang: LANG }),
    );
  } catch (e) {
    toast(e.message);
  }
  paying.delete(k);
  await load();
};
function payButton(j, cls = "btn") {
  const k = docKeyOf(j),
    s = state.salaries?.[k];
  if (!s && !state.feat?.claude) return null;
  if (!s)
    return h(
      "button",
      { class: cls, "data-pay": k, disabled: paying.has(k), onclick: () => askPay(j) },
      ic("coin"),
      h("span", { text: paying.has(k) ? L2("Buscando el sueldo…", "Looking up the pay…") : L2("¿Cuánto pagan?", "What does it pay?") }),
    );
  return h(
    "button",
    { class: cls + " pay " + s.value, onclick: () => openPay(j, s) },
    ic("coin"),
    h("span", { text: `${payText(s)} · ${s.confidence}%` }),
  );
}
function openPay(j, s) {
  const V = {
    low: L2("Bajo para vivir allí", "Low for living there"),
    fair: L2("Normal para vivir allí", "Fair for living there"),
    good: L2("Bueno para vivir allí", "Good for living there"),
    great: L2("Muy bueno para vivir allí", "Very good for living there"),
  };
  drawer(
    payText(s),
    [j.title || j.role, j.company].filter(Boolean).join(" · "),
    h(
      "div",
      {},
      h(
        "div",
        { class: "pay-h" },
        h("b", { text: L2(`Fiabilidad: ${s.confidence}%`, `Reliability: ${s.confidence}%`) }),
        h("span", {
          class: "muted",
          text: s.quote ? L2("Lo dice la oferta", "The posting says it") : L2("Es una estimación", "It is an estimate"),
        }),
      ),
      h("div", { class: "sc-bar" }, h("span", { style: `width:${s.confidence}%` })),
    ),
    s.quote ? h("blockquote", { class: "pay-q", text: s.quote }) : null,
    h("p", { style: "margin:0", text: s.why }),
    h(
      "p",
      { style: "margin:0" },
      h("b", { text: V[s.value] }),
      h("span", { text: s.relocation ? L2(". Ayudan con la mudanza, y eso suma.", ". They help with moving, and that counts.") : "" }),
    ),
    s.sources.length
      ? h(
          "div",
          {},
          h("div", { class: "label", text: L2("De dónde sale", "Where it comes from") }),
          ...s.sources.map(x => h("div", {}, h("a", { href: x.url, target: "_blank", rel: "noopener noreferrer", text: x.name || x.url }))),
        )
      : null,
    h(
      "button",
      {
        class: "btn",
        style: "align-self:flex-start",
        onclick: () => {
          closeLayer();
          toast(L2("Buscando el sueldo…", "Looking up the pay…"));
          askPay(j);
        },
      },
      L2("Buscar otra vez", "Look again"),
    ),
  );
}
/* ---- alerts ---- */
function openAlerts() {
  const A = state.alerts || {},
    R = state.reminders || { on: false, leads: [] },
    box = v => {
      const e = h("input", { type: "checkbox" });
      e.checked = !!v;
      return e;
    },
    opt = (v, t) => h("option", { value: v, selected: Number(A.every) === v }, t);
  const meet = box(R.on),
    leads = [
      [1440, L2("El día antes", "The day before")],
      [60, L2("1 hora antes", "1 hour before")],
      [15, L2("15 minutos antes", "15 minutes before")],
    ].map(([v, t]) => [v, t, box(R.leads.includes(v))]);
  const on = box(A.on),
    at = h("input", { type: "time" }),
    mail = h("input", { type: "email", placeholder: L2("nombre@gmail.com", "name@gmail.com"), autocomplete: "off" }),
    pass = h("input", {
      type: "password",
      placeholder: A.email ? L2("Ya guardada", "Already saved") : "xxxx xxxx xxxx xxxx",
      autocomplete: "new-password",
    });
  at.value = A.at || "09:00";
  mail.value = mail.dataset.was = A.email || "";
  const every = h(
    "select",
    {},
    opt(6, L2("Cada 6 horas", "Every 6 hours")),
    opt(12, L2("Cada 12 horas", "Every 12 hours")),
    opt(24, L2("Cada día", "Every day")),
    opt(48, L2("Cada 2 días", "Every 2 days")),
    opt(72, L2("Cada 3 días", "Every 3 days")),
    opt(168, L2("Cada semana", "Every week")),
  );
  const f = (t, el) => h("label", { class: "field" }, h("span", { class: "label", text: t }), el),
    msg = h("div", { class: "muted", role: "status" }),
    say = (t, bad) => {
      msg.textContent = t;
      msg.style.color = bad ? "var(--bad)" : "";
    };
  const dim = () => {
    for (const [, , c] of leads) c.disabled = !meet.checked;
  };
  meet.onchange = () => {
    if (meet.checked && !leads.some(l => l[2].checked)) leads[0][2].checked = leads[1][2].checked = true;
    dim();
  };
  dim();
  const save = async () => {
    say(L2("Guardando…", "Saving…"));
    const picked = leads.filter(l => l[2].checked).map(l => l[0]);
    try {
      await api("/api/settings", posts({ reminders: { on: meet.checked && picked.length > 0, leads: picked } }));
      await api("/api/alerts", posts({ on: on.checked, every: every.value, at: at.value, email: mail.value, pass: pass.value }));
      pass.value = "";
      mail.dataset.was = mail.value;
      await load();
      say(
        on.checked || (meet.checked && picked.length)
          ? L2("Guardado.", "Saved.")
          : L2("Guardado. Radar no te enviará ninguna notificación.", "Saved. Radar will not send you any notifications."),
      );
      return true;
    } catch (e) {
      say(e.message, true);
      return false;
    }
  };
  const test = async () => {
    if (!(await save())) return;
    say(L2("Enviando una prueba…", "Sending a test…"));
    try {
      await api("/api/alerts/test", posts({}));
      say(
        mail.value
          ? L2("Enviada. Mira la notificación y tu correo.", "Sent. Check the notification and your email.")
          : L2("Enviada. Mira la esquina de la pantalla.", "Sent. Check the corner of the screen."),
      );
    } catch (e) {
      say(L2("El correo no ha salido: ", "The email was not sent: ") + e.message, true);
    }
  };
  drawer(
    L2("Notificaciones", "Notifications"),
    null,
    h("div", {
      class: "muted",
      text: L2(
        "Llegan aunque Radar esté cerrado. El ordenador tiene que estar encendido.",
        "They arrive even when Radar is closed. The computer must be on.",
      ),
    }),
    h(
      "div",
      { class: "nt-sec" },
      h("h3", { text: L2("Entrevistas", "Interviews") }),
      h("label", { class: "dv-chk" }, meet, L2("Avisarme de mis entrevistas", "Remind me of my interviews")),
      h("div", { class: "nt-sub" }, ...leads.map(([, t, c]) => h("label", { class: "dv-chk" }, c, t))),
    ),
    h(
      "div",
      { class: "nt-sec" },
      h("h3", { text: L2("Ofertas nuevas", "New postings") }),
      h(
        "label",
        { class: "dv-chk" },
        on,
        L2("Buscar ofertas y avisarme si alguna encaja conmigo", "Look for postings and tell me if one suits me"),
      ),
      h("div", { class: "row" }, f(L2("Cada cuánto", "How often"), every), f(L2("A partir de las", "Starting at"), at)),
      h(
        "details",
        { class: "adv", open: !!A.email },
        h("summary", { text: L2("Recibirlas también por correo", "Get them by email too") }),
        h(
          "div",
          { class: "al-mail" },
          f(L2("Tu correo (Gmail o Yahoo)", "Your email (Gmail or Yahoo)"), mail),
          f(L2("Contraseña de aplicación", "App password"), pass),
          h(
            "p",
            { class: "muted", style: "margin:0" },
            L2(
              "No es tu contraseña normal: es una clave aparte que creas en ",
              "This is not your normal password: it is a separate key you create at ",
            ),
            h("a", {
              href: "https://myaccount.google.com/apppasswords",
              target: "_blank",
              rel: "noopener noreferrer",
              text: L2("esta página de Google", "this Google page"),
            }),
            L2(
              ". Se guarda en el almacén de contraseñas de tu ordenador. Radar solo la usa para enviarte los avisos a ti.",
              ". It is kept in your computer's password store. Radar only uses it to send you the alerts.",
            ),
          ),
        ),
      ),
      A.last
        ? h("div", {
            class: "muted",
            text:
              L2("Última búsqueda automática: ", "Last automatic search: ") +
              fmtShort(new Date(A.last)) +
              " · " +
              (A.error || L2(`${A.lastFound || 0} nuevas`, `${A.lastFound || 0} new`)),
          })
        : null,
    ),
    msg,
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", onclick: save }, T("save")),
      h("button", { class: "btn", onclick: test }, L2("Guardar y probar", "Save and test")),
      h(
        "button",
        {
          class: "btn",
          style: "margin-left:auto",
          onclick: () => {
            meet.checked = on.checked = false;
            dim();
            save();
          },
        },
        L2("Quitar todas", "Turn all off"),
      ),
    ),
  );
}
/* ---- backup: a daily copy of the data in a folder the person picks ---- */
async function openBackup() {
  let B;
  try {
    B = await api("/api/backup");
  } catch (e) {
    return toast(e.message);
  }
  const on = h("input", { type: "checkbox" }),
    dir = h("input", { type: "text", autocomplete: "off", spellcheck: "false" });
  on.checked = !!B.on;
  dir.value = B.dir || B.suggested;
  const msg = h("div", { class: "muted", role: "status" }),
    say = (t, bad) => {
      msg.textContent = t;
      msg.style.color = bad ? "var(--bad)" : "";
    };
  const lastLine = b =>
    b.last
      ? L2("Última copia: ", "Last copy: ") +
        fmtShort(new Date(b.last)) +
        (b.files ? L2(` · ${b.files} archivos`, ` · ${b.files} files`) : "")
      : L2("Todavía no hay ninguna copia.", "There is no copy yet.");
  const last = h("div", { class: "muted", text: lastLine(B) }),
    err = B.error ? h("div", { style: "color:var(--bad)", text: L2("La última vez falló: ", "Last time it failed: ") + B.error }) : null;
  const run = async (path, b, btn) => {
    btn.disabled = true;
    say(L2("Haciendo la copia…", "Making the copy…"));
    try {
      const r = await api(path, posts(b));
      last.textContent = lastLine(r);
      err?.remove();
      say(
        r.on || path.endsWith("now") ? L2("Hecho.", "Done.") : L2("Guardado. Radar no hará copias.", "Saved. Radar will not make copies."),
      );
    } catch (e) {
      say(e.message, true);
    }
    btn.disabled = false;
  };
  const save = h(
    "button",
    { class: "btn primary", onclick: e => run("/api/backup", { on: on.checked, dir: dir.value }, e.currentTarget) },
    T("save"),
  );
  const now = h(
    "button",
    { class: "btn", onclick: e => run("/api/backup/now", {}, e.currentTarget) },
    L2("Hacer una copia ahora", "Make a copy now"),
  );
  drawer(
    L2("Copia de seguridad", "Backup"),
    null,
    h("p", {
      style: "margin:0",
      text: L2(
        "Tus datos están solo en este ordenador. Si se estropea, se pierden. Radar puede copiarlos una vez al día a otra carpeta; si esa carpeta es de OneDrive o iCloud Drive, la copia queda también en la nube.",
        "Your data is only on this computer. If it breaks, the data is lost. Radar can copy it once a day to another folder; if that folder is in OneDrive or iCloud Drive, the copy is in the cloud too.",
      ),
    }),
    h(
      "div",
      { class: "nt-sec" },
      h("label", { class: "dv-chk" }, on, L2("Hacer una copia cada día", "Make a copy every day")),
      h("label", { class: "field" }, h("span", { class: "label", text: L2("Carpeta de las copias", "Folder for the copies") }), dir),
      h("p", {
        class: "muted",
        style: "margin:0",
        text: L2(
          "Se guardan las 10 últimas. Van tu lista de candidaturas, tu perfil, las ofertas, tus notas y tus CV y cartas. No van las contraseñas.",
          "The last 10 are kept. They hold your applications, your profile, the postings, your notes and your CVs and letters. Passwords are not included.",
        ),
      }),
      last,
      err,
      msg,
    ),
    h(
      "div",
      { class: "row" },
      save,
      B.dir ? now : null,
      B.last
        ? h(
            "button",
            { class: "btn", style: "margin-left:auto", onclick: () => api("/api/backup/open", posts({})).catch(e => toast(e.message)) },
            L2("Ver las copias", "Show the copies"),
          )
        : null,
    ),
  );
}
/* ---- email: answers to the applications ---- */
/** Which mailboxes Radar may read. They have nothing to do with the Claude account. */
function openMailboxes() {
  if (!state.feat?.claude) return drawer(L2("Revisar correo", "Check email"), null, connectCard());
  const list = state.settings.mail || [],
    cv = state.cvEmail,
    f = (t, el) => h("label", { class: "field" }, h("span", { class: "label", text: t }), el);
  const mail = h("input", { type: "email", placeholder: L2("nombre@gmail.com", "name@gmail.com"), autocomplete: "off" }),
    pass = h("input", { type: "password", placeholder: "xxxx xxxx xxxx xxxx", autocomplete: "new-password" }),
    host = h("input", { type: "text", placeholder: "imap.example.com", autocomplete: "off" });
  if (cv && !list.some(b => b.email === cv)) mail.value = cv;
  const msg = h("div", { class: "muted", role: "status" }),
    say = (t, bad) => {
      msg.textContent = t;
      msg.style.color = bad ? "var(--bad)" : "";
    },
    warn = h("p", { class: "muted", style: "margin:0" });
  const same = () => {
    const v = mail.value.trim().toLowerCase();
    warn.textContent =
      cv && v && v !== cv
        ? L2(
            `En tu CV pone ${cv}. Las empresas escriben ahí: conecta ese correo o cambia el del CV.`,
            `Your CV says ${cv}. Companies write there: connect that one or change the one on your CV.`,
          )
        : "";
  };
  mail.oninput = same;
  same();
  const add = async () => {
    go.disabled = true;
    say(L2("Conectando…", "Connecting…"));
    try {
      await api("/api/mail/add", posts({ email: mail.value, pass: pass.value, host: host.value }));
      await load();
      closeLayer();
      setView("mail");
      toast(L2("Correo conectado", "Mailbox connected"));
      startMail();
    } catch (e) {
      say(e.message, true);
      go.disabled = false;
    }
  };
  const go = h("button", { class: "btn primary", onclick: add }, L2("Conectar", "Connect"));
  drawer(
    L2("Correo para las respuestas", "Email for the answers"),
    null,
    list.length
      ? h(
          "div",
          { class: "nt-sec" },
          ...list.map(b =>
            h(
              "div",
              { class: "row" },
              ic("mail"),
              h("b", { text: b.email }),
              h(
                "span",
                { style: "margin-left:auto" },
                deleteControl(L2("Desconectar", "Disconnect"), async () => {
                  if (
                    await write(() => api("/api/mail/remove", posts({ email: b.email })), L2("Correo desconectado", "Mailbox disconnected"))
                  )
                    openMailboxes();
                }),
              ),
            ),
          ),
          cv && !list.some(b => b.email === cv)
            ? h("p", {
                class: "muted",
                style: "margin:0",
                text: L2(`En tu CV pone ${cv}, y ese correo no está conectado.`, `Your CV says ${cv}, and that mailbox is not connected.`),
              })
            : null,
          h(
            "button",
            {
              class: "btn primary",
              style: "align-self:flex-start",
              onclick: () => {
                closeLayer();
                setView("mail");
                startMail();
              },
            },
            L2("Revisar ahora", "Check now"),
          ),
        )
      : null,
    h(
      "div",
      { class: "nt-sec" },
      h("h3", { text: list.length ? L2("Añadir otro correo", "Add another mailbox") : L2("Conectar un correo", "Connect a mailbox") }),
      h("p", {
        style: "margin:0",
        text: L2(
          "Radar busca respuestas de empresas y pone al día tus candidaturas. Es opcional. Nunca envía ni borra nada: si le pides ayuda para responder, deja un borrador en tu correo y lo envías tú.",
          "Radar looks for answers from companies and keeps your applications up to date. It is optional. It never sends or deletes anything: if you ask for help with an answer, it leaves a draft in your mailbox and you send it.",
        ),
      }),
      h(
        "p",
        { style: "margin:0" },
        h("b", { text: L2("No conectes un correo con cosas confidenciales. ", "Do not connect a mailbox with confidential things. ") }),
        L2(
          "Los correos que parecen de trabajo los lee Claude: se envían a Anthropic y, según los ajustes de privacidad de tu cuenta de Claude, podrían usarse para entrenar la IA. Lo mejor es un correo solo para buscar trabajo.",
          "Emails that look job-related are read by Claude: they are sent to Anthropic and, depending on the privacy settings of your Claude account, could be used to train the AI. A mailbox just for your job search is best.",
        ),
      ),
      f(L2("Correo con el que te apuntas a las ofertas", "The address you apply with"), mail),
      warn,
      f(L2("Contraseña de aplicación", "App password"), pass),
      h(
        "p",
        { class: "muted", style: "margin:0" },
        L2(
          "No es tu contraseña normal: es una clave aparte. En Gmail se crea en ",
          "This is not your normal password: it is a separate key. For Gmail, create it at ",
        ),
        h("a", {
          href: "https://myaccount.google.com/apppasswords",
          target: "_blank",
          rel: "noopener noreferrer",
          text: L2("esta página de Google", "this Google page"),
        }),
        L2(
          " (pide tener la verificación en dos pasos). Se guarda en el almacén de contraseñas de tu ordenador. Si ya la pusiste para los avisos, déjalo vacío.",
          " (it needs 2-step verification). It is kept in your computer's password store. If you already gave it for the alerts, leave this empty.",
        ),
      ),
      h(
        "details",
        { class: "adv" },
        h("summary", { text: L2("Otro servidor", "Another server") }),
        f(L2("Servidor IMAP, si no es Gmail, Yahoo ni iCloud", "IMAP server, if it is not Gmail, Yahoo or iCloud"), host),
      ),
      msg,
      h("div", { class: "row" }, go),
    ),
  );
}
/* ---- help: what each screen and button does ---- */
const SCREENS = () => [
  [
    "overview",
    L2(
      "Lo primero que mirar: tu próxima cita, lo que tienes pendiente y las mejores ofertas nuevas.",
      "The first thing to look at: your next appointment, what is pending and the best new postings.",
    ),
  ],
  [
    "calendar",
    L2(
      "Tus entrevistas y fechas límite. También busca huecos libres para proponer a una empresa.",
      "Your interviews and deadlines. It also finds free times to offer a company.",
    ),
  ],
  [
    "apps",
    L2("Los trabajos a los que te has apuntado y en qué punto está cada uno.", "The jobs you applied for and where each one stands."),
  ],
  [
    "mail",
    L2(
      "Las respuestas de las empresas. Arriba, lo que necesita algo de ti; debajo, el historial.",
      "What companies answer. On top, what needs something from you; below, the history.",
    ),
  ],
  [
    "jobs",
    L2(
      "Busca ofertas nuevas. Claude las lee y las ordena según tu perfil.",
      "Looks for new postings. Claude reads them and sorts them by your profile.",
    ),
  ],
  [
    "prep",
    L2(
      "Practica entrevistas con Claude y guarda lo que te conviene repasar.",
      "Practise interviews with Claude and keep what you should review.",
    ),
  ],
  ["notes", L2("Apunta lo que quieras recordar de cada proceso.", "Write down what you want to remember about each process.")],
  ["insights", L2("Cuántas candidaturas envías y cuántas responden.", "How many applications you send and how many get an answer.")],
];
/** A button by its id or its text, and what it does. */
const TIPS = () => ({
  "#sc-btn": L2("Mira en los portales si hay ofertas nuevas desde la última vez", "Checks the job sites for postings since last time"),
  "#sc-cfg": L2("Elige los puestos, los lugares y los portales de la búsqueda", "Choose the jobs, places and job sites of the search"),
  "#sc-al": L2("Te avisa cuando salga una oferta que encaje contigo", "Tells you when a posting that suits you comes out"),
  "#jm-top": L2("Las ofertas que merecen la pena ahora", "The postings worth a look now"),
  "#jm-search": L2("Todas las ofertas encontradas, también las descartadas", "Every posting found, also the dismissed ones"),
  "#ml-boxes": L2("Conecta o desconecta los correos que Radar revisa", "Connect or disconnect the mailboxes Radar checks"),
  "#ml-check": L2(
    "Busca respuestas de empresas y pone al día tus candidaturas",
    "Looks for answers from companies and updates your applications",
  ),
  "#new-app": L2("Añade a mano un trabajo al que te has apuntado", "Add a job you applied for by hand"),
  "#mode-board": L2("En columnas, según el estado", "In columns, by status"),
  "#mode-table": L2("En una lista", "In a list"),
  "#cal-add": L2("Añade una entrevista, una llamada o una fecha límite", "Add an interview, a call or a deadline"),
  "#f-run": L2("Busca huecos libres de esa duración", "Finds free times of that length"),
  "#f-copy": L2("Copia los huecos para pegarlos en un correo", "Copies the free times to paste in an email"),
  "#f-avail": L2("Las horas en las que puedes hacer entrevistas", "The hours when you can do interviews"),
  "#ch-new": L2("Empieza otra conversación con Claude", "Starts another conversation with Claude"),
  "#ch-mem": L2("Lo que el chat recuerda de un día para otro", "What the chat remembers from one day to the next"),
  [L2("CV y carta", "CV and letter")]: L2(
    "Claude prepara un CV, una carta y un mensaje para esta oferta",
    "Claude prepares a CV, a letter and a message for this posting",
  ),
  [L2("¿Cuánto pagan?", "What does it pay?")]: L2("Claude calcula el sueldo probable", "Claude estimates the likely pay"),
  [L2("Marcar como aplicado", "Mark as applied")]: L2(
    "Ya te has apuntado: la pasa a tus candidaturas",
    "You have applied: moves it to your applications",
  ),
  [L2("Preguntar a Claude", "Ask Claude")]: L2("Habla de esto con Claude en el chat", "Talk about this with Claude in the chat"),
  [L2("Descartar", "Dismiss")]: L2("La quita de la lista", "Takes it off the list"),
  [L2("Favorita", "Shortlist")]: L2("La sube con las que más merecen la pena", "Moves it up with the ones most worth a look"),
  [L2("Marcar todo como visto", "Mark all as seen")]: L2(
    "Deja la lista vacía. Lo anotado se queda y los correos siguen en el historial.",
    "Empties the list. What was noted stays and the emails stay in the history.",
  ),
  [L2("Resumir novedades", "Sum up the news")]: L2("Claude vuelve a mirar qué es importante", "Claude looks again at what matters"),
  [L2("Responder", "Answer")]: L2(
    "Claude te pregunta lo necesario y escribe un borrador. Lo envías tú.",
    "Claude asks what it needs and writes a draft. You send it.",
  ),
  [L2("Documentos y oferta", "Documents and posting")]: L2(
    "El CV, la carta y la oferta de esta candidatura",
    "The CV, the letter and the posting of this application",
  ),
  [L2("Correos", "Emails")]: L2("Los correos con esta empresa", "The emails with this company"),
  [T("pkFill")]: L2("Claude te ayuda a rellenar el formulario de la empresa", "Claude helps you fill in the company's form"),
  [T("addNoteApp")]: L2("Apunta algo sobre esta candidatura", "Write something down about this application"),
  [T("prepInterview")]: L2("Claude te ayuda a preparar esta entrevista", "Claude helps you get ready for this interview"),
  [T("markNoResp")]: L2(
    "La empresa no ha contestado: deja de contar como abierta",
    "The company has not answered: it no longer counts as open",
  ),
  [L2("Repasar con Claude", "Go over it with Claude")]: L2(
    "Claude revisa contigo si tu perfil está al día",
    "Claude checks with you that your profile is up to date",
  ),
  [L2("Avisos de ofertas nuevas", "Alerts for new postings")]: L2(
    "Elige cada cuánto busca Radar y cómo te avisa",
    "Choose how often Radar looks and how it tells you",
  ),
  [L2("Correo para las respuestas", "Email for the answers")]: L2(
    "Conecta el correo en el que te contestan las empresas",
    "Connect the mailbox where companies answer you",
  ),
  [L2("Traer datos de ai-job-search", "Bring data from ai-job-search")]: L2(
    "Solo si ya usabas ese programa: copia aquí lo que tenías",
    "Only if you used that program before: copies what you had",
  ),
  [L2("Ver la carpeta con mis datos", "Show the folder with my data")]: L2(
    "Abre la carpeta de tu ordenador donde Radar lo guarda todo",
    "Opens the folder on your computer where Radar keeps everything",
  ),
  [T("draftFollow")]: L2("Claude escribe un mensaje para preguntar cómo va", "Claude writes a message to ask how it is going"),
  [L2("Hacer un simulacro", "Do a practice interview")]: L2("Practica la entrevista con Claude", "Practise the interview with Claude"),
  [L2("Completar con Claude", "Complete it with Claude")]: L2(
    "Claude te hace preguntas para conocerte mejor",
    "Claude asks you questions to know you better",
  ),
  [L2("Leer un CV", "Read a CV")]: L2("Rellena tu perfil a partir de tu CV", "Fills in your profile from your CV"),
});
document.addEventListener("pointerover", e => {
  const b = e.target.closest?.("button");
  if (!b || (b.title && !b.dataset.tip)) return;
  const t = b.dataset.view ? SCREENS().find(x => x[0] === b.dataset.view)?.[1] : (T => T["#" + b.id] || T[b.textContent.trim()])(TIPS());
  if (t) {
    b.title = t;
    b.dataset.tip = "1";
  }
});
function openHelp() {
  const tab = v => document.querySelector(`.tab[data-view="${v}"] [data-i18n]`)?.textContent || v,
    sec = (t, ...c) => h("section", {}, h("h3", { style: "margin:0 0 8px", text: t }), ...c);
  drawer(
    L2("Ayuda", "Help"),
    "",
    sec(
      L2("Para empezar", "To start"),
      h(
        "ol",
        { style: "margin:0;padding-left:20px;line-height:1.7" },
        ...[
          L2("Conecta Claude con tu cuenta.", "Connect Claude with your account."),
          L2("Cuéntale quién eres: pulsa tu nombre, arriba a la izquierda.", "Say who you are: press your name, top left."),
          L2("En Ofertas, pulsa Buscar ofertas nuevas.", "In Postings, press Search new postings."),
        ].map(t => h("li", { text: t })),
      ),
    ),
    sec(
      L2("Las pantallas", "The screens"),
      ...SCREENS().map(([v, t]) =>
        h(
          "button",
          {
            class: "help-row",
            onclick: () => {
              closeLayer();
              setView(v);
            },
          },
          h("b", { text: tab(v) }),
          h("span", { text: t }),
        ),
      ),
    ),
    h("p", {
      class: "muted",
      style: "margin:0",
      text: L2(
        "Deja el ratón quieto sobre un botón para ver qué hace. Y si tienes una duda, pregúntasela a Claude en el chat.",
        "Rest the mouse on a button to see what it does. And if you have a question, ask Claude in the chat.",
      ),
    }),
  );
}

function contactsCard() {
  const pick = () => {
    const inp = h("input", { type: "file", accept: ".csv,text/csv", style: "display:none" });
    document.body.append(inp);
    inp.addEventListener("change", async () => {
      const f = inp.files[0];
      inp.remove();
      if (!f) return;
      try {
        const r = await api("/api/contacts/import", posts({ csv: await f.text() }));
        await load();
        toast(L2(`${r.count} contactos guardados`, `${r.count} contacts saved`));
        renderAll();
      } catch (e) {
        toast(e.message);
      }
    });
    inp.click();
  };
  return h(
    "section",
    { class: "pf-sec" },
    h("div", { class: "pf-sh" }, h("h2", { text: L2("Gente que conoces", "People you know") })),
    h("p", {
      class: "muted pf-small",
      style: "margin:0 0 8px",
      text: state.contacts
        ? L2(
            `${state.contacts} contactos de LinkedIn. En las ofertas de sus empresas verás a quién conoces y un mensaje para pedir que te recomiende.`,
            `${state.contacts} LinkedIn contacts. Postings at their companies show who you know and a message to ask for a referral.`,
          )
        : L2(
            "Sube tus contactos de LinkedIn y Radar te avisa cuando una oferta es de una empresa donde conoces a alguien. Se consiguen en LinkedIn: Ajustes › Privacidad de datos › Obtener una copia de tus datos › Contactos. Llega por correo un archivo Connections.csv.",
            "Upload your LinkedIn contacts and Radar tells you when a posting is at a company where you know someone. Get them on LinkedIn: Settings › Data privacy › Get a copy of your data › Connections. A Connections.csv file arrives by email.",
          ),
    }),
    h(
      "div",
      { class: "pf-links" },
      h(
        "button",
        { class: "lnk", onclick: pick },
        state.contacts ? L2("Subir otra vez", "Upload again") : L2("Subir Connections.csv", "Upload Connections.csv"),
      ),
      state.contacts
        ? h(
            "button",
            {
              class: "lnk",
              onclick: () => {
                if (confirm(L2("¿Borro tus contactos de Radar?", "Delete your contacts from Radar?")))
                  write(() => api("/api/contacts/clear", posts({})), T("deleted"));
              },
            },
            L2("Borrarlos", "Delete them"),
          )
        : null,
    ),
    h("p", {
      class: "muted pf-small",
      style: "margin:8px 0 0",
      text: L2(
        "Se quedan solo en este ordenador: Radar no se los envía a Claude ni a nadie, y no guarda sus correos.",
        "They stay on this computer only: Radar does not send them to Claude or anyone, and does not keep their emails.",
      ),
    }),
  );
}
