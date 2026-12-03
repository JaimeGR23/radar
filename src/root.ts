import { homedir } from "node:os";
import { join, resolve } from "node:path";

const i = process.argv.indexOf("--dir");

/** The folder that holds this person's data: `--dir <folder>` if given, else ~/Radar. Nothing personal lives in the app. */
export const ROOT = resolve((i >= 0 ? process.argv[i + 1] : undefined) || process.env.RADAR_DIR || join(homedir(), "Radar"));

/** True inside the built Radar.exe (Bun serves embedded files from a virtual drive). */
export const COMPILED = /~BUN|\$bunfs/.test(import.meta.dir);
/** How this program starts itself again (used to run a job portal search as a separate process). */
export const SELF = COMPILED ? [process.execPath] : [process.execPath, join(import.meta.dir, "main.ts")];
