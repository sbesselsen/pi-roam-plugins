// The plugin's names on the page: its side entry's token (only /v1/web's maker declares sidePart).

import { plugin } from "@earendil-works/pi-roam/v1/web";

/** The maker of the plugin's names on the page. */
const progressWeb = plugin("sbesselsen.progress");

/** The Progress side entry of a session's area (SessionParts), opened beside the chat. */
export const ProgressPane = progressWeb.sidePart<undefined>("progress");
