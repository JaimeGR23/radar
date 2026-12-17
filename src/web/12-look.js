/* ---- personalization: how Radar looks, kept in this window (localStorage), applied by paintLook in page.html ---- */
const TONES = [
  "#ef6a4c",
  "#f2c14e",
  "#4cc38a",
  "#cdeedd",
  "#3fa7d6",
  "#2f5bff",
  "#1d2a6e",
  "#7b5cff",
  "#e5487f",
  "#3d2519",
  "#111111",
  "#f4f4f4",
];
const LOOK_KEYS = [
  "radar.palette",
  "radar.accent",
  "radar.theme",
  "radar.look",
  "radar.size",
  "radar.radius",
  "radar.motion",
  "radar.mascot",
  "radar.mascotColor",
  "radar.mascotName",
  "radar.mascotHat",
  "radar.mascotExtra",
  "radar.mascotSize",
  "radar.mascotX",
  "radar.fx",
  "radar.dither",
  "radar.led",
  "radar.font",
];
const PALETTES = () => [
  ["github", L2("Radar", "Radar"), ["#0969da", "#1f883d"]],
  ["ocean", L2("Océano", "Ocean"), ["#0e7490", "#0f766e"]],
  ["forest", L2("Bosque", "Forest"), ["#3b7d23", "#2b6a1a"]],
  ["sunset", L2("Atardecer", "Sunset"), ["#c2410c", "#d9480f"]],
  ["lavender", L2("Lavanda", "Lavender"), ["#6741d9", "#7048e8"]],
  ["rose", L2("Rosa", "Rose"), ["#c2255c", "#d6336c"]],
  ["graphite", L2("Grafito", "Graphite"), ["#495057", "#343a40"]],
];
const ACCENTS = ["#0969da", "#0e7490", "#2f9e44", "#e8590c", "#e03131", "#d6336c", "#7048e8", "#f59f00", "#495057"];
const MASCOT_COLORS = {
  auto: null,
  green: "#3fb950",
  blue: "#4c8dff",
  pink: "#f783ac",
  orange: "#ff922b",
  purple: "#9775fa",
  yellow: "#fcc419",
  mint: "#38d9a9",
  gray: "#adb5bd",
};
const mascotName = () => String(lsGet("radar.mascotName", "") || "").trim() || "Pip";
function setLook(k, v) {
  lsSet(k, v);
  paintLook();
  if (k === "radar.mascotSize" || k === "radar.mascot") pet.measure();
}

