// The server's daily spend rows and its local store contract: one row per session, replaced on a new day. Workers
// report their session's total through `UsageFeed`; the server sums the rows of the day for `TodayUsage`.

import {
	eq,
	type FacetHost,
	int,
	method,
	nul,
	num,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { Costs, DayCosts, DayKey, UpdatedAt } from "./contract.ts";
import { usagePlugin } from "./plugin.ts";

/** One session's spend for one day, keyed by session: a new day replaces the row. */
const DailyRows = usagePlugin.table("daily", {
	version: 1,
	columns: {
		session: SessionId,
		// Plain string columns: table columns take no length bounds; a DayKey is written here.
		day: str(),
		input: num(),
		output: num(),
		cacheRead: num(),
		cacheWrite: num(),
		total: num(),
		updatedAt: int(),
	},
	key: ["session"],
});

type DailyRow = {
	readonly session: SessionId;
	readonly day: DayKey;
	readonly input: number;
	readonly output: number;
	readonly cacheRead: number;
	readonly cacheWrite: number;
	readonly total: number;
	readonly updatedAt: number;
};

/** A stored row as the plugin's cost shape reads it. */
function costsOfRow(row: DailyRow): Costs {
	return {
		input: row.input,
		output: row.output,
		cacheRead: row.cacheRead,
		cacheWrite: row.cacheWrite,
		total: row.total,
	};
}

/** The daily rows the server works with (see the file's head). */
export const UsageStore = usagePlugin.local("store", {
	version: 1,
	params: {},
	members: {
		/** The rows a live query reads: all, or one day's. */
		rows: queries(obj({ session: SessionId, day: DayKey, costs: Costs, updatedAt: UpdatedAt }), {
			all: obj({}),
			onDay: obj({ day: DayKey }),
		}),
		/** The row stored for `session` on `day`, or null when none or another day's. */
		current: method(obj({ session: SessionId, day: DayKey }), union([DayCosts, nul()])),
		/** Replaces `session`'s row with its total for `day`; older days and lower same-day totals are ignored. */
		report: method(obj({ session: SessionId, day: DayKey, costs: Costs }), nul()),
		/** Removes the session's row (permanent removal). */
		remove: method(obj({ session: SessionId }), nul()),
	},
});

/** Serves `UsageStore` on `host`. */
export function serveUsageStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(UsageStore, (_params, self) => {
		const rows = self.table(DailyRows);
		return {
			rows: self.queries(
				rows,
				{
					map: (row: DailyRow) => ({
						session: row.session,
						day: row.day,
						costs: costsOfRow(row),
						updatedAt: row.updatedAt,
					}),
				},
				{
					all: (_args: Record<never, never>) => query(DailyRows),
					onDay: ({ day }: { day: DayKey }) => query(DailyRows).where((row) => eq(row.day, day)),
				},
			),
			current: ({ session, day }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { session });
					if (row === undefined || row.day !== day) return null;
					return { day: row.day, costs: costsOfRow(row) };
				}, ctx),
			report: ({ session, day, costs }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { session });
					// Old day or lower same-day total: a late report from a worker that already stopped.
					if (row !== undefined && (row.day > day || (row.day === day && row.total > costs.total))) return null;
					const next = {
						day,
						input: costs.input,
						output: costs.output,
						cacheRead: costs.cacheRead,
						cacheWrite: costs.cacheWrite,
						total: costs.total,
						updatedAt: Date.now(),
					};
					if (row === undefined) tx.put(rows, { session, ...next });
					else tx.update(rows, { session }, next);
					return null;
				}, ctx),
			remove: ({ session }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows, { session });
					if (row !== undefined) tx.delete(rows, { session });
					return null;
				}, ctx),
		};
	});
}
