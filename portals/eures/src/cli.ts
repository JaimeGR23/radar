// EURES (europa.eu/eures): postings from the public employment services of Europe, every trade, no account needed.
// Usage: search -q "recepcionista|administrativa" -l "Valencia, España|Madrid, España" --jobage 7
import { stripHtml } from "../../../src/posting";

export const API = "https://europa.eu/eures/api/jv-searchengine/public";
const CRAWL_DELAY = 10_000; // europa.eu/robots.txt

const PROVINCES: Record<string, string> = {
  ES111: "A Coruña",
  ES112: "Lugo",
  ES113: "Ourense",
  ES114: "Pontevedra",
  ES120: "Asturias",
  ES130: "Cantabria",
  ES211: "Álava",
  ES212: "Gipuzkoa",
  ES213: "Bizkaia",
  ES220: "Navarra",
  ES230: "La Rioja",
  ES241: "Huesca",
  ES242: "Teruel",
  ES243: "Zaragoza",
  ES300: "Madrid",
  ES411: "Ávila",
  ES412: "Burgos",
  ES413: "León",
  ES414: "Palencia",
  ES415: "Salamanca",
  ES416: "Segovia",
  ES417: "Soria",
  ES418: "Valladolid",
  ES419: "Zamora",
  ES421: "Albacete",
  ES422: "Ciudad Real",
  ES423: "Cuenca",
  ES424: "Guadalajara",
  ES425: "Toledo",
  ES431: "Badajoz",
  ES432: "Cáceres",
  ES511: "Barcelona",
  ES512: "Girona",
  ES513: "Lleida",
  ES514: "Tarragona",
  ES521: "Alicante",
  ES522: "Castellón",
  ES523: "Valencia",
  ES531: "Ibiza y Formentera",
  ES532: "Mallorca",
  ES533: "Menorca",
  ES611: "Almería",
  ES612: "Cádiz",
  ES613: "Córdoba",
  ES614: "Granada",
  ES615: "Huelva",
  ES616: "Jaén",
  ES617: "Málaga",
  ES618: "Sevilla",
  ES620: "Murcia",
  ES630: "Ceuta",
  ES640: "Melilla",
  ES703: "El Hierro",
  ES704: "Fuerteventura",
  ES705: "Gran Canaria",
  ES706: "La Gomera",
  ES707: "La Palma",
  ES708: "Lanzarote",
  ES709: "Tenerife",
};
const ALSO: Record<string, string> = {
  coruna: "ES111",
  vigo: "ES114",
  oviedo: "ES120",
  gijon: "ES120",
  santander: "ES130",
  vitoria: "ES211",
  "san sebastian": "ES212",
  donostia: "ES212",
  guipuzcoa: "ES212",
  bilbao: "ES213",
  vizcaya: "ES213",
  pamplona: "ES220",
  logrono: "ES230",
  gerona: "ES512",
  lerida: "ES513",
  alacant: "ES521",
  elche: "ES521",
  castello: "ES522",
  palma: "ES532",
  "las palmas": "ES705",
  cartagena: "ES620",
  jerez: "ES612",
  ibiza: "ES531",
};
const COUNTRIES = "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IS IT LV LI LT LU MT NL NO PL PT RO SK SI ES SE CH".split(" ");
const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const countryOf = new Map<string, string>();
for (const lang of ["es", "en"]) {
  const n = new Intl.DisplayNames([lang], { type: "region" });
  for (const c of COUNTRIES) countryOf.set(fold(n.of(c)!), c);
}
const provinceOf = (text: string): string | null => {
  const t = ` ${fold(text).replace(/[^a-z]+/g, " ")} `;
  for (const [name, code] of [...Object.entries(ALSO), ...Object.entries(PROVINCES).map(([c, n]) => [fold(n), c] as const)].sort(
    (a, b) => b[0].length - a[0].length,
  ))
    if (t.includes(` ${name} `)) return code;
  return null;
};
/** "Gandia, Valencia, España" -> { country: "ES", province: "ES523" }; a place outside EURES gives null. */
export function placeCode(place: string): { country: string; province: string | null } | null {
  const parts = place
      .split(",")
      .map(x => x.trim())
      .filter(Boolean),
    last = parts.at(-1) ?? "";
  const country = countryOf.get(fold(last)) ?? (provinceOf(last) ? "ES" : null);
  return country ? { country, province: country === "ES" ? provinceOf(parts.join(" , ")) : null } : null;
}
const sentence = (t: string) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);