function openLook() {
  const body = h("div", {});
  const chips = (k, d, all) =>
    h(
      "div",
      { class: "chips", role: "group" },
      ...all.map(([v, n]) =>
        h(
          "button",
          {
            class: "chipf",
            "aria-pressed": String(String(lsGet(k, d)) === v),
            onclick: () => {
              setLook(k, v);
              paint();
            },
          },
          n,
        ),
      ),
    );
  const sec = (title, ...c) => h("section", { class: "lk-sec" }, h("h3", { text: title }), ...c);
  const paint = () => {
    const pal = lsGet("radar.palette", "github"),
      acc = lsGet("radar.accent", ""),
      mc = lsGet("radar.mascotColor", "auto");
    const color = h("input", {
      type: "color",
      value: acc || "#0969da",
      "aria-label": L2("Elegir otro color", "Pick another colour"),
      style: "width:34px;height:30px;padding:0;border:0;background:none",
    });
    color.oninput = () => {
      setLook("radar.accent", color.value);
    };
    color.onchange = () => paint();
    const name = h("input", {
      type: "text",
      maxlength: "16",
      value: lsGet("radar.mascotName", ""),
      placeholder: "Pip",
      style: "width:140px",
      "aria-label": L2("Nombre de la mascota", "Mascot's name"),
    });
    name.oninput = () => {
      lsSet("radar.mascotName", name.value);
      for (const n of document.querySelectorAll(".m-name")) n.textContent = mascotName();
    };
    const look = lsGet("radar.look", "classic"),
      tone = h("input", {
        type: "color",
        value: LOOK_TONE[look] ? lookTone(look).tone : "#000000",
        "aria-label": L2("Elegir otro color", "Pick another colour"),
        style: "width:34px;height:30px;padding:0;border:0;background:none",
      });
    tone.oninput = () => setLook("radar.tone." + look, tone.value);
    tone.onchange = () => paint();
    const prev = mascot();
    prev.style.width = prev.style.height = "64px";
    body.replaceChildren(
      h(
        "div",
        { class: "lk-prev" },
        prev,
        h(
          "div",
          {},
          h("b", { text: L2("Así se ve Radar", "This is how Radar looks") }),
          h("div", {
            class: "muted",
            style: "font-size:12.5px",
            text: L2(
              "Los cambios se ven al momento y se guardan en este ordenador.",
              "Changes show straight away and are kept on this computer.",
            ),
          }),
          h(
            "div",
            { class: "row", style: "margin-top:8px;gap:8px" },
            h("button", { class: "btn primary small" }, L2("Botón", "Button")),
            h("button", { class: "btn small" }, L2("Otro", "Another")),
            h("a", { href: "#", onclick: e => e.preventDefault(), text: L2("un enlace", "a link") }),
          ),
        ),
      ),
      sec(
        L2("Estilo", "Style"),
        h(
          "div",
          { class: "lk-looks", role: "group" },
          ...LOOKS().map(([k, n]) =>
            h(
              "button",
              {
                class: "lk-look",
                "aria-pressed": String(lsGet("radar.look", "classic") === k),
                onclick: () => {
                  setLook("radar.look", k);
                  paint();
                },
              },
              lookThumb(k),
              h("span", { text: n }),
            ),
          ),
        ),
        h("div", {
          class: "muted",
          style: "font-size:12px;margin-top:6px",
          text: L2(
            `Cada estilo trae su letra, sus formas y su efecto. El color lo eliges tú justo debajo.`,
            `Each style brings its own type, shapes and effect. You pick the colour right below.`,
          ),
        }),
      ),
      ...(LOOK_TONE[look]
        ? [
            sec(
              L2("Color del estilo", "Style colour"),
              h(
                "div",
                { class: "lk-row" },
                h(
                  "div",
                  { class: "lk-sw", role: "group" },
                  ...[LOOK_TONE[look], ...TONES.filter(c => c !== LOOK_TONE[look])].map(c =>
                    h("button", {
                      style: `background:${c}`,
                      "aria-label": c,
                      title: c === LOOK_TONE[look] ? L2("El suyo", "Its own") : "",
                      "aria-pressed": String(lookTone(look).tone === c),
                      onclick: () => {
                        setLook("radar.tone." + look, c);
                        paint();
                      },
                    }),
                  ),
                ),
                tone,
              ),
              h("div", {
                class: "muted",
                style: "font-size:12px;margin-top:6px",
                text: L2(
                  "El primero es el suyo. Radar ajusta el texto para que siempre se lea bien.",
                  "The first one is its own. Radar adjusts the text so it always reads well.",
                ),
              }),
            ),
          ]
        : [
            sec(
              L2("Tema", "Theme"),
              h(
                "div",
                { class: "lk-pals" },
                ...PALETTES().map(([k, n, [a, b]]) =>
                  h(
                    "button",
                    {
                      class: "lk-pal",
                      "aria-pressed": String(pal === k && !acc),
                      onclick: () => {
                        lsSet("radar.accent", "");
                        setLook("radar.palette", k);
                        paint();
                      },
                    },
                    h("span", { class: "dots" }, h("i", { style: `background:${a}` }), h("i", { style: `background:${b}` })),
                    h("b", { text: n }),
                  ),
                ),
              ),
            ),
            sec(
              L2("Tu propio color", "Your own colour"),
              h(
                "div",
                { class: "lk-row" },
                h(
                  "div",
                  { class: "lk-sw", role: "group" },
                  ...ACCENTS.map(c =>
                    h("button", {
                      style: `background:${c}`,
                      "aria-label": c,
                      "aria-pressed": String(acc === c),
                      onclick: () => {
                        setLook("radar.accent", c);
                        paint();
                      },
                    }),
                  ),
                ),
                color,
                acc
                  ? h(
                      "button",
                      {
                        class: "lnk",
                        onclick: () => {
                          setLook("radar.accent", "");
                          paint();
                        },
                      },
                      L2("Usar el del tema", "Use the theme's"),
                    )
                  : null,
              ),
              h("div", {
                class: "muted",
                style: "font-size:12px;margin-top:6px",
                text: L2("Cambia los botones principales y los enlaces.", "Changes the main buttons and the links."),
              }),
            ),
            sec(
              L2("Modo noche", "Night mode"),
              chips("radar.theme", "auto", [
                ["auto", L2("Como el ordenador", "Like the computer")],
                ["light", L2("Claro", "Light")],
                ["dark", L2("Oscuro", "Dark")],
                ["black", L2("Negro total", "Pitch black")],
              ]),
            ),
          ]),
      sec(
        L2("Letra", "Font"),
        chips("radar.font", "style", [
          ["style", L2("La del estilo", "The style's")],
          ["sans", L2("Normal", "Plain")],
          ["serif", L2("Con serifa", "Serif")],
          ["mono", L2("Máquina de escribir", "Typewriter")],
          ["cond", L2("Estrecha", "Narrow")],
          ["round", L2("Redondeada", "Rounded")],
        ]),
      ),
      sec(
        L2("Tamaño del texto", "Text size"),
        chips("radar.size", "normal", [
          ["small", L2("Pequeño", "Small")],
          ["normal", L2("Normal", "Normal")],
          ["large", L2("Grande", "Large")],
          ["xl", L2("Muy grande", "Very large")],
        ]),
      ),
      sec(
        L2("Esquinas", "Corners"),
        chips("radar.radius", "normal", [
          ["sharp", L2("Rectas", "Square")],
          ["normal", L2("Normales", "Normal")],
          ["round", L2("Redondeadas", "Rounded")],
        ]),
      ),
      sec(
        L2("Movimiento", "Motion"),
        chips("radar.motion", "full", [
          ["full", L2("Con animaciones", "With animations")],
          ["reduced", L2("Sin animaciones", "No animations")],
        ]),
      ),
      sec(
        L2("Mascota", "Mascot"),
        chips("radar.mascot", "on", [
          ["on", L2("Mostrarla", "Show it")],
          ["off", L2("Esconderla", "Hide it")],
        ]),
        h("div", { class: "label", style: "margin:12px 0 6px", text: L2("Sombrero", "Hat") }),
        h(
          "div",
          { class: "lk-hats", role: "group" },
          ...HATS().map(([k, n]) =>
            h(
              "button",
              {
                "aria-pressed": String(petHat() === k),
                onclick: () => {
                  lsSet("radar.mascotHat", k);
                  redrawMascots();
                  paint();
                },
              },
              mascot(k, petExtra()),
              n,
            ),
          ),
        ),
        h("div", { class: "label", style: "margin:12px 0 6px", text: L2("Complemento", "Extra") }),
        h(
          "div",
          { class: "lk-hats", role: "group" },
          ...EXTRAS().map(([k, n]) =>
            h(
              "button",
              {
                "aria-pressed": String(petExtra() === k),
                onclick: () => {
                  lsSet("radar.mascotExtra", k);
                  redrawMascots();
                  paint();
                },
              },
              mascot(petHat(), k),
              n,
            ),
          ),
        ),
        h("div", { class: "label", style: "margin:12px 0 6px", text: L2("Color", "Colour") }),
        h(
          "div",
          { class: "lk-sw", role: "group", "aria-label": L2("Color de la mascota", "Mascot colour") },
          ...Object.entries(MASCOT_COLORS).map(([k, c]) =>
            h("button", {
              title: k === "auto" ? L2("Como el tema", "Like the theme") : "",
              style: c ? `background:${c}` : "background:conic-gradient(var(--btn-primary) 0 50%,var(--accent) 0)",
              "aria-label": k,
              "aria-pressed": String(mc === k),
              onclick: () => {
                setLook("radar.mascotColor", k);
                paint();
              },
            }),
          ),
        ),
        h("div", { class: "label", style: "margin:12px 0 6px", text: L2("Tamaño", "Size") }),
        chips("radar.mascotSize", "normal", [
          ["small", L2("Pequeño", "Small")],
          ["normal", L2("Normal", "Normal")],
          ["large", L2("Grande", "Large")],
        ]),
        h(
          "div",
          { class: "lk-row", style: "margin-top:12px" },
          h("label", { class: "label", style: "margin:0", text: L2("Se llama", "Its name") }),
          name,
        ),
        h("div", {
          class: "muted",
          style: "font-size:12px;margin-top:8px",
          text: L2(
            `${mascotName()} vive en el panel de Claude, encima de la caja donde escribes. Pasea, te mira, piensa cuando Claude piensa y celebra cuando termina. Arrástralo, lánzalo o tócalo; si lo zarandeas, se marea. Con el teclado: flechas para saltar, Mayúsculas + flecha para lanzarlo.`,
            `${mascotName()} lives in Claude's panel, on top of the box where you type. It wanders, watches you, thinks while Claude thinks and cheers when it is done. Drag it, throw it or tap it; shake it and it gets dizzy. Keyboard: arrows to hop, Shift + arrow to throw it.`,
          ),
        }),
      ),
      h(
        "div",
        { class: "row", style: "margin-top:22px" },
        h(
          "button",
          {
            class: "btn",
            onclick: () => {
              for (const k of LOOK_KEYS) localStorage.removeItem(k);
              for (const k of Object.keys(localStorage)) if (k.startsWith("radar.tone.")) localStorage.removeItem(k);
              paintLook();
              redrawMascots();
              paint();
              toast(L2("Aspecto como al principio", "Look reset"));
            },
          },
          L2("Dejarlo como al principio", "Reset everything"),
        ),
      ),
    );
  };
  paint();
  drawer(L2("Personalización", "Personalization"), "Radar", body);
}
/** The profile's card: what is chosen now, and the way in. */
function lookCard() {
  const pal = PALETTES().find(p => p[0] === lsGet("radar.palette", "github")) || PALETTES()[0],
    acc = lsGet("radar.accent", "");
  return h(
    "section",
    { class: "pf-sec" },
    h("div", { class: "pf-sh" }, h("h2", { text: L2("Personalización", "Personalization") })),
    h(
      "div",
      { class: "row", style: "gap:12px;align-items:center" },
      mascot(),
      h("div", {
        class: "muted pf-small",
        text: `${L2("Tema", "Theme")}: ${acc ? L2("tu color", "your colour") : pal[1]} · ${mascotName()}`,
      }),
    ),
    h(
      "button",
      { class: "btn", style: "margin-top:10px", onclick: openLook },
      L2("Cambiar colores, tema y mascota", "Change colours, theme and mascot"),
    ),
  );
}

