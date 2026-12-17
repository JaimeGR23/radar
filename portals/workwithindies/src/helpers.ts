// Fetch and text helpers for workwithindies-cli: the shared ones (portals/shared), sent with this CLI's User-Agent.
import { fetchersFor } from "../../shared/helpers";

export { decodeEntities, htmlToText, isoDate, matchesAny, splitTerms, writeError, xmlBlocks, xmlTag } from "../../shared/helpers";
export const { fetchText, fetchJSON } = fetchersFor("Mozilla/5.0 (compatible; workwithindies-cli/1.0)");
