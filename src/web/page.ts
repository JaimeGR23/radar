/** Radar's window, kept in parts so each is easy to read and change: the page, its style, and its script by screen.
 *  They are put back together here into one page, so the window still loads everything in a single answer. */
import PAGE from "./page.html" with { type: "text" };
import CSS from "./style.css" with { type: "text" };
// @ts-ignore: read as text, not as a module
import I18N from "./01-i18n.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import CORE from "./02-core.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import VIEWS from "./03-views.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import POSTINGS from "./04-postings.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import PROFILE from "./05-profile.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import MAIL from "./06-mail.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import LINKEDIN from "./07-linkedin.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import NOTES from "./08-notes.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import PREP from "./09-prep.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import DRAWERS from "./10-drawers.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import CHAT from "./11-chat.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import LOOK from "./12-look.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import FXS from "./13-fx.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import STYLES from "./14-styles.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import WIRING from "./15-wiring.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import FIND from "./16-find.js" with { type: "text" };
// @ts-ignore: read as text, not as a module
import RESCUE from "./17-rescue.js" with { type: "text" };
import { REDACT_SOURCE } from "../redact.js";
import { SAY_SOURCE } from "../say.js";
import { createHash } from "node:crypto";

const s = (x: unknown) => x as unknown as string;
/**
 * The script of the window: one script, in this order (later parts use what earlier ones define). All parts share one scope:
 * 01 words in both languages, 02 state, helpers, time and the API, 03 overview, calendar, applications and statistics,
 * 04 job postings and the search, 05 profile, documents, pay, alerts and help, 06 email, 07 LinkedIn messages, 08 notes,
 * 09 interview preparation, 10 the side drawers (an application, an event), 11 Claude's chat, 12-14 looks and Pip,
 * 15 the wiring of buttons and the first load, 16 finding anything with Ctrl+K, 17 rescuing dropped postings (and learning
 * from it) and what the search costs.
 */
export const SCRIPT = [
  REDACT_SOURCE,
  SAY_SOURCE,
  I18N,
  CORE,
  VIEWS,
  POSTINGS,
  PROFILE,
  MAIL,
  LINKEDIN,
  NOTES,
  PREP,
  DRAWERS,
  CHAT,
  LOOK,
  FXS,
  STYLES,
  WIRING,
  FIND,
  RESCUE,
]
  .map(s)
  .join("\n");
/** Replaced with a function: "$&" and the like in the script must stay as they are. */
export const INDEX_HTML = s(PAGE)
  .replace("<!--@style-->\n", () => s(CSS))
  .replace("<!--@script-->\n", () => SCRIPT);
/** The page's inline scripts by their hash, as the browser computes it (it reads line ends as \n): the Content Security
 *  Policy runs these two and no other inline script or on...= attribute, so a mistake that ever put markup from the data
 *  into the page could not run code (2026 audit: no 'unsafe-inline' for scripts). */
export const SCRIPT_HASHES = [...INDEX_HTML.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(
  m => `'sha256-${createHash("sha256").update(m[1].replace(/\r\n?/g, "\n"), "utf8").digest("base64")}'`,
);