/* ---- Pip: a big-headed little radar robot. Drawn here (own design), dressed with a hat and an extra ---- */
const HATS = () => [
  ["none", L2("Nada", "None")],
  ["grad", L2("Birrete", "Grad cap")],
  ["beanie", L2("Gorro", "Beanie")],
  ["party", L2("Fiesta", "Party")],
  ["crown", L2("Corona", "Crown")],
  ["santa", L2("Navidad", "Santa")],
  ["explorer", L2("Explorador", "Explorer")],
  ["phones", L2("Auriculares", "Headphones")],
  ["cap", L2("Gorra", "Cap")],
  ["bow", L2("Lazo", "Bow")],
];
const EXTRAS = () => [
  ["none", L2("Nada", "None")],
  ["glasses", L2("Gafas", "Glasses")],
  ["shades", L2("Gafas de sol", "Shades")],
  ["tie", L2("Corbata", "Tie")],
  ["bowtie", L2("Pajarita", "Bow tie")],
  ["scarf", L2("Bufanda", "Scarf")],
];
const HAT_SVG = {
  grad: '<path d="M32 -1 L55 6.5 L32 14 L9 6.5Z" fill="#212529"/><path d="M19 10 v6 q13 6 26 0 v-6 L32 14Z" fill="#343a40"/><path d="M51 8 v9" stroke="#fcc419" stroke-width="1.4"/><circle cx="51" cy="18" r="1.9" fill="#fcc419"/>',
  beanie:
    '<path d="M10.5 18 C10.5 3 53.5 3 53.5 18 Z" fill="#e8590c"/><rect x="9" y="14.5" width="46" height="7" rx="3.4" fill="#ffa94d"/><circle cx="32" cy="3" r="4.2" fill="#fff4e6"/>',
  party:
    '<g transform="rotate(12 33 10)"><path d="M24 11 L33 -12 L42 11 Z" fill="#7950f2"/><path d="M27.3 3.5 H38.7 M29.9 -3.2 H36.1" stroke="#ffd43b" stroke-width="2.2"/><circle cx="33" cy="-12" r="3.1" fill="#ffd43b"/></g>',
  crown:
    '<path d="M19 12 L17 -1 L25 5 L32 -4.5 L39 5 L47 -1 L45 12 Z" fill="#fcc419" stroke="#e67700" stroke-width="1.2" stroke-linejoin="round"/><circle cx="32" cy="7" r="1.9" fill="#e03131"/><circle cx="24" cy="8.5" r="1.3" fill="#1c7ed6"/><circle cx="40" cy="8.5" r="1.3" fill="#1c7ed6"/>',
  santa:
    '<path d="M10.5 16 C13 1 45 -5 50.5 10 L53.5 16 Z" fill="#e03131"/><path d="M46 6 C52 1.5 58.5 6 58.5 12.5" stroke="#e03131" stroke-width="5.2" fill="none" stroke-linecap="round"/><circle cx="58.6" cy="14" r="3.8" fill="#fff"/><rect x="8.5" y="13" width="47" height="7" rx="3.4" fill="#fff"/>',
  explorer:
    '<ellipse cx="32" cy="13" rx="27.5" ry="4.6" fill="#a9845a"/><path d="M15 13 C15 -1.5 49 -1.5 49 13 Z" fill="#c9a26b"/><rect x="15.4" y="7.8" width="33.2" height="3.3" fill="#7a5a36"/>',
  phones:
    '<path d="M8.5 28 C8.5 3 55.5 3 55.5 28" fill="none" stroke="#343a40" stroke-width="3.6" stroke-linecap="round"/><rect x="3" y="23.5" width="8.5" height="13.5" rx="3.8" fill="#495057"/><rect x="52.5" y="23.5" width="8.5" height="13.5" rx="3.8" fill="#495057"/><circle cx="7.2" cy="30.2" r="2" fill="var(--mascot)"/><circle cx="56.8" cy="30.2" r="2" fill="var(--mascot)"/>',
  cap: '<path d="M11.5 16.5 C11.5 1.5 52.5 1.5 52.5 16.5 Z" fill="#1971c2"/><path d="M40 15.5 Q57 13 61 18.5 L44 18.5Z" fill="#1864ab"/><circle cx="32" cy="4" r="1.8" fill="#1864ab"/>',
  bow: '<g transform="translate(47 11) rotate(18)"><path d="M0 0 L-8.5 -5.5 L-8.5 5.5Z M0 0 L8.5 -5.5 L8.5 5.5Z" fill="#f06595"/><circle r="2.6" fill="#d6336c"/></g>',
};
const FACE_EXTRA = {
  glasses:
    '<circle cx="23.5" cy="29.5" r="6.8" fill="#fff" fill-opacity=".12" stroke="#343a40" stroke-width="1.7"/><circle cx="40.5" cy="29.5" r="6.8" fill="#fff" fill-opacity=".12" stroke="#343a40" stroke-width="1.7"/><path d="M30.3 29 h3.4" stroke="#343a40" stroke-width="1.7"/>',
  shades:
    '<rect x="16" y="25" width="15" height="9.5" rx="4.2" fill="#111"/><rect x="33" y="25" width="15" height="9.5" rx="4.2" fill="#111"/><path d="M31 28.4 h2" stroke="#111" stroke-width="2.2"/><path d="M18.5 27.4 h4.5 M35.5 27.4 h4.5" stroke="#fff" stroke-opacity=".45" stroke-width="1.4" stroke-linecap="round"/>',
};
const BODY_EXTRA = {
  tie: '<path d="M32 49 l-2.7 2.5 l2.7 2.5 l2.7 -2.5z M32 53.9 l-3.1 8 l3.1 3.2 l3.1 -3.2z" fill="#c92a2a"/>',
  bowtie:
    '<path d="M32 50.6 L25.6 47.4 L25.6 53.8Z M32 50.6 L38.4 47.4 L38.4 53.8Z" fill="#1c7ed6"/><circle cx="32" cy="50.6" r="1.7" fill="#1864ab"/>',
  scarf:
    '<path d="M20.5 48.2 Q32 53.4 43.5 48.2 L43.5 52.4 Q32 57.4 20.5 52.4Z" fill="#f03e3e"/><path d="M37.5 51.5 l1.8 9.5 l4.2 -1 l-1.9 -8.6z" fill="#e03131"/>',
};
const petHat = () => lsGet("radar.mascotHat", "none"),
  petExtra = () => lsGet("radar.mascotExtra", "none");
