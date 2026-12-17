/** How well the search keeps what the person wants, measured on their own history. Reads only; changes nothing.
 *    bun tools/bench-search.ts --dir <data folder> [--json]
 *  1. Title filter: every role they applied to must get through their include and exclude words (a role lost here is
 *     never even read again). Postings the title net rescued and they then applied to count as misses of the filter.
 *  2. Triage: a posting they applied to should not have been judged "skip"; one they dismissed by hand should not have
 *     been "interesting". Both are listed, so a change to the filter or the triage instructions can be checked against
 *     the same history before and after. */
import { readScrapeCfg, readSeen, canonUrl, classifyPosting, companyName, lowerLevel, matcher } from "../src/seen";
import { normStatus, readTracker } from "../src/store";

export type Bench = {
  roles: number;
  filterLost: { role: string; company: string; why: string }[];
  netRescuedApplied: string[];
  judged: { applied: number; dismissed: number };
  appliedSkipped: string[];
  dismissedInteresting: string[];
  verdicts: Record<string, Record<string, number>>;
};

export function bench(): Bench {
  const cfg = readScrapeCfg(),
    { rows } = readTracker(),
    seen = readSeen().seen as Record<string, any>;
  const exclude = cfg.exclude ? matcher(cfg.exclude) : null,
    include = cfg.include ? matcher(cfg.include) : null;
  // 1. every role applied to (whatever came of it), through the words the search uses today
  // A company counts as "applied to before" only through ANOTHER row: the row being checked must not vouch for itself.
  const filterLost: Bench["filterLost"] = [],
    count = new Map<string, number>();
  for (const r of rows) {
    const n = companyName(r.company);
    if (n.length >= 4) count.set(n, (count.get(n) ?? 0) + 1);
  }
  for (const r of rows) {
    const role = String(r.role ?? "")
      .replace(/\s*\((probable|unknown)\)\s*$/i, "")
      .trim();
    if (!role) continue;
    const own = companyName(r.company),
      others = [...count].filter(([n, c]) => c > (n === own ? 1 : 0)).map(([n]) => n);
    if (classifyPosting(role, null, { ...cfg, gameCompanies: others } as any, r.company)) continue;
    filterLost.push({
      role,
      company: r.company,
      why: exclude?.(lowerLevel(role)) ? "exclude words" : include && !include(role) ? "not in include words" : "place",
    });
  }
  // 2. what the triage said about postings with a human answer
  const applied = new Set(rows.map(r => r.source && canonUrl(r.source)).filter(Boolean) as string[]);
  const name = (v: any) => `${v.title} (${v.company})`;
  const verdicts: Bench["verdicts"] = { applied: {}, dismissed: {} };
  const appliedSkipped: string[] = [],
    dismissedInteresting: string[] = [],
    netRescuedApplied: string[] = [];
  let nApplied = 0,
    nDismissed = 0;
  for (const v of Object.values(seen)) {
    const isApplied = v.status === "applied" || (v.url && applied.has(canonUrl(v.url))),
      isDismissed = v.human === "dismissed";
    if (isApplied && v.rescued === "titles") netRescuedApplied.push(name(v));
    if (!v.rank_verdict) continue;
    if (isApplied) {
      nApplied++;
      verdicts.applied[v.rank_verdict] = (verdicts.applied[v.rank_verdict] ?? 0) + 1;
      if (v.rank_verdict === "skip") appliedSkipped.push(name(v));
    } else if (isDismissed) {
      nDismissed++;
      verdicts.dismissed[v.rank_verdict] = (verdicts.dismissed[v.rank_verdict] ?? 0) + 1;
      if (v.rank_verdict === "interesting") dismissedInteresting.push(name(v));
    }
  }
  return {
    roles: rows.filter(r => normStatus(r.status) !== "drafted").length,
    filterLost,
    netRescuedApplied,
    judged: { applied: nApplied, dismissed: nDismissed },
    appliedSkipped,
    dismissedInteresting,
    verdicts,
  };
}

if (import.meta.main) {
  const b = bench();
  if (process.argv.includes("--json")) console.log(JSON.stringify(b, null, 1));
  else {
    const list = (xs: string[]) => xs.map(x => `    - ${x}`).join("\n");
    console.log(
      [
        `Title filter: ${b.roles - b.filterLost.length} of ${b.roles} roles applied to get through.`,
        ...(b.filterLost.length ? ["  Lost:", list(b.filterLost.map(l => `${l.role} (${l.company}): ${l.why}`))] : []),
        `Title net: ${b.netRescuedApplied.length} rescued postings were then applied to.${b.netRescuedApplied.length ? "\n" + list(b.netRescuedApplied) : ""}`,
        `Triage on ${b.judged.applied} postings applied to: ${JSON.stringify(b.verdicts.applied)}.${b.appliedSkipped.length ? "\n  Judged skip:\n" + list(b.appliedSkipped) : ""}`,
        `Triage on ${b.judged.dismissed} postings dismissed by hand: ${JSON.stringify(b.verdicts.dismissed)}.${b.dismissedInteresting.length ? "\n  Judged interesting:\n" + list(b.dismissedInteresting) : ""}`,
      ].join("\n"),
    );
  }
}
