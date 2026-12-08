/** Very personal data never kept, shown or read by Claude: DNI and NIE, IBAN, card and social security numbers,
 *  passport numbers, passwords and access codes, and the secret part of links. Each becomes a marker such as ⟦DNI⟧,
 *  drawn on screen as a black block. Numbers are hidden only when their own check passes, so references, phones
 *  and dates stay. Plain JavaScript: the server uses it and the page carries the same file. */
const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const mod97 = s => { let r = 0; for (const c of s) r = (r * 10 + Number(c)) % 97; return r; };
const ibanOk = s => s.length >= 15 && s.length <= 34 && mod97((s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0) - 55))) === 1;
const luhn = d => { let s = 0; for (let i = 0; i < d.length; i++) { let n = Number(d[d.length - 1 - i]); if (i % 2) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; };
const ssnOk = (a, b, c) => (Number(b) < 1e7 ? Number(b) + Number(a) * 1e7 : Number(a + b)) % 97 === Number(c);
const SECRET_PARAM = /^(otp_?token|token|access_token|id_token|auth_?token|refresh_token|reset_token|magic(_link)?_token|midtoken|midsig|sig|signature|code|key|api_?key|password|pass)$/i;
const ALONE_START = "(?<![\\p{L}\\p{N}])", ALONE_END = "(?![\\p{L}\\p{N}])";
const re = (body, flags = "gu") => new RegExp(ALONE_START + body + ALONE_END, flags);

const PASSWORD = /((?:contraseña|contrasena|password|passwort|mot de passe)(?:[ \t]+[\p{L}]+){0,2}[ \t]*(:|=|\bes\b|\bis\b)[ \t]*)(\S{4,40}?)(?=[\s,;]|\.(?:\s|$)|$)/giu;
const CODE = /((?:c[oó]digo|code|otp|pin|passcode)((?:[ \t]+(?:de[ \t]+)?[\p{L}]+){0,2})[ \t]*(?::|=|\bes\b|\bis\b)?[ \t]*)(\d{4,8})(?![\p{L}\p{N}])/giu;
const PASSPORT = /((?:pasaporte|passport|passeport|reisepass)(?:[ \t]*(?:number|n[º°o]\.?|no\.|núm(?:ero)?\.?|num(?:ero)?\.?))?[ \t]*[:#]?[ \t]*)([A-Z0-9]{6,9})(?![\p{L}\p{N}])/giu;
const NOT_A_CODE = /postal|zip|post|promo|descuento|discount|oferta|offer|referencia|reference|pedido|order|país|country/i;

function hideText(t) {
  return t
    .replace(PASSWORD, (all, pre, sep, val) => /^(es|is)$/i.test(sep) && !/[\d\W_]/u.test(val.replace(/[À-ÿ]/g, "")) ? all : pre + "⟦PASSWORD⟧")
    .replace(CODE, (all, pre, words, val) => NOT_A_CODE.test(words || "") ? all : pre + "⟦CODE⟧")
    .replace(PASSPORT, (all, pre, val) => /\d/.test(val) ? pre + "⟦PASSPORT⟧" : all)
    .replace(re("([A-Z]{2}\\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,3})?)"), all => {
      const parts = all.split(/[ -]/); // "ES91 2100 ... 1332 2026": the longest start that passes
      if (parts.length === 1) return ibanOk(all) ? "⟦IBAN⟧" : all;
      for (let k = parts.length; k >= 3; k--) { const head = parts.slice(0, k); if (ibanOk(head.join(""))) return "⟦IBAN⟧" + all.slice(head.join(" ").length); }
      return all;
    })
    .replace(re("([XYZxyz])[ -]?(\\d{7})[ -]?([A-Za-z])"), (all, x, n, l) => DNI_LETTERS[Number("XYZ".indexOf(x.toUpperCase()) + n) % 23] === l.toUpperCase() ? "⟦NIE⟧" : all)
    .replace(re("(\\d{2}\\.?\\d{3}\\.?\\d{3})(?:-?([A-Za-z])|[ ]([A-Z]))"), (all, n, l1, l2) => DNI_LETTERS[Number(n.replace(/\./g, "")) % 23] === (l1 || l2).toUpperCase() ? "⟦DNI⟧" : all)
    .replace(re("(\\d{2})[ /-]?(\\d{8})[ /-]?(\\d{2})"), (all, a, b, c) => ssnOk(a, b, c) ? "⟦SSN⟧" : all)
    .replace(re("(?:\\d[ -]?){12,18}\\d"), all => { const d = all.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhn(d) ? "⟦CARD⟧" : all; });
}
function hideLink(url) {
  const q = url.indexOf("?"); if (q < 0) return url;
  const hash = url.indexOf("#", q), query = url.slice(q + 1, hash < 0 ? undefined : hash), rest = hash < 0 ? "" : url.slice(hash);
  const kept = query.split("&").filter(p => p && !SECRET_PARAM.test(p.split("=")[0]));
  return url.slice(0, q) + (kept.length ? "?" + kept.join("&") : "") + rest;
}
export function redact(text) {
  return String(text ?? "").split(/(https?:\/\/[^\s<>()"'\]]+)/).map((part, i) => i % 2 ? hideLink(part) : hideText(part)).join("");
}
