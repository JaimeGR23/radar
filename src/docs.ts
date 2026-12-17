/** The CV, cover letter and message for one posting. Kept as data (a few KB); the page and the PDF are drawn from it when needed. */
export type Cv = {
  headline: string;
  summary: string;
  sections: { title: string; items?: { title: string; place: string; dates: string; points: string[] }[]; list?: string[] }[];
};
export type Doc = {
  company: string;
  title: string;
  url: string;
  posting?: string | null;
  createdAt?: string;
  lang?: string;
  name?: string;
  contact?: string;
  photo?: boolean;
  photoAdvice?: { use: boolean; why: string };
  cv?: Cv;
  letter?: { greeting: string; paragraphs: string[]; closing: string };
  message?: string;
};
const str = (v: any, n: number) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
const strs = (v: any, count: number, n: number) =>
  (Array.isArray(v) ? v : v ? [v] : [])
    .map(x => str(x, n))
    .filter(Boolean)
    .slice(0, count);

/** Claude's answer, reduced to the known shape. */
export function readDoc(a: any): Pick<Doc, "lang" | "cv" | "letter" | "message" | "photoAdvice"> {
  const sections = (Array.isArray(a?.sections) ? a.sections : [])
    .slice(0, 10)
    .map((s: any) => ({
      title: str(s?.title, 80),
      ...(Array.isArray(s?.items) && s.items.length
        ? {
            items: s.items.slice(0, 14).map((i: any) => ({
              title: str(i?.title, 160),
              place: str(i?.place, 160),
              dates: str(i?.dates, 60),
              points: strs(i?.points, 8, 400),
            })),
          }
        : { list: strs(s?.list, 30, 300) }),
    }))
    .filter((s: any) => s.title && (s.items?.length || s.list?.length));
  if (!sections.length || !a?.letter) throw new Error("Claude did not return a complete document");
  return {
    lang: /^[a-z]{2}$/.test(a.lang) ? a.lang : "es",
    cv: { headline: str(a.headline, 160), summary: str(a.summary, 1200), sections },
    letter: { greeting: str(a.letter.greeting, 200), paragraphs: strs(a.letter.paragraphs, 8, 1500), closing: str(a.letter.closing, 200) },
    message: str(a.message, 2500),
    ...(typeof a.photo?.use === "boolean" ? { photoAdvice: { use: a.photo.use, why: str(a.photo.why, 240) } } : {}),
  };
}
/** One text changed by hand in the preview: "cv.sections.0.items.1.title". Only texts that already exist can change. */
export function setText(doc: any, path: string, value: string) {
  const keys = path.split("."),
    last = keys.pop()!;
  if (!["cv", "letter", "message", "name", "contact"].includes(keys[0] ?? last)) throw new Error("Unknown text");
  let at = doc;
  for (const k of keys) {
    if (!at || !Object.hasOwn(at, k)) throw new Error("Unknown text");
    at = at[k];
  }
  if (!at || !Object.hasOwn(at, last) || typeof at[last] !== "string") throw new Error("Unknown text");
  at[last] = value.replace(/ /g, " ").trim().slice(0, 3000);
}
export const letterText = (d: Doc) =>
  d.letter ? [d.letter.greeting, ...d.letter.paragraphs, d.letter.closing, d.name].filter(Boolean).join("\n\n") : "";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const CSS = `@page{size:A4;margin:14mm 15mm}*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:10.5pt/1.45 "Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;color:#1f2933;background:#fff}
header{display:flex;gap:18px;align-items:center;border-bottom:2px solid #2457c5;padding-bottom:12px;margin-bottom:14px}header>div{flex:1;min-width:0}
header img{width:84px;height:84px;border-radius:50%;object-fit:cover}h1{font-size:22pt;line-height:1.1;margin:0;color:#14213d}.hl{font-size:12pt;color:#2457c5;margin-top:3px}.ct{font-size:9.5pt;color:#52606d;margin-top:6px;overflow-wrap:anywhere}
h2{font-size:10.5pt;letter-spacing:.04em;text-transform:uppercase;color:#2457c5;margin:15px 0 6px;break-after:avoid}p{margin:0 0 8px}
.it{margin-bottom:9px;break-inside:avoid}.tl{display:flex;justify-content:space-between;gap:14px}.tl b{font-size:11pt}.dt{color:#52606d;font-size:9.5pt;white-space:nowrap}.pl{color:#52606d}
ul{margin:3px 0 0;padding-left:16px}li{margin-bottom:2px}.ls{display:flex;flex-wrap:wrap;gap:3px 22px;padding:0;margin:0;list-style:none}.letter{font-size:11pt;line-height:1.55}.letter p{margin:0 0 13px}.letter .dt{margin-bottom:18px}
@media screen{body{padding:14mm 15mm;width:210mm;min-height:297mm}[data-p]{border-radius:3px}[data-p]:hover{background:#eaf1ff}[data-p]:focus{outline:2px solid #2457c5;background:#fff}}`;
export function docHtml(d: Doc, kind: "cv" | "letter", photo: string | null): string {
  const t = (tag: string, path: string, text: string, cls = "") =>
    text ? `<${tag}${cls ? ` class="${cls}"` : ""} data-p="${path}">${esc(text)}</${tag}>` : "";
  const head = `<header>${d.photo && photo && kind === "cv" ? `<img src="${photo}" alt="">` : ""}<div>${t("h1", "name", d.name ?? "")}${kind === "cv" ? t("div", "cv.headline", d.cv?.headline ?? "", "hl") : ""}${t("div", "contact", d.contact ?? "", "ct")}</div></header>`;
  const body =
    kind === "cv"
      ? head +
        t("p", "cv.summary", d.cv?.summary ?? "") +
        (d.cv?.sections ?? [])
          .map((s, i) => {
            const p = `cv.sections.${i}`;
            return `<section>${t("h2", `${p}.title`, s.title)}${(s.items ?? []).map((x, j) => `<div class="it"><div class="tl">${t("b", `${p}.items.${j}.title`, x.title)}${t("span", `${p}.items.${j}.dates`, x.dates, "dt")}</div>${t("div", `${p}.items.${j}.place`, x.place, "pl")}${x.points.length ? `<ul>${x.points.map((y, k) => t("li", `${p}.items.${j}.points.${k}`, y)).join("")}</ul>` : ""}</div>`).join("")}${s.list?.length ? `<ul class="ls">${s.list.map((y, k) => t("li", `${p}.list.${k}`, y)).join("")}</ul>` : ""}</section>`;
          })
          .join("")
      : `${head}<div class="letter"><div class="dt">${esc(new Intl.DateTimeFormat(d.lang ?? "es", { dateStyle: "long" }).format(d.createdAt ? new Date(d.createdAt) : new Date()))}</div>${t("p", "letter.greeting", d.letter?.greeting ?? "")}${(d.letter?.paragraphs ?? []).map((x, i) => t("p", `letter.paragraphs.${i}`, x)).join("")}${t("p", "letter.closing", d.letter?.closing ?? "")}<p>${esc(d.name ?? "")}</p></div>`;
  return `<!DOCTYPE html><html lang="${d.lang ?? "es"}"><head><meta charset="utf-8"><title>${esc([d.name, kind === "cv" ? "CV" : d.company].filter(Boolean).join(" - "))}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}
const text = (description?: string) => ({ type: "string", ...(description ? { description } : {}) }),
  many = (items: object) => ({ type: "array", items });
const obj = (properties: Record<string, object>, required = Object.keys(properties)) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
/** What Claude has to return. Claude Code checks it, so a misplaced bracket cannot spoil the answer. */
export const DOC_SCHEMA = obj({
  lang: text("two-letter language code of the CV"),
  headline: text(),
  summary: text("2-3 sentences"),
  sections: many(
    obj(
      {
        title: text(),
        items: many(obj({ title: text(), place: text(), dates: text(), points: many(text()) })),
        list: many(text("for sections without jobs or studies, such as skills")),
      },
      ["title"],
    ),
  ),
  letter: obj({ greeting: text(), paragraphs: many(text()), closing: text() }),
  message: text(),
  photo: obj({ use: { type: "boolean" }, why: text() }),
});
