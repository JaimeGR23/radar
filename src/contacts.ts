/** People the person knows, from LinkedIn's own export (Connections.csv): a posting at a company where one of them
 *  works says so, with a message to ask them for a referral. Kept only on this computer and never sent to Claude. */

export type Contact = { name: string; company: string; position: string; url: string };

/** LinkedIn's file starts with a few "Notes:" lines, then the header row. */
export function parseConnections(rows: string[][]): Contact[] {
  const at = rows.findIndex(r => r.some(c => /^first name$/i.test(c.trim())) && r.some(c => /^company$/i.test(c.trim())));
  if (at < 0) throw new Error("This is not LinkedIn's Connections.csv");
  const head = rows[at].map(c => c.trim().toLowerCase()),
    col = (r: string[], n: string) => String(r[head.indexOf(n)] ?? "").trim();
  const out: Contact[] = [],
    seen = new Set<string>();
  for (const r of rows.slice(at + 1)) {
    const name = `${col(r, "first name")} ${col(r, "last name")}`.replace(/\s+/g, " ").trim(),
      company = col(r, "company");
    if (!name || !company) continue;
    const url = /^https:\/\/([\w-]+\.)?linkedin\.com\//i.test(col(r, "url")) ? col(r, "url") : "";
    const k = `${name}|${company}`.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ name: name.slice(0, 80), company: company.slice(0, 120), position: col(r, "position").slice(0, 120), url }); // their e-mail is never kept
  }
  return out;
}

const LEGAL =
  /\b(inc|llc|ltd|limited|plc|corp|corporation|co|company|sl|slu|sa|sau|gmbh|ag|ab|bv|nv|oy|as|aps|srl|spa|sas|sarl|group|holding|holdings|the)\b/g;
export const companyKey = (s: string) =>
  String(s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(LEGAL, " ")
    .replace(/[^a-z0-9]/g, "");

/** Who works at a company: the same name once legal words are gone, or one name starting the other ("Ubisoft" and "Ubisoft Barcelona"; 5 letters at least). */
export function contactMatcher(contacts: Contact[]): (company: string) => Contact[] {
  const byKey = new Map<string, Contact[]>();
  for (const c of contacts) {
    const k = companyKey(c.company);
    if (k) byKey.set(k, [...(byKey.get(k) ?? []), c]);
  }
  const keys = [...byKey.keys()];
  return company => {
    const k = companyKey(company);
    if (!k) return [];
    if (byKey.has(k)) return byKey.get(k)!;
    if (k.length < 5) return [];
    return keys.filter(x => x.length >= 5 && (x.startsWith(k) || k.startsWith(x))).flatMap(x => byKey.get(x)!);
  };
}
