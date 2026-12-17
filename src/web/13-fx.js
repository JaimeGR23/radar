/* ---- effects behind the window: dither (your colours, 1-bit, greys), sand grain (CSS), starlight stipple; LED numbers are CSS ---- */
const FX = () => [
  ["none", L2("Ninguno", "None")],
  ["grain", L2("Grano de arena", "Sand grain")],
  ["dither", L2("Trama", "Dither")],
  ["stars", L2("Estrellas", "Starlight")],
];
const DITHERS = () => [
  ["duo", L2("Tus colores", "Your colours")],
  ["mono", L2("Blanco y negro (1 bit)", "Black and white (1-bit)")],
  ["grey", L2("Grises", "Greys")],
];
const BAYER = (() => {
  const m = [[0]];
  let b = m;
  for (let n = 1; n < 8; n *= 2) {
    const k = n * 2,
      o = Array.from({ length: k }, () => Array(k));
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = b[y][x] * 4;
        o[y][x] = v;
        o[y][x + n] = v + 2;
        o[y + n][x] = v + 3;
        o[y + n][x + n] = v + 1;
      }
    b = o;
  }
  return b.map(r => r.map(v => (v + 0.5) / 64));
})();
function fxColors() {
  const cs = getComputedStyle(document.documentElement),
    rgb = c => {
      const x = document.createElement("canvas").getContext("2d");
      x.fillStyle = c || "#000";
      const v = x.fillStyle;
      if (v[0] === "#") return [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16));
      const m = v.match(/[\d.]+/g) || [0, 0, 0];
      return m.slice(0, 3).map(Number);
    };
  return {
    accent: rgb(cs.getPropertyValue("--accent").trim()),
    fg: rgb(cs.getPropertyValue("--fg").trim()),
    dark: document.documentElement.dataset.theme === "dark",
  };
}
/** The radar field: a glow from the top right corner with faint rings, 0..1. */
function fxField(x, y, w, h) {
  const cx = w * 0.86,
    cy = -h * 0.08,
    R = Math.hypot(w, h),
    d = Math.hypot(x - cx, y - cy) / R,
    glow = Math.exp(-((d / 0.36) ** 2)),
    ring = Math.max(0, 1 - Math.abs(((d * 9) % 1) - 0.5) * 14) * Math.max(0, 1 - d * 1.2);
  const low = Math.exp(-((Math.hypot(x - w * 0.05, y - h * 1.05) / R / 0.32) ** 2));
  return Math.min(1, glow * 0.62 + ring * 0.24 + low * 0.26);
}
function drawDither(ctx, w, h, mode, col) {
  const img = ctx.createImageData(w, h),
    p = img.data,
    [ar, ag, ab] = mode === "duo" ? col.accent : col.fg;
  const a = mode === "duo" ? (col.dark ? 100 : 85) : mode === "mono" ? (col.dark ? 120 : 110) : 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = fxField(x, y, w, h),
        t = BAYER[y & 7][x & 7],
        i = (y * w + x) * 4;
      let alpha = 0;
      if (mode === "grey") {
        const l = v * 3,
          k = Math.floor(l) + (l % 1 > t ? 1 : 0);
        alpha = k * (col.dark ? 34 : 30);
      } else if (v > t) alpha = a;
      if (alpha) {
        p[i] = ar;
        p[i + 1] = ag;
        p[i + 2] = ab;
        p[i + 3] = alpha;
      }
    }
  ctx.putImageData(img, 0, 0);
}
function rnd(seed) {
  let s = seed >>> 0 || 1;
  return () => (s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) / 4294967296;
}
function starField(w, h) {
  const r = rnd(7919),
    n = Math.round((w * h) / 520),
    out = [];
  for (let i = 0, m = Math.round((w * h) / 45); i < m; i++) {
    const x = r() * w,
      y = r() * h,
      band = Math.abs(y / h - (0.85 - 0.7 * (x / w)));
    if (r() > Math.exp(-((band / 0.11) ** 2))) continue;
    out.push({ x, y, s: 0.8, b: 0.06 + r() * 0.12, dust: 1 });
  } // the stipple of the milky way
  for (let i = 0; i < n; i++) {
    let x = r() * w,
      y = r() * h;
    const band = Math.abs(y / h - (0.85 - 0.7 * (x / w)));
    if (band > 0.22 && r() < 0.55) continue; // a milky way across the window
    out.push({ x, y, s: r() < 0.9 ? 0.7 + r() * 0.5 : 1.2 + r() * 1, b: 0.35 + r() * 0.65, tw: r() < 0.14, ph: r() * 6.3 });
  }
  return out;
}
function drawStars(ctx, w, h, col, stars, t) {
  ctx.clearRect(0, 0, w, h);
  const [fr, fg2, fb] = col.dark ? [235, 240, 255] : col.fg,
    [ar, ag, ab] = col.accent;
  for (const s of stars) {
    let b = s.b * (col.dark ? 1 : 0.4);
    if (s.tw && t != null) b *= 0.45 + 0.55 * Math.abs(Math.sin(t / 900 + s.ph));
    const tint = s.s > 1.2 && !s.dust;
    ctx.fillStyle = `rgba(${tint ? ar : fr},${tint ? ag : fg2},${tint ? ab : fb},${b.toFixed(3)})`;
    ctx.fillRect(s.x, s.y, s.s, s.s);
    if (col.dark && s.s > 1.3) {
      ctx.fillStyle = `rgba(${ar},${ag},${ab},${(b * 0.18).toFixed(3)})`;
      ctx.fillRect(s.x - 1, s.y - 1, s.s + 2, s.s + 2);
    }
  }
}
const fx = {
  cv: null,
  ctx: null,
  stars: null,
  raf: 0,
  key: "",
  shoot: null,
  kind() {
    return document.documentElement.dataset.fx || "none";
  },
  refresh(force) {
    const k = this.kind(),
      r = document.documentElement.dataset,
      key = [
        k,
        r.dither,
        r.theme,
        r.palette,
        r.accent,
        r.oled,
        r.look,
        getComputedStyle(document.documentElement).getPropertyValue("--accent"),
        innerWidth,
        innerHeight,
      ].join("|");
    if (!force && key === this.key) return;
    this.key = key;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (k !== "dither" && k !== "stars") {
      if (this.cv) this.cv.hidden = true;
      return;
    }
    if (!this.cv) {
      this.cv = h("canvas", { class: "fx-cv", "aria-hidden": "true" });
      document.body.prepend(this.cv);
      this.ctx = this.cv.getContext("2d");
    }
    this.cv.hidden = false;
    const col = fxColors();
    if (k === "dither") {
      const px = 2,
        w = Math.ceil(innerWidth / px),
        hh = Math.ceil(innerHeight / px);
      this.cv.width = w;
      this.cv.height = hh;
      this.cv.dataset.k = "dither";
      drawDither(this.ctx, w, hh, r.dither || "duo", col);
      return;
    }
    const dpr = Math.min(2, devicePixelRatio || 1),
      w = innerWidth,
      hh = innerHeight;
    this.cv.width = Math.round(w * dpr);
    this.cv.height = Math.round(hh * dpr);
    this.cv.dataset.k = "stars";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.stars = starField(w, hh);
    drawStars(this.ctx, w, hh, col, this.stars, null);
    if (col.dark && r.motion !== "reduced" && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
      let last = 0;
      const loop = t => {
        this.raf = requestAnimationFrame(loop);
        if (document.hidden || t - last < 66) return;
        last = t;
        drawStars(this.ctx, w, hh, col, this.stars, t);
        this.meteor(t, w, hh);
      };
      this.raf = requestAnimationFrame(loop);
    }
  },
  meteor(t, w, hh) {
    const c = this.ctx;
    if (!this.shoot && Math.random() < 0.004) this.shoot = { x: w * (0.3 + Math.random() * 0.6), y: hh * Math.random() * 0.35, t0: t };
    const s = this.shoot;
    if (!s) return;
    const k = (t - s.t0) / 900;
    if (k > 1) {
      this.shoot = null;
      return;
    }
    const x = s.x - k * 260,
      y = s.y + k * 130,
      g = c.createLinearGradient(x, y, x + 70, y - 35);
    g.addColorStop(0, `rgba(255,255,255,${(1 - k) * 0.9})`);
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.strokeStyle = g;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 70, y - 35);
    c.stroke();
  },
  /** A small picture of an effect for the personalization drawer. */
  thumb(k, mode) {
    const c = h("canvas", { class: "lk-fxprev", "aria-hidden": "true" }),
      w = 96,
      hh = 56;
    c.width = w;
    c.height = hh;
    const x = c.getContext("2d"),
      col = fxColors();
    if (k === "dither") {
      const t = document.createElement("canvas");
      t.width = w / 2;
      t.height = hh / 2;
      drawDither(t.getContext("2d"), w / 2, hh / 2, mode || "duo", col);
      x.imageSmoothingEnabled = false;
      x.drawImage(t, 0, 0, w, hh);
    } else if (k === "stars") drawStars(x, w, hh, col, starField(w, hh).concat(starField(w, hh)), null);
    else if (k === "grain") c.classList.add("grainy");
    return c;
  },
};
(() => {
  let t = 0;
  const later = () => {
    clearTimeout(t);
    t = setTimeout(() => fx.refresh(), 120);
  };
  new MutationObserver(later).observe(document.documentElement, {
    attributes: true,
    attributeFilter: [
      "data-fx",
      "data-dither",
      "data-theme",
      "data-palette",
      "data-accent",
      "data-oled",
      "data-look",
      "data-motion",
      "style",
    ],
  });
  addEventListener("resize", later);
  fx.refresh(true);
})();