function mascotSvg(id, hat = petHat(), extra = petExtra()) {
  // a little cube with a screen for a face: original design, minimal on purpose
  const dark = "color-mix(in srgb,var(--mascot) 60%,#000)",
    ink = "#17201b",
    scr = "color-mix(in srgb,var(--mascot) 16%,#f3fbf6)";
  return `<svg viewBox="-4 -14 72 90" aria-hidden="true">
  <ellipse class="m-shadow" cx="32" cy="71.5" rx="16" ry="2.4"/>
  <g class="m-all">
    <rect class="m-foot fl" x="21" y="63" width="7" height="7.5" rx="2.5" fill="${dark}"/><rect class="m-foot fr" x="36" y="63" width="7" height="7.5" rx="2.5" fill="${dark}"/>
    <g transform="rotate(18 11 44)"><rect class="m-arm al" x="7.5" y="40" width="5" height="13" rx="2.5" fill="${dark}"/></g><g transform="rotate(-18 53 44)"><rect class="m-arm ar" x="51.5" y="40" width="5" height="13" rx="2.5" fill="${dark}"/></g>
    <g class="m-headg">
      <g class="m-ant"><circle class="m-wave" cx="32" cy="5" r="4"/><circle class="m-wave w2" cx="32" cy="5" r="4"/><circle class="m-wave w3" cx="32" cy="5" r="4"/>
        <path d="M32 14V7.5" stroke="${dark}" stroke-width="2.2" stroke-linecap="round"/><circle cx="32" cy="5.5" r="2.6" fill="var(--mascot)" stroke="${dark}" stroke-width="1.2"/></g>
      <rect x="10" y="14" width="44" height="50" rx="9" fill="var(--mascot)"/>
      <rect x="10" y="14" width="44" height="50" rx="9" fill="none" stroke="${dark}" stroke-opacity=".35" stroke-width="1.4"/>
      <path d="M15 19.5q0-2.5 2.5-2.5h29" stroke="#fff" stroke-opacity=".35" stroke-width="2" stroke-linecap="round" fill="none"/>
      <rect x="15.5" y="20" width="33" height="27" rx="5" fill="${scr}" stroke="${dark}" stroke-opacity=".45" stroke-width="1.2"/>
      <circle cx="24" cy="55.5" r="2.3" fill="${dark}" opacity=".55"/><rect x="31" y="54" width="10" height="3" rx="1.5" fill="${dark}" opacity=".4"/>
      ${BODY_EXTRA[extra] ? `<g transform="translate(0 6)">${BODY_EXTRA[extra]}</g>` : ""}
      <g class="m-face">
        <ellipse cx="20.5" cy="38.5" rx="2.6" ry="1.5" fill="#ff7a93" opacity=".45"/><ellipse cx="43.5" cy="38.5" rx="2.6" ry="1.5" fill="#ff7a93" opacity=".45"/>
        <g class="m-eyes">
          <g class="m-eye"><rect x="23" y="28" width="3.6" height="6" rx="1.8" fill="${ink}"/></g>
          <g class="m-eye"><rect x="37.4" y="28" width="3.6" height="6" rx="1.8" fill="${ink}"/></g>
          <path class="m-happy" d="M22.3 33q2.5-4 5 0M36.7 33q2.5-4 5 0" fill="none" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>
          <path class="m-closed" d="M22.3 31.5q2.5 2 5 0M36.7 31.5q2.5 2 5 0" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round"/>
          <g class="m-spiral" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"><path d="M24.8 31m-.8 0a.8 .8 0 1 1 1.6 0a1.6 1.6 0 1 1-3.2 0a2.4 2.4 0 1 1 4.8 0"/><path d="M39.2 31m-.8 0a.8 .8 0 1 1 1.6 0a1.6 1.6 0 1 1-3.2 0a2.4 2.4 0 1 1 4.8 0"/></g>
          <g class="m-wow" fill="${ink}"><circle cx="24.8" cy="31" r="2.6"/><circle cx="39.2" cy="31" r="2.6"/><circle cx="25.6" cy="30.2" r=".8" fill="#fff"/><circle cx="40" cy="30.2" r=".8" fill="#fff"/></g>
        </g>
        <path class="m-brow" d="M22 25.5l5 1.3M42 25.5l-5 1.3" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/>
        <path class="m-mouth" d="M29 38q3 2.6 6 0" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
        <path class="m-sadb" d="M29 40q3-2.4 6 0" fill="none" stroke="${ink}" stroke-width="1.7" stroke-linecap="round"/>
        <path class="m-ooh" d="M28.6 39.5q1.7-1.3 3.4 0t3.4 0" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/>
        <ellipse class="m-o" cx="32" cy="39.2" rx="2" ry="1.9" fill="${ink}"/>
        ${FACE_EXTRA[extra] ? `<g transform="translate(32 31) scale(.82) translate(-32 -29.5)">${FACE_EXTRA[extra]}</g>` : ""}<g class="m-cool"><g transform="translate(32 31) scale(.82) translate(-32 -29.5)">${FACE_EXTRA.shades}</g></g>
      </g>
      ${HAT_SVG[hat] ? `<g transform="translate(32 16) scale(.82) translate(-32 -9)">${HAT_SVG[hat]}</g>` : ""}
      <g class="m-stars" fill="#fcc419"><path d="M9 8l1.2 2.6 2.8.4-2 2 .5 2.8L9 14.4 6.5 15.8l.5-2.8-2-2 2.8-.4z"/><path d="M55 6l1 2.2 2.4.3-1.7 1.7.4 2.4L55 11.4l-2.1 1.2.4-2.4-1.7-1.7 2.4-.3z"/></g>
    </g>
    <text class="m-z" x="51" y="10" font-size="9" font-weight="700" fill="var(--muted)">z</text><text class="m-z z2" x="56" y="4" font-size="7" font-weight="700" fill="var(--muted)">z</text>
  </g></svg>`;
}
const mascots = new Set();
let mascotMood = "idle",
  moodTimer = null,
  mascotSeq = 0,
  lastActive = Date.now();
