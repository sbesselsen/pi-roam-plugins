// Names only this plugin's facets share: the worker's write feed to the server (never public).

import { method, nul, obj, Server, SessionId, union } from "@earendil-works/pi-roam/v1";
import { Costs, DayCosts, DayKey } from "./contract.ts";
import { usagePlugin } from "./plugin.ts";

/**
 * A session worker's access to the server's daily rows: the row it stored for a day (`current`), and its report of
 * that session's spend for a day (`report`). Only a worker may hold it, and its own session comes from its identity,
 * never from the call.
 */
export const UsageFeed = usagePlugin.remote("feed", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	methods: {
		current: method(obj({ day: DayKey }), union([DayCosts, nul()])),
		report: method(obj({ day: DayKey, costs: Costs }), nul()),
	},
});
