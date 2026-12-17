/** Posting texts already read, kept on disk for 45 days (radar/cache/postings): a posting is downloaded once, not again
 *  for every triage, comparison, rescue or interview sheet. Only public advert text is kept here, never mail. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "./store";

export type Read = {
  text: string | null;
  location: string | null;
  closed: boolean;
  source: string;
  error?: string | null;
  link?: string | null;
};
const DIR = join(DATA_DIR, "cache", "postings"),
  KEEP = 45 * 864e5;
const name = (url: string) => join(DIR, new Bun.CryptoHasher("sha1").update(url).digest("hex").slice(0, 20) + ".json");
/** The texts in use stay in memory too, the latest 300 (Radar may stay open for days: thousands of texts of up to 20 KB
 *  each would only grow); an older one is read from disk again when it is needed. */
const memory = new Map<string, Read>(),
  IN_MEMORY = 300;
const remember = (url: string, r: Read) => {
  memory.delete(url);
  memory.set(url, r);
  if (memory.size > IN_MEMORY) memory.delete(memory.keys().next().value!);
};
export const inMemory = () => memory.size;
export const texts = {
  /** What was read from this link, if it had text: from memory, else from disk when younger than 45 days. */
  get(url: string): Read | undefined {
    if (!url) return undefined;
    const m = memory.get(url);
    if (m) return m;
    try {
      const f = name(url);
      if (!existsSync(f) || Date.now() - statSync(f).mtimeMs > KEEP) return undefined;
      const r = JSON.parse(readFileSync(f, "utf8"));
      if (r?.url !== url || !r.text) return undefined;
      const read: Read = { text: r.text, location: r.location ?? null, closed: false, source: r.source ?? "cache", link: r.link ?? null };
      remember(url, read);
      return read;
    } catch {
      return undefined;
    }
  },
  set(url: string, r: Read) {
    if (!url || !r?.text) return;
    remember(url, r);
    try {
      mkdirSync(DIR, { recursive: true });
      writeFileSync(
        name(url),
        JSON.stringify({ url, text: String(r.text).slice(0, 20000), location: r.location ?? null, source: r.source, link: r.link ?? null }),
      );
    } catch {}
  },
  /** A posting found closed: what was kept about it goes. */
  drop(url: string) {
    memory.delete(url);
    try {
      rmSync(name(url), { force: true });
    } catch {}
  },
};
/** Run when Radar opens: texts older than 45 days go. */
export function pruneTexts() {
  try {
    for (const f of readdirSync(DIR)) {
      const p = join(DIR, f);
      if (Date.now() - statSync(p).mtimeMs > KEEP) rmSync(p, { force: true });
    }
  } catch {}
}
