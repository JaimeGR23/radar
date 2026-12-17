/* ---- the ten styles: each draws Pip and the radar through its own effect, big, in Claude's panel ---- */
const LOOKS = () => [
  ["classic", L2("Clásico", "Classic")],
  ["glass", L2("Cristal", "Glass")],
  ["ascii", L2("Máquina de escribir", "Typewriter")],
  ["bit1", L2("Píxel retro", "Retro pixel")],
  ["duo", L2("Imprenta", "Print shop")],
  ["grey", L2("Monocromo", "Monochrome")],
  ["dots", L2("Matriz de puntos", "Dot matrix")],
  ["candy", L2("Caramelo", "Candy")],
  ["sand", L2("Papel cálido", "Warm paper")],
  ["glow", L2("Neón", "Neon")],
  ["led", L2("Pantalla LED", "LED screen")],
  ["cutout", L2("Terminal", "Terminal")],
  ["btop", L2("Monitor btop", "btop monitor")],
  ["stars", L2("Noche estrellada", "Starry night")],
  ["goth", L2("Gótico", "Gothic")],
];
const LOOK_PAPER = {
  goth: "#0b090c",
  bit1: "#ffffff",
  duo: "#efe8d8",
  grey: "#f4f4f4",
  glow: "#04050a",
  led: "#000000",
  cutout: "#0b0b0b",
  btop: "#060708",
};
/** btop's meter colours, low to high: the boxes' meters and its picture go green, then yellow, then red */
const BTOP_RAMP = ["#77ca9b", "#cbc06c", "#dc4c4c"];
/** paper, ink and a second ink of a look, with the tone you chose */
function lookCols(k) {
  const t = lookTone(k);
  return [LOOK_PAPER[k] || t.tone, t.ink, k === "glow" ? "#e040fb" : k === "ascii" ? lerpHex(t.tone, "#ffffff", 0.75) : t.ink];
}
const DARK_LOOKS = new Set(["glow", "sand", "led", "cutout", "btop", "stars", "goth"]);
let artSrc = null;
/** The radar in grey (rings, sweep, blips), as a picture to put through the effects. */
function artSource() {
  if (artSrc) return artSrc;
  artSrc = new Promise(res => {
    const S = 320,
      c = document.createElement("canvas");
    c.width = c.height = S;
    const x = c.getContext("2d"),
      cx = S / 2,
      cy = S * 0.56;
    x.strokeStyle = "rgba(150,150,150,.75)";
    x.lineWidth = 3;
    for (const r of [70, 112, 154]) {
      x.beginPath();
      x.arc(cx, cy, r, 0, 7);
      x.stroke();
    }
    x.lineWidth = 2;
    x.strokeStyle = "rgba(150,150,150,.45)";
    x.beginPath();
    x.moveTo(cx - 158, cy);
    x.lineTo(cx + 158, cy);
    x.moveTo(cx, cy - 158);
    x.lineTo(cx, cy + 158);
    x.stroke();
    const g = x.createConicGradient ? x.createConicGradient(-Math.PI / 2, cx, cy) : null;
    if (g) {
      g.addColorStop(0, "rgba(230,230,230,.55)");
      g.addColorStop(0.16, "rgba(230,230,230,0)");
      g.addColorStop(1, "rgba(230,230,230,0)");
      x.fillStyle = g;
      x.beginPath();
      x.arc(cx, cy, 154, 0, 7);
      x.fill();
    }
    for (const [a, r] of [
      [0.9, 130],
      [2.4, 92],
      [4.1, 140],
    ]) {
      x.fillStyle = "rgba(245,245,245,.95)";
      x.beginPath();
      x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5, 0, 7);
      x.fill();
    }
    x.fillStyle = "rgba(200,200,200,.9)";
    x.beginPath();
    x.arc(cx, cy, 26, 0, 7);
    x.fill();
    res(c);
  });
  return artSrc;
}
/** Light (0..1) and cover (0..1) of the picture on an nx by ny grid. */
function artGrid(src, nx, ny, asp = 1) {
  const c = document.createElement("canvas");
  c.width = nx;
  c.height = ny;
  const x = c.getContext("2d");
  const k = Math.min(nx / asp, ny);
  x.drawImage(src, (nx - k * asp) / 2, (ny - k) / 2, k * asp, k);
  const d = x.getImageData(0, 0, nx, ny).data,
    L = new Float32Array(nx * ny),
    A = new Float32Array(nx * ny);
  for (let i = 0; i < nx * ny; i++) {
    A[i] = d[i * 4 + 3] / 255;
    L[i] = A[i] ? (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255 : 0;
  }
  return { L, A };
}
const hexA = (h, a) => {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
};
function lerpHex(a, b, t) {
  const p = parseInt(a.slice(1), 16),
    q = parseInt(b.slice(1), 16),
    m = s => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return "#" + [m(16), m(8), m(0)].map(v => v.toString(16).padStart(2, "0")).join("");
}
/** Draw the picture through a style's effect onto a canvas w by h (CSS px), scale k for small pictures. */
function drawArt(cv, look, src, w, h, k = 1) {
  const kind = { goth: "sand", candy: "dots" }[look] || look;
  const [paper, ink, acc] = lookCols(look),
    dark = DARK_LOOKS.has(look),
    x = cv.getContext("2d");
  x.clearRect(0, 0, w, h);
  const val = (L, A, i) => (dark || kind === "ascii" ? A[i] * L[i] : A[i] * (1 - L[i] * 0.82)); // how much ink a cell gets
  const r = rnd(4242);
  if (kind === "btop") {
    // a braille graph: each character cell holds 2 by 4 dots, coloured by height like btop's meters
    const cw = Math.max(3, 5 * k),
      ch = Math.max(6, 10 * k),
      nx = Math.floor(w / cw),
      ny = Math.floor(h / ch),
      { L, A } = artGrid(src, nx * 2, ny * 4, 2),
      dot = Math.max(0.8, cw * 0.17);
    x.fillStyle = hexA("#ffffff", 0.05);
    for (let j = 0; j < ny; j++) x.fillRect(0, j * ch + ch - 0.5, w, 0.5);
    for (let j = 0; j < ny * 4; j++) {
      const up = 1 - j / (ny * 4),
        col = up < 0.5 ? lerpHex(BTOP_RAMP[0], BTOP_RAMP[1], up * 2) : lerpHex(BTOP_RAMP[1], BTOP_RAMP[2], (up - 0.5) * 2);
      x.fillStyle = col;
      for (let i = 0; i < nx * 2; i++) {
        const v = A[j * nx * 2 + i] * L[j * nx * 2 + i];
        if (v < 0.12 + (((i * 7 + j * 3) % 5) / 5) * 0.18) continue;
        x.beginPath();
        x.arc((i >> 1) * cw + (i & 1 ? cw * 0.68 : cw * 0.28), (j >> 2) * ch + ((j & 3) + 0.5) * (ch / 4), dot, 0, 7);
        x.fill();
      }
    }
    return;
  }
  if (kind === "ascii" || kind === "cutout") {
    const cw = Math.max(4, 7 * k),
      ch = Math.max(6, 12 * k),
      nx = Math.floor(w / cw),
      ny = Math.floor(h / ch),
      { L, A } = artGrid(src, nx, ny, ch / cw),
      ramp = " .:-=+*#%@",
      txt = "pip.txt radar ok scanning jobs ";
    x.font = `${Math.round(ch * 0.92)}px ui-monospace,Consolas,monospace`;
    x.textBaseline = "top";
    let t = 0;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const n = j * nx + i,
          v = val(L, A, n);
        if (v < 0.06) continue;
        if (kind === "ascii") {
          x.fillStyle = lerpHex(acc, ink, Math.min(0.85, (j / ny) * 0.95));
          x.fillText(ramp[Math.min(9, Math.round(v * 9))], i * cw, j * ch);
        } else {
          if (A[n] < 0.35 || L[n] < 0.66) continue;
          x.fillStyle = hexA(acc, 0.85);
          x.fillRect(i * cw, j * ch, cw, ch);
          x.fillStyle = hexA(ink, 0.35 + 0.65 * L[n]);
          x.fillText(txt[t++ % txt.length], i * cw + 0.5, j * ch);
        }
      }
    return;
  }
  if (kind === "bit1" || kind === "duo" || kind === "grey") {
    const px = kind === "grey" ? 2 : 3,
      nx = Math.ceil(w / px),
      ny = Math.ceil(h / px),
      { L, A } = artGrid(src, nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = val(L, A, j * nx + i),
          t = BAYER[j & 7][i & 7];
        if (kind === "grey") {
          const l = v * 3,
            q = Math.floor(l) + (l % 1 > t ? 1 : 0);
          if (q) {
            x.fillStyle = hexA(ink, q / 3);
            x.fillRect(i * px, j * px, px, px);
          }
        } else if (v > t) {
          x.fillStyle = ink;
          x.fillRect(i * px, j * px, px, px);
        }
      }
    return;
  }
  if (kind === "dots" || kind === "led") {
    const g = (kind === "led" ? 7 : 9) * k,
      nx = Math.floor(w / g),
      ny = Math.floor(h / g),
      { L, A } = artGrid(src, nx, ny);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = val(L, A, j * nx + i),
          cx = i * g + g / 2,
          cy = j * g + g / 2;
        if (kind === "dots") {
          x.fillStyle = hexA(ink, 0.08);
          x.beginPath();
          x.arc(cx, cy, g * 0.14, 0, 7);
          x.fill();
          if (v > 0.05) {
            x.fillStyle = ink;
            x.beginPath();
            x.arc(cx, cy, g * 0.47 * Math.sqrt(v), 0, 7);
            x.fill();
          }
        } else {
          const q = Math.round(v * 5) / 5;
          x.fillStyle = q > 0 ? hexA(q > 0.7 ? acc : ink, 0.18 + 0.82 * q) : hexA(ink, 0.08);
          if (q > 0.6) {
            x.shadowColor = hexA(ink, 0.9);
            x.shadowBlur = 6 * k;
          } else x.shadowBlur = 0;
          x.beginPath();
          x.arc(cx, cy, g * 0.38, 0, 7);
          x.fill();
        }
      }
    x.shadowBlur = 0;
    return;
  }
  // stipple looks: glow, sand, stars
  const nx = Math.ceil(w / 2),
    ny = Math.ceil(h / 2),
    { L, A } = artGrid(src, nx, ny),
    n = Math.round((w * h) / (kind === "sand" ? 1.6 : kind === "glow" ? 5 : 2.6));
  if (kind === "stars")
    for (let i = 0; i < (w * h) / 700; i++) {
      x.fillStyle = hexA(ink, 0.2 + r() * 0.6);
      const s = r() < 0.9 ? 1 : 1.6;
      x.fillRect(r() * w, r() * h, s, s);
    }
  if (kind === "glow") {
    x.globalCompositeOperation = "lighter";
    x.shadowBlur = 5 * k;
  }
  for (let i = 0; i < n; i++) {
    const px = r() * w,
      py = r() * h,
      v = val(L, A, Math.min(ny - 1, (py / 2) | 0) * nx + Math.min(nx - 1, (px / 2) | 0));
    if (r() > v * (kind === "stars" ? 1.1 : 1)) continue;
    if (kind === "glow") {
      const c = lerpHex(ink, acc, py / h);
      x.fillStyle = c;
      x.shadowColor = c;
      const s = r() < 0.85 ? 1 : 1.8;
      x.fillRect(px, py, s, s);
    } else {
      x.fillStyle = hexA(kind === "sand" && r() < 0.25 ? acc : ink, 0.55 + r() * 0.45);
      x.fillRect(px, py, kind === "stars" && r() < 0.04 ? 1.8 : 1, kind === "stars" && r() < 0.04 ? 1.8 : 1);
    }
  }
  x.globalCompositeOperation = "source-over";
  x.shadowBlur = 0;
}
/** A small picture of a style for the drawer. */
function lookThumb(look) {
  if (!LOOK_TONE[look]) return h("span", { class: "lk-sw2" + (look === "glass" ? " glass" : "") });
  const c = h("canvas", { "aria-hidden": "true" });
  c.width = 118;
  c.height = 72;
  c.style.background = lookCols(look)[0];
  artSource().then(src => drawArt(c, look, src, 118, 72, 0.6));
  return c;
}
/** btop colours its boxes in turn (cpu green, mem olive, net purple, proc red): each box of a view or a drawer gets the
 *  next colour, in the order they are drawn, whatever their place in the page's structure. */
(() => {
  let t = 0;
  const tint = () => {
    if (document.documentElement.dataset.look !== "btop") return;
    for (const root of document.querySelectorAll(".view, #layer")) {
      let i = 0;
      for (const b of root.querySelectorAll(".card,.tile,.kpi,.box,.scrape-card")) {
        const n = String((i++ % 4) + 1);
        if (b.dataset.bx !== n) b.dataset.bx = n;
      }
    }
  };
  const later = () => {
    clearTimeout(t);
    t = setTimeout(tint, 60);
  };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  new MutationObserver(later).observe(document.documentElement, { attributes: true, attributeFilter: ["data-look"] });
  later();
})();