/** A still Pip (profile card, drawer preview, hat buttons): it blinks and follows moods, but does not walk. */
function mascot(hat, extra) {
  const el = h("span", { class: "mascot", "aria-hidden": "true" });
  el.innerHTML = mascotSvg(++mascotSeq, hat, extra);
  el.dataset.mood = mascotMood;
  if (hat) el.dataset.hat = hat;
  else el.dataset.hat = petHat();
  if (!hat) mascots.add(el);
  return el;
}
function redrawMascots() {
  for (const el of mascots) {
    if (el === pet.el) continue;
    el.dataset.hat = petHat();
    el.innerHTML = mascotSvg(++mascotSeq);
  }
  if (pet.el) {
    pet.el.dataset.hat = petHat();
    pet.el.innerHTML = mascotSvg(++mascotSeq);
    pet.measure();
  }
}
/** idle, listen, think, talk, happy, sad, dizzy or sleep; a mood with a time goes back to idle (or think, while Claude is still busy). */
function setMood(m, ms) {
  if (mascotMood === "dizzy" && m !== "dizzy" && Date.now() < pet.dizzyUntil) return;
  mascotMood = m;
  clearTimeout(moodTimer);
  for (const el of mascots) {
    if (!el.isConnected && el !== pet.el && mascots.size > 14) mascots.delete(el);
    else el.dataset.mood = m;
  }
  if (m === "think") pet.say("dots");
  else if (m !== "talk") pet.hush();
  if (ms) moodTimer = setTimeout(() => setMood(typeof chat !== "undefined" && chat.busy ? "think" : "idle"), ms);
}
function wake() {
  lastActive = Date.now();
  if (mascotMood === "sleep") setMood("idle");
}

