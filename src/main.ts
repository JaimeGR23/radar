/**
 * Radar - job search desk. Double click and it opens in its own window.
 *
 *   Radar.exe [--dir <data folder>] [--port N] [--no-open]
 *   Radar.exe --cli <portal> search ...      (internal: one portal search)
 */
import { ROOT } from "./root";

const cli = process.argv.indexOf("--cli");
if (cli >= 0) {
  const name = process.argv[cli + 1];
  process.argv.splice(2, cli); // the portal sees only its own arguments
  if (name === "linkedin") await import("../portals/linkedin/src/cli.ts");
  else if (name === "freehire") await import("../portals/freehire/src/cli.ts");
  else if (name === "company-boards") await import("../portals/company-boards/src/cli.ts");
  else if (name === "workwithindies") await import("../portals/workwithindies/src/cli.ts");
  else if (name === "eures") await import("../portals/eures/src/cli.ts");
  else if (name === "gamesjobsindex") await import("../portals/gamesjobsindex/src/cli.ts");
  else if (name === "remote-boards") await import("../portals/remote-boards/src/cli.ts");
  else if (name === "tecnoempleo") await import("../portals/tecnoempleo/src/cli.ts");
  else { console.error(`Unknown portal: ${name}`); process.exit(2); }
} else {
  (await import("./safety")).keepRunning(); // one failed piece of background work must not close Radar
  const { launch } = await import("./app");
  await launch(ROOT);
}
