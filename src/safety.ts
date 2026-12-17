/** Radar keeps running when one piece of background work fails. Bun ends the whole program on an error nobody caught
 *  (a promise rejected with no handler, or an exception thrown in a timer): the window would lose its engine in the
 *  middle of a search. Such errors go to radar/errors.log instead (newest last; past 200 KB it becomes errors.log.old
 *  and a new one starts), so that the person can send it when something does not work. */
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "./store";

export const ERRORS = join(DATA_DIR, "errors.log");
const MAX = 200_000;

/** One error, with where it happened. Never throws. */
export function logError(where: string, e: unknown) {
  const text = e instanceof Error ? e.stack || e.message : typeof e === "string" ? e : (JSON.stringify(e) ?? String(e));
  const line = `${new Date().toISOString()} ${where}: ${String(text).slice(0, 4000)}\n`;
  try {
    console.error(line.trimEnd());
  } catch {}
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    try {
      if (statSync(ERRORS).size > MAX) renameSync(ERRORS, ERRORS + ".old");
    } catch {
      /* no log yet */
    }
    appendFileSync(ERRORS, line, "utf8");
  } catch {
    /* a full or read-only disk must not stop Radar either */
  }
}

let on = false;
/** From now on an uncaught error is written down and Radar goes on. */
export function keepRunning() {
  if (on) return;
  on = true;
  process.on("unhandledRejection", e => logError("unhandled", e));
  process.on("uncaughtException", e => logError("uncaught", e));
}