export function toRow(j: any) {
  const codes: string[] = Object.entries<any>(j.locationMap ?? {})
    .flatMap(([c, r]) => (r?.length ? r : [c]))
    .map((x: any) => String(x).toUpperCase());
  const name = (c: string) => PROVINCES[c] ?? new Intl.DisplayNames(["es"], { type: "region" }).of(c.slice(0, 2).replace("EL", "GR")) ?? c;
  const ref = Buffer.from(String(j.id), "base64").toString().split(" ")[0];
  return {
    id: j.id,
    title: sentence(String(j.title ?? "").trim()),
    company: j.employer?.name || `Empresa sin nombre (ref. ${ref})`,
    codes,
    location: [...new Set(codes.map(name))].slice(0, 3).join(", ") || null,
    date: j.creationDate ? new Date(j.creationDate).toISOString().slice(0, 10) : null,
    url: `https://europa.eu/eures/portal/jv-se/jv-details/${j.id}`,
    description: stripHtml(String(j.description ?? "")).slice(0, 2800),
  };
}

if (process.argv[2] === "search") {
  const flag = (n: string) => {
    const i = process.argv.indexOf(n);
    return i > 0 ? (process.argv[i + 1] ?? "") : "";
  };
  const split = (s: string) =>
    s
      .split("|")
      .map(x => x.trim())
      .filter(Boolean);
  const places = split(flag("-l"))
      .map(placeCode)
      .filter(x => x !== null),
    days = Number(flag("--jobage")) || 7;
  const locationCodes = [
    ...new Set(places.map(p => (p.province ? p.province.slice(0, 4) : p.country === "GR" ? "EL" : p.country).toLowerCase())),
  ];
  const results = new Map<string, any>();
  if (locationCodes.length)
    for (const [i, q] of split(flag("-q")).slice(0, 8).entries()) {
      if (i) await Bun.sleep(CRAWL_DELAY);
      const r = await fetch(`${API}/jv-search/search`, {
        method: "POST",
        signal: AbortSignal.timeout(30000),
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          resultsPerPage: 50,
          page: 1,
          sortSearch: "MOST_RECENT",
          keywords: [{ keyword: q, specificSearchCode: "EVERYWHERE" }],
          publicationPeriod: days <= 3 ? "LAST_THREE_DAYS" : days <= 7 ? "LAST_WEEK" : "LAST_MONTH",
          occupationUris: [],
          skillUris: [],
          requiredExperienceCodes: [],
          positionScheduleCodes: [],
          sectorCodes: [],
          educationAndQualificationLevelCodes: [],
          positionOfferingCodes: [],
          locationCodes,
          euresFlagCodes: [],
          otherBenefitsCodes: [],
          requiredLanguages: [],
          minNumberPost: null,
          sessionId: "radar",
          requestLanguage: "es",
        }),
      });
      if (!r.ok) {
        console.error(`EURES answered HTTP ${r.status}`);
        if (!results.size) process.exit(1);
        break;
      }
      for (const j of ((await r.json()) as any).jvs ?? []) {
        const row = toRow(j);
        // the search knows regions, not provinces: keep only the provinces asked for
        if (places.some(p => row.codes.some(c => (p.province ? c === p.province : c.startsWith(p.country === "GR" ? "EL" : p.country)))))
          results.set(row.id, row);
      }
    }
  console.log(JSON.stringify({ results: [...results.values()] }));
}
