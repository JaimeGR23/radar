/**
 * Radar - job search desk. Double click and it opens in its own window.
 *
 *   Radar.exe [--dir <data folder>] [--port N] [--no-open]
 *   Radar.exe --cli <portal> search ...      (internal: one portal search)
 */
import { ROOT } from "./root";

/** Each job portal's command line, started by Radar itself as a separate process (see runCli in jobs.ts). */
const PORTALS: Record<string, () => Promise<unknown>> = {
  linkedin: () => import("../portals/linkedin/src/cli.ts"),
  freehire: () => import("../portals/freehire/src/cli.ts"),
  "company-boards": () => import("../portals/company-boards/src/cli.ts"),
  workwithindies: () => import("../portals/workwithindies/src/cli.ts"),
  eures: () => import("../portals/eures/src/cli.ts"),
  gamesjobsindex: () => import("../portals/gamesjobsindex/src/cli.ts"),
  "remote-boards": () => import("../portals/remote-boards/src/cli.ts"),
  tecnoempleo: () => import("../portals/tecnoempleo/src/cli.ts"),
};
const cli = process.argv.indexOf("--cli");
if (cli >= 0) {
  const name = process.argv[cli + 1];
  process.argv.splice(2, cli); // the portal sees only its own arguments
  if (Object.hasOwn(PORTALS, name)) await PORTALS[name]();
  else { console.error(`Unknown portal: ${name}`); process.exit(2); }
} else {
  (await import("./safety")).keepRunning(); // one failed piece of background work must not close Radar
  const { launch } = await import("./app");
  await launch(ROOT);
}
