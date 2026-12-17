/**
 * Radar - job search desk. Double click and it opens in its own window.
 *
 *   Radar.exe [--dir <data folder>] [--port N] [--no-open]
 *   Radar.exe --cli <portal> search ...      (internal: one portal search)
 *   Radar.exe --guard <apply|fill> --dir <folder>   (internal: Claude Code's hook before each command of a run)
 */
import { ROOT } from "./root";
import { PORTAL_CLIS } from "./portals";

const cli = process.argv.indexOf("--cli");
if (process.argv.includes("--guard")) {
  const { runGuard } = await import("./command-guard");
  const out = await runGuard(process.argv, await Bun.stdin.text());
  if (out) process.stdout.write(out);
  process.exit(0);
} else if (cli >= 0) {
  const name = process.argv[cli + 1];
  process.argv.splice(2, cli); // the portal sees only its own arguments
  if (Object.hasOwn(PORTAL_CLIS, name)) await PORTAL_CLIS[name]();
  else {
    console.error(`Unknown portal: ${name}`);
    process.exit(2);
  }
} else {
  (await import("./safety")).keepRunning(); // one failed piece of background work must not close Radar
  const { launch } = await import("./app");
  await launch(ROOT);
}
