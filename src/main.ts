/**
 * Radar - job search desk. Double click and it opens in its own window.
 *
 *   Radar.exe [--dir <data folder>] [--port N] [--no-open]
 *   Radar.exe --cli <portal> search ...      (internal: one portal search)
 */
import { ROOT } from "./root";
import { PORTAL_CLIS } from "./portals";

const cli = process.argv.indexOf("--cli");
if (cli >= 0) {
  const name = process.argv[cli + 1];
  process.argv.splice(2, cli); // the portal sees only its own arguments
  if (Object.hasOwn(PORTAL_CLIS, name)) await PORTAL_CLIS[name]();
  else { console.error(`Unknown portal: ${name}`); process.exit(2); }
} else {
  (await import("./safety")).keepRunning(); // one failed piece of background work must not close Radar
  const { launch } = await import("./app");
  await launch(ROOT);
}
