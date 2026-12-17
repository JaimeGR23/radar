/** What Claude costs, by day and by kind of work: what Claude Code reports for each answer (on a plan it is what the same
 *  work would cost through the API, a measure of how much of the plan it uses). Stored in radar/costs.json, 120 days. */
import { AsyncLocalStorage } from "node:async_hooks";
import { join } from "node:path";
import { DATA_DIR, readJson, today, writeJson, ymd } from "./store";

export const COSTS = join(DATA_DIR, "costs.json");
export type Kind = "search" | "triage" | "sift" | "chat" | "docs" | "mail" | "prep" | "other";
type Day = Record<string, { usd: number; calls: number; items: number }>;
const kindNow = new AsyncLocalStorage<Kind>();
/** Everything Claude answers inside `fn` counts as `kind`. */
export const costAs = <T>(kind: Kind, fn: () => T): T => kindNow.run(kind, fn);
/** One answer: its cost in dollars and, for postings, how many it covered. */
export function addCost(usd: any, items = 0, kind?: Kind) {
  const n = Number(usd);
  if (!(n > 0)) return;
  const k = kind ?? kindNow.getStore() ?? "other",
    doc = readJson<{ days: Record<string, Day> }>(COSTS, { days: {} }),
    d = today();
  const e = (((doc.days ??= {})[d] ??= {})[k] ??= { usd: 0, calls: 0, items: 0 });
  e.usd = Math.round((e.usd + n) * 1e5) / 1e5;
  e.calls++;
  e.items += items;
  const old = ymd(new Date(Date.now() - 120 * 864e5));
  for (const day of Object.keys(doc.days)) if (day < old) delete doc.days[day];
  writeJson(COSTS, doc);
}
/** The last `days` days: total, by kind, by day, and what one posting read by Claude cost. */
export function costSummary(days = 30) {
  const doc = readJson<{ days: Record<string, Day> }>(COSTS, { days: {} }),
    from = ymd(new Date(Date.now() - (days - 1) * 864e5));
  const byKind: Record<string, { usd: number; calls: number; items: number }> = {},
    byDay: { day: string; usd: number }[] = [];
  for (const [day, kinds] of Object.entries(doc.days ?? {}).sort()) {
    if (day < from) continue;
    let sum = 0;
    for (const [k, e] of Object.entries(kinds)) {
      const t = (byKind[k] ??= { usd: 0, calls: 0, items: 0 });
      t.usd += e.usd;
      t.calls += e.calls;
      t.items += e.items;
      sum += e.usd;
    }
    byDay.push({ day, usd: Math.round(sum * 100) / 100 });
  }
  const total = Object.values(byKind).reduce((s, e) => s + e.usd, 0);
  const runs = (doc as any).runs?.filter((r: any) => String(r.at).slice(0, 10) >= from) ?? [],
    read = runs.reduce((s: number, r: any) => s + (r.read - r.closed || 0), 0);
  return {
    days,
    total: Math.round(total * 100) / 100,
    byKind,
    byDay,
    perPosting: read ? Math.round((runs.reduce((s: number, r: any) => s + (r.usd || 0), 0) / read) * 1000) / 1000 : null,
  };
}
/** One triage run: how many postings were read, settled by a script (copies), by the first look, and by the careful reading. */
export function logRun(run: Record<string, any>) {
  const doc = readJson<any>(COSTS, { days: {} });
  doc.runs = [...(doc.runs ?? []), { at: new Date().toISOString(), ...run, usd: Math.round((Number(run.usd) || 0) * 1000) / 1000 }].slice(
    -60,
  );
  writeJson(COSTS, doc);
}
export const recentRuns = (n = 10) => (readJson<any>(COSTS, { days: {} }).runs ?? []).slice(-n).reverse();