/* ---- the pet: Pip walks on the top line of Claude's message box, can be dragged, thrown and shaken ---- */
const pet = {
  el: null,
  stage: null,
  bub: null,
  x: 40,
  y: 0,
  vx: 0,
  vy: 0,
  w: 44,
  h: 55,
  mode: "rest",
  target: null,
  face: 1,
  raf: 0,
  last: 0,
  hist: [],
  flips: 0,
  dizzyUntil: 0,
  grab: null,
  lastReact: "",
  nextIdle: 0,
  sizes: { small: 0.8, normal: 1, large: 1.3 },
  box() {
    const P = $("#chatpanel"),
      f = $("#ch-form"),
      hd = P?.querySelector(".ch-h");
    if (!P || !f) return null;
    const pr = P.getBoundingClientRect(),
      z = pr.width / (P.offsetWidth || 1) || 1;
    return {
      z,
      pr,
      W: P.offsetWidth,
      floor: (f.getBoundingClientRect().top - pr.top) / z,
      top: hd ? (hd.getBoundingClientRect().bottom - pr.top) / z + 4 : 0,
    };
  },
  measure() {
    const k = this.sizes[lsGet("radar.mascotSize", "normal")] || 1;
    this.w = Math.round(50 * k);
    this.h = Math.round(62 * k);
    if (this.el) {
      this.el.style.width = this.w + "px";
      this.el.style.height = this.h + "px";
    }
    $("#chatpanel")?.style.setProperty("--pet-lane", this.h - 6 + "px");
    this.clamp(true);
    this.draw();
  },
  foot() {
    return (this.h * (90 - 85.5)) / 90;
  }, // the svg leaves room below the feet
  clamp(snap) {
    const b = this.box();
    if (!b) return;
    this.x = Math.max(4, Math.min(b.W - this.w - 4, this.x));
    if (snap || this.mode === "rest" || this.mode === "walk") this.y = b.floor - this.h + this.foot();
  },
  draw() {
    if (!this.el) return;
    this.el.style.transform = `translate(${this.x.toFixed(1)}px,${this.y.toFixed(1)}px)`;
    this.el.classList.toggle("flip", this.face < 0);
    if (this.bub?.classList.contains("on")) this.placeBub();
  },
  pose(p) {
    if (this.el) this.el.dataset.pose = p;
  },
  go() {
    if (!this.raf) {
      this.last = performance.now();
      this.raf = requestAnimationFrame(t => this.tick(t));
    }
  },
  tick(t) {
    this.raf = 0;
    const dt = Math.min(0.033, (t - this.last) / 1000);
    this.last = t;
    const b = this.box();
    if (!b) return;
    const floor = b.floor - this.h + this.foot();
    if (this.mode === "air") {
      this.vy += 2300 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.el.style.setProperty("--tilt", Math.max(-40, Math.min(40, this.vx / 28)) + "deg");
      if (this.x < 4) {
        this.x = 4;
        this.vx = Math.abs(this.vx) * 0.55;
        this.bonk();
      }
      if (this.x > b.W - this.w - 4) {
        this.x = b.W - this.w - 4;
        this.vx = -Math.abs(this.vx) * 0.55;
        this.bonk();
      }
      if (this.y < b.top) {
        this.y = b.top;
        this.vy = Math.abs(this.vy) * 0.4;
        this.bonk();
      }
      if (this.y >= floor) {
        const hit = this.vy;
        this.y = floor;
        this.vx *= 0.72;
        if (hit > 520) {
          this.vy = -hit * 0.36;
          this.pose("land");
          setTimeout(() => {
            if (this.mode === "air") this.pose("air");
          }, 140);
          if (hit > 1500) this.ouch();
        } else {
          this.vy = 0;
          this.vx = 0;
          this.land();
        }
      }
    } else if (this.mode === "walk") {
      const d = this.target - this.x,
        s = Math.sign(d);
      this.face = s || this.face;
      this.x += s * Math.min(Math.abs(d), 46 * dt * (this.w / 44));
      this.y = floor;
      if (Math.abs(d) < 1) {
        this.mode = "rest";
        this.pose("rest");
        this.save();
      }
    }
    this.draw();
    if (this.mode === "air" || this.mode === "walk") this.go();
  },
  land() {
    this.mode = "rest";
    this.pose("land");
    setTimeout(() => {
      if (this.mode === "rest") this.pose("rest");
    }, 430);
    this.el.style.setProperty("--tilt", "0deg");
    this.save();
    if (Date.now() < this.dizzyUntil) setMood("dizzy", this.dizzyUntil - Date.now() + 400);
  },
  bonk() {
    this.el.classList.remove("poke");
    void this.el.offsetWidth;
    this.el.classList.add("poke");
  },
  ouch() {
    this.say(L2("¡Ay!", "Ouch!"), 900);
    this.dizzyUntil = Date.now() + 2600;
  },
  save() {
    const b = this.box();
    if (b) lsSet("radar.mascotX", +(this.x / Math.max(1, b.W - this.w)).toFixed(3));
  },
  say(what, ms) {
    if (!this.bub) return;
    this.bub.replaceChildren(
      what === "dots"
        ? h("span", { class: "dots" }, h("i"), h("i"), h("i"))
        : what === "love"
          ? h("span", { class: "big", text: "♥ ♥" })
          : what === "sing"
            ? h("span", { class: "note", text: "♪ ♫" })
            : h("span", { text: what }),
    );
    this.bub.classList.add("on");
    this.placeBub();
    clearTimeout(this.bub._t);
    if (ms) this.bub._t = setTimeout(() => this.hush(), ms);
  },
  hush() {
    this.bub?.classList.remove("on");
  },
  placeBub() {
    const b = this.box();
    if (!b) return;
    const bw = this.bub.offsetWidth,
      cx = this.x + this.w / 2;
    let left = Math.max(6, Math.min(b.W - bw - 6, cx - bw / 2));
    this.bub.style.transform = `translate(${left}px,${Math.max(b.top, this.y - this.bub.offsetHeight - 2)}px)`;
    this.bub.style.setProperty("--tail", Math.max(10, Math.min(bw - 10, cx - left)) + "px");
  },
  react() {
    const all = ["wave", "love", "cool", "sing", "jump", "spin"].filter(r => r !== this.lastReact),
      r = all[Math.floor(Math.random() * all.length)];
    this.lastReact = r;
    wake();
    this.el.dataset.react = r;
    if (r === "love") this.say("love", 1400);
    else if (r === "sing") this.say("sing", 2000);
    else if (r === "wave") this.say(SAYS()[Math.floor(Math.random() * SAYS().length)], 1800);
    clearTimeout(this._r);
    this._r = setTimeout(
      () => {
        this.el.dataset.react = "";
      },
      r === "sing" ? 2100 : r === "cool" ? 2000 : 1300,
    );
  },
  hop(dir, hard) {
    wake();
    this.face = dir;
    this.mode = "air";
    this.vx = dir * (hard ? 1500 : 260);
    this.vy = hard ? -320 : -420;
    this.pose("air");
    this.go();
    const now = Date.now();
    this.keys = (this.keys || []).filter(k => now - k.t < 1200);
    if (this.keys.length && this.keys[this.keys.length - 1].d !== dir) this.flips++;
    else this.flips = 0;
    this.keys.push({ t: now, d: dir });
    if (this.flips >= 4) {
      this.flips = 0;
      this.dizzyUntil = now + 3200;
    }
  },
  idle() {
    // what Pip does on its own when nothing happens
    if (!this.el || this.mode !== "rest" || !this.el.isConnected) return;
    const busy = typeof chat !== "undefined" && chat.busy;
    if (Date.now() - lastActive > 60000 && !busy) {
      if (mascotMood !== "sleep") setMood("sleep");
      return;
    }
    if (mascotMood !== "idle" || Date.now() < this.nextIdle) return;
    this.nextIdle = Date.now() + 4000 + Math.random() * 6000;
    const b = this.box();
    if (!b) return;
    const r = Math.random();
    if (r < 0.5) {
      this.target = Math.max(4, Math.min(b.W - this.w - 4, this.x + (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 120)));
      this.mode = "walk";
      this.pose("walk");
      this.go();
    } else if (r < 0.7) {
      this.face = -this.face;
      this.draw();
    }
  },
  mount() {
    const P = $("#chatpanel");
    if (!P || this.el) return;
    this.stage = h("div", { class: "m-stage" });
    this.bub = h("div", { class: "m-bub", "aria-hidden": "true" });
    this.el = h("button", {
      class: "mascot",
      type: "button",
      "aria-label": `${mascotName()}: ${L2("pulsa para que reaccione, flechas para moverlo", "press for a reaction, arrows to move it")}`,
    });
    this.el.dataset.hat = petHat();
    this.el.innerHTML = mascotSvg(++mascotSeq);
    this.el.dataset.mood = mascotMood;
    this.pose("rest");
    mascots.add(this.el);
    this.stage.append(this.el, this.bub);
    P.append(this.stage);
    this.measure();
    const b = this.box();
    if (b) {
      this.x = (Number(lsGet("radar.mascotX", 0.72)) || 0.72) * (b.W - this.w);
      this.clamp(true);
      this.draw();
    }
    const el = this.el;
    el.addEventListener("pointerdown", e => {
      if (e.button) return;
      e.preventDefault();
      wake();
      el.setPointerCapture(e.pointerId);
      const b = this.box();
      if (!b) return;
      this.grab = {
        dx: (e.clientX - b.pr.left) / b.z - this.x,
        dy: (e.clientY - b.pr.top) / b.z - this.y,
        x0: e.clientX,
        y0: e.clientY,
        t0: performance.now(),
        moved: false,
      };
      this.hist = [{ t: performance.now(), x: this.x, y: this.y }];
      this.flips = 0;
      this._dir = 0;
    });
    el.addEventListener("pointermove", e => {
      const g = this.grab;
      if (!g) return;
      if (!g.moved && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 5) return;
      if (!g.moved) {
        g.moved = true;
        this.mode = "drag";
        this.pose("drag");
        this.hush();
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
      const b = this.box();
      if (!b) return;
      const now = performance.now();
      this.x = Math.max(4, Math.min(b.W - this.w - 4, (e.clientX - b.pr.left) / b.z - g.dx));
      this.y = Math.max(b.top, Math.min(b.floor - this.h + this.foot(), (e.clientY - b.pr.top) / b.z - g.dy));
      this.hist.push({ t: now, x: this.x, y: this.y });
      this.hist = this.hist.filter(p => now - p.t < 120);
      const p0 = this.hist[0],
        dtt = (now - p0.t) / 1000 || 0.016,
        vx = (this.x - p0.x) / dtt;
      this.el.style.setProperty("--tilt", Math.max(-35, Math.min(35, -vx / 30)) + "deg");
      const dir = Math.abs(vx) > 700 ? Math.sign(vx) : 0;
      if (dir && dir !== this._dir) {
        if (this._dir) this.flips++;
        this._dir = dir;
        if (this.flips >= 5) {
          this.dizzyUntil = Date.now() + 3500;
          this.say(L2("¡Me mareo!", "I'm dizzy!"), 1200);
          this.flips = 0;
        }
      }
      this.draw();
    });
    const up = e => {
      const g = this.grab;
      this.grab = null;
      if (!g) return;
      if (!g.moved) {
        if (performance.now() - g.t0 < 600) this.react();
        return;
      }
      const now = performance.now(),
        p0 = this.hist[0] || { t: now - 16, x: this.x, y: this.y },
        dtt = Math.max(0.016, (now - p0.t) / 1000);
      this.vx = Math.max(-2400, Math.min(2400, (this.x - p0.x) / dtt));
      this.vy = Math.max(-2400, Math.min(2400, (this.y - p0.y) / dtt));
      this.mode = "air";
      this.pose("air");
      this.go();
    };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("keydown", e => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        this.hop(e.key === "ArrowLeft" ? -1 : 1, e.shiftKey);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this.react();
      }
    });
    el.addEventListener("click", e => e.preventDefault());
    new ResizeObserver(() => {
      if (this.mode !== "drag" && this.mode !== "air") {
        this.clamp(true);
        this.draw();
      }
    }).observe(P);
    $("#ch-input")?.addEventListener("input", () => {
      wake();
      if (mascotMood === "idle" || mascotMood === "listen") setMood("listen", 1600);
    });
  },
};
const SAYS = () =>
  L2(
    ["¡Hola!", "¡A por ese trabajo!", "Aquí estoy", "¿Buscamos ofertas?", "¡Tú puedes!", "Bip bip"],
    ["Hi!", "Let's land that job!", "Right here", "Shall we look for jobs?", "You've got this!", "Beep beep"],
  );
