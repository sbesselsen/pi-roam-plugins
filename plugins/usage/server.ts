// The server facet: the daily spend store, the worker feed that writes it, the backfill of closed sessions, and the
// owner's live `TodayUsage` object the sidebar holds. A session's worker reports only its own session's spend; the
// sum covers every session in the Pi.

import { allow, constant, contribute, defineFacet, deny, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { backfillUsage } from "./backfill.ts";
import { TodayUsage } from "./contract.ts";
import { sumCosts } from "./costs.ts";
import { dayKey } from "./day.ts";
import { serveOpenRouter } from "./openrouter.server.ts";
import { serveUsageStore, UsageStore } from "./own.server.ts";
import { UsageFeed } from "./own.ts";
import { usagePlugin } from "./plugin.ts";

/** The most session rows one day's query answers (one per session with a row). */
const MAX_SESSIONS = 100_000;

export default defineFacet((host, self) => {
	serveUsageStore(host);
	serveOpenRouter(host);
	// A session removed for good takes its row with it.
	self.contribute(SessionRemoved, async (session, ctx) => {
		await (await ctx.get(UsageStore, {})).remove({ session }, ctx);
	});
	host.serve(
		UsageFeed,
		(_params, _principal, admitted, self) => {
			const store = self.get(UsageStore, {});
			return {
				current: ({ day }, ctx) => store.current({ session: admitted.session, day }, ctx),
				report: ({ day, costs }, ctx) => store.report({ session: admitted.session, day, costs }, ctx),
			};
		},
		{ admit: workerOnly },
	);
	host.serve(
		TodayUsage,
		({ day }, _principal, _admitted, self) => {
			const store = self.get(UsageStore, {});
			const rows = self.liveQuery(store.rows.onDay, { day }, { first: MAX_SESSIONS });
			return {
				costs: self.derive([rows], ([{ rows: list }]) => sumCosts(list)),
				sessions: self.derive([rows], ([{ rows: list }]) => list.filter((row) => row.costs.total > 0).length),
			};
		},
		{ admit: admitOwner },
	);
	// Once when the plugin goes live: read closed sessions' stores for earlier spend today (see `backfill.ts`). A
	// pass that fails runs again after its backoff.
	contribute(host, usagePlugin.id("backfill"), (self) => {
		// Read the registry while the factory runs; an `onLive` handler runs after it returned.
		const runtime = self.registry(ServerRuntime);
		self.onLive(async (ctx) => {
			const store = await ctx.get(UsageStore, {});
			await backfillUsage(runtime.value.dataDir, store, dayKey(), ctx);
		});
	});
});

/** Only a session's worker may hold the feed; its session comes from its identity, never the call. */
function workerOnly(_params: object, principal: PiRoamPrincipal) {
	return constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("usage: a session's worker only"),
	);
}
