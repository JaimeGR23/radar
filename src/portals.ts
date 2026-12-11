/** Each job site's command line. Radar runs a search as a separate process of itself (`Radar --cli <name> search ...`,
 *  runCli in jobs.ts); the names are the ones in SCRAPE_PORTALS (seen.ts). */
export const PORTAL_CLIS: Record<string, () => Promise<unknown>> = {
  linkedin: () => import("../portals/linkedin/src/cli.ts"),
  freehire: () => import("../portals/freehire/src/cli.ts"),
  "company-boards": () => import("../portals/company-boards/src/cli.ts"),
  workwithindies: () => import("../portals/workwithindies/src/cli.ts"),
  eures: () => import("../portals/eures/src/cli.ts"),
  gamesjobsindex: () => import("../portals/gamesjobsindex/src/cli.ts"),
  "remote-boards": () => import("../portals/remote-boards/src/cli.ts"),
  tecnoempleo: () => import("../portals/tecnoempleo/src/cli.ts"),
};
