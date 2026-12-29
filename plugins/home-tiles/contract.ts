// The plugin's shared contract: the personal preference listing the apps shown as tiles on Home, and the bounds the
// server and the page share. Data only: every facet imports it.

import { arr, str, VIEW_ID_PATTERN } from "@earendil-works/pi-roam/v1";
import { homeTilesPlugin } from "./plugin.ts";

/** The most tiles this plugin puts on Home at once (one tile part per place, all contributed up front). */
export const MAX_TILES = 12;

/** The longest app id stored in the preference. */
export const MAX_APP_ID = 80;

/**
 * The apps a person put on Home, in the order their tiles show: app ids (as registered by `appView`). Empty by
 * default; an id whose app is missing is ignored (its tile tells Home none), so removed plugins leave no broken tile.
 */
export const HomeApps = homeTilesPlugin.preference<string[]>("apps", {
	version: 1,
	schema: arr(str({ max: MAX_APP_ID, pattern: VIEW_ID_PATTERN }), { max: MAX_TILES }),
	default: [],
});
