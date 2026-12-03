// Shared fetch, text and filter helpers for company-boards-cli.
// Every board is read through its ATS's public, unauthenticated job-board API.

export function writeError(error: string, code: string): void {
  process.stderr.write(JSON.stringify({ error, code }) + "\n")
}

const UA = "Mozilla/5.0 (compatible; company-boards-cli/1.0)"

/** Fetch with exponential backoff + jitter on 429/5xx. Returns null on a 404. */
export async function fetchText(
  url: string,
  init: { method?: string; body?: string; accept?: string } = {},
): Promise<string | null> {
  const maxRetries = 6
  let delay = 500
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(url, {
      method: init.method ?? "GET",
      body: init.body,
      headers: {
        "User-Agent": UA,
        Accept: init.accept ?? "application/json, text/xml, application/xml;q=0.9, */*;q=0.8",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      redirect: "follow",
      signal: AbortSignal.timeout(20000),
    })
    if (response.status === 429 || response.status >= 500) {
      if (attempt === maxRetries) throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
      const jitter = Math.floor(Math.random() * 500)
      await new Promise((r) => setTimeout(r, delay + jitter))
      delay = Math.min(delay * 2, 8000)
      continue
    }
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`Request failed: ${response.status} ${response.statusText} (${url})`)
    return response.text()
  }
  throw new Error("Request failed after max retries")
}

export async function fetchJSON<T>(url: string, init: { method?: string; body?: string } = {}): Promise<T | null> {
  const text = await fetchText(url, { ...init, accept: "application/json" })
  return text === null ? null : (JSON.parse(text) as T)
}

function numericEntity(cp: number): string {
  return cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ""
}

export function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, dec) => numericEntity(parseInt(dec, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, hex) => numericEntity(parseInt(hex, 16)))
    .replace(/&amp;/g, "&")
}

/** HTML fragment -> readable plain text with paragraph breaks preserved. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<\/(p|div|h[1-6]|ul|ol|li|section)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim()
}

/** First match of an XML tag's inner text (CDATA unwrapped, entities decoded). */
export function xmlTag(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(xml)
  if (!m) return null
  const inner = m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim()
  return inner ? decodeEntities(inner) : null
}

export function xmlBlocks(xml: string, tag: string): string[] {
  return xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>`, "gi")) ?? []
}

/** Normalize any parseable date to YYYY-MM-DD, else null. */
export function isoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null
  const d = typeof value === "number" ? new Date(value) : new Date(String(value).replace(" UTC", "Z"))
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

// Places a Spanish/EU citizen can work without a visa (EU + EEA + Switzerland),
// as country names and the cities game studios and trading firms actually list.
export const EU_TERMS = [
  "austria", "belgium", "bulgaria", "croatia", "cyprus", "czech", "czechia", "denmark", "estonia", "finland",
  "france", "germany", "greece", "hungary", "ireland", "italy", "latvia", "lithuania", "luxembourg", "malta",
  "netherlands", "poland", "portugal", "romania", "slovakia", "slovenia", "spain", "sweden", "norway",
  "iceland", "liechtenstein", "switzerland", "europe", "emea", "eu",
  "amsterdam", "utrecht", "rotterdam", "barcelona", "madrid", "valencia", "malaga", "stockholm", "malmo",
  "malmö", "gothenburg", "skovde", "skövde", "umea", "umeå", "uppsala", "helsinki", "espoo", "copenhagen",
  "dublin", "warsaw", "warszawa", "krakow", "kraków", "wroclaw", "wrocław", "katowice", "rzeszow", "prague",
  "praha", "brno", "bucharest", "iasi", "cluj", "paris", "lyon", "montpellier", "bordeaux", "annecy", "berlin",
  "frankfurt", "hamburg", "munich", "münchen", "dortmund", "mainz", "zurich", "zürich", "zug", "geneva",
  "lausanne", "oslo", "vienna", "lisbon", "porto", "brussels", "ghent", "milan", "turin",
]

/** Split a comma- or pipe-separated flag value into lowercase terms; "eu" expands to EU_TERMS. */
export function splitTerms(raw: string | undefined): string[] {
  if (!raw) return []
  const terms = raw.split(/[,|]/).map((t) => t.trim().toLowerCase()).filter(Boolean)
  return terms.flatMap((t) => (t === "eu" ? EU_TERMS : [t]))
}

/**
 * Whole-word match, so "engine" does not match "engineer" and "eu" does not
 * match "neural". A trailing "*" asks for a prefix match instead ("render*"
 * matches "rendering").
 */
export function matchesAny(text: string, terms: string[]): boolean {
  if (terms.length === 0) return true
  const hay = text.toLowerCase()
  return terms.some((t) => {
    const prefix = t.endsWith("*")
    const escaped = (prefix ? t.slice(0, -1) : t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const end = prefix ? "" : "(?=$|[^\\p{L}\\p{N}+#])"
    return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}${end}`, "u").test(hay)
  })
}
