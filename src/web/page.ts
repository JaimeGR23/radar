/** Radar's window, kept in parts so each is easy to read and change: the page, its style, and its script by screen.
 *  They are put back together here into one page, so the window still loads everything in a single answer. */
import PAGE from "./page.html" with { type: "text" };
import CSS from "./style.css" with { type: "text" };
import I18N from "./01-i18n.js" with { type: "text" };
import CORE from "./02-core.js" with { type: "text" };
import VIEWS from "./03-views.js" with { type: "text" };
import PROFILE from "./04-profile.js" with { type: "text" };
import MAIL from "./05-mail-postings-notes.js" with { type: "text" };
import PRACTICE from "./06-practice.js" with { type: "text" };
import CHAT from "./07-chat.js" with { type: "text" };
import WIRING from "./08-wiring.js" with { type: "text" };
import LOOK from "./09-look.js" with { type: "text" };
import FXS from "./10-fx.js" with { type: "text" };
import STYLES from "./11-styles.js" with { type: "text" };
import REDACT from "../redact.js" with { type: "text" };

const s = (x: unknown) => x as unknown as string;
/** The script of the window: one script, in this order (later parts use what earlier ones define). */
export const SCRIPT = [s(REDACT).replace(/^export /m, ""), I18N, CORE, VIEWS, PROFILE, MAIL, PRACTICE, CHAT, LOOK, FXS, STYLES, WIRING].map(s).join("");
/** Replaced with a function: "$&" and the like in the script must stay as they are. */
export const INDEX_HTML = s(PAGE).replace("<!--@style-->\n", () => s(CSS)).replace("<!--@script-->\n", () => SCRIPT);
