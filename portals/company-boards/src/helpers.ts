// Fetch, text and filter helpers for company-boards-cli: the shared ones (portals/shared), sent with this CLI's
// User-Agent, plus the EU place list. Every board is read through its ATS's public, unauthenticated job-board API.
import { fetchersFor, splitTerms as split } from "../../shared/helpers"

export { decodeEntities, htmlToText, isoDate, matchesAny, writeError, xmlBlocks, xmlTag } from "../../shared/helpers"
export const { fetchText, fetchJSON } = fetchersFor("Mozilla/5.0 (compatible; company-boards-cli/1.0)")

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
  return split(raw).flatMap((t) => (t === "eu" ? EU_TERMS : [t]))
}