(() => {
  const blink = () => {
    if (["idle", "think", "talk", "listen"].includes(mascotMood))
      for (const el of mascots) {
        el.classList.add("blink");
        setTimeout(() => el.classList.remove("blink"), 140);
      }
    setTimeout(blink, 2600 + Math.random() * 3800);
  };
  setTimeout(blink, 2000);
  let raf = 0,
    px = 0,
    py = 0;
  addEventListener(
    "pointermove",
    e => {
      px = e.clientX;
      py = e.clientY;
      wake();
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!["idle", "listen"].includes(mascotMood)) return;
        for (const el of mascots) {
          if (!el.isConnected) continue;
          const r = el.getBoundingClientRect(),
            dx = px - (r.left + r.width / 2),
            dy = py - (r.top + r.height * 0.4),
            d = Math.hypot(dx, dy) || 1,
            k = Math.min(1, d / 220) * 2.4;
          el.style.setProperty("--ex", ((dx / d) * k).toFixed(2) + "px");
          el.style.setProperty("--ey", ((dy / d) * k * 0.8).toFixed(2) + "px");
        }
      });
    },
    { passive: true },
  );
  addEventListener("keydown", wake, { passive: true });
  setInterval(() => pet.idle(), 1000);
})();

/* in the page: Pip lives in Claude's panel, and the palette button opens the personalization */
(() => {
  pet.mount();
  const tb = document.querySelector(".tabs");
  if (tb)
    tb.addEventListener(
      "wheel",
      e => {
        if (tb.scrollWidth > tb.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          tb.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      },
      { passive: false },
    );
  const b = document.getElementById("look-btn");
  if (b) {
    b.onclick = openLook;
    b.title = b.ariaLabel = L2("Personalización", "Personalization");
  }
})();
