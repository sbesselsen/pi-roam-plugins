// The schedules' rows and their local store: one row per schedule thing, keyed by it; the scheduler reads every row,
// the kind's live state reads its one row.
import {
	arr,
	bool,
	eq,
	type FacetHost,
	int,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	type SessionId,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type ScheduleId,
	ScheduleIdSchema,
	type ScheduleState,
	ScheduleStateSchema,
	type ScheduleTiming,
} from "./contract.ts";
import { schedulePlugin } from "./plugin.ts";

/** One stored schedule, as the table holds it. */
const Rows = schedulePlugin.table("schedules", {
	version: 1,
	columns: {
		schedule: ScheduleIdSchema,
		prompt: str(),
		// A one-shot's instant (0 for a cron schedule) or a cron expression with its zone ("" for a one-shot).
		onceAt: int(),
		cron: str(),
		tz: str(),
		target: WorkspaceId,
		nextAt: int(),
		enabled: bool(),
		lastRunAt: int(),
		lastSession: str(),
		lastError: str(),
	},
	key: ["schedule"],
});

/** A stored row's shape (the store's methods and queries speak it). */
export const ScheduleRecord = obj({
	schedule: ScheduleIdSchema,
	prompt: str(),
	onceAt: int(),
	cron: str(),
	tz: str(),
	target: WorkspaceId,
	nextAt: int(),
	enabled: bool(),
	lastRunAt: int(),
	lastSession: str(),
	lastError: str(),
});
/** A stored schedule (see `ScheduleRecord`). */
export type ScheduleRecord = Static<typeof ScheduleRecord>;

/** A row as the kind's state shows it. */
export function stateOf(row: ScheduleRecord): ScheduleState {
	const timing: ScheduleTiming =
		row.cron === "" ? { kind: "once", at: row.onceAt } : { kind: "cron", cron: row.cron, tz: row.tz };
	return {
		prompt: row.prompt,
		timing,
		target: row.target,
		nextAt: row.nextAt,
		enabled: row.enabled,
		lastRunAt: row.lastRunAt,
		lastSession: row.lastSession === "" ? null : (row.lastSession as SessionId),
		lastError: row.lastError,
	};
}

/** The schedules' rows: the live one-row query, the scheduler's reads, and every write. */
export const ScheduleStore = schedulePlugin.local("store", {
	version: 1,
	params: {},
	members: {
		/** Live reads of the one row a schedule thing's state is. */
		rows: queries(ScheduleStateSchema, { one: obj({ schedule: ScheduleIdSchema }) }),
		/** One schedule's row, or null when none. */
		row: method(obj({ schedule: ScheduleIdSchema }), union([ScheduleRecord, nul()])),
		/** Every schedule's row (the scheduler's read). */
		all: method(obj({}), arr(ScheduleRecord)),
		/** Stores a new schedule's row. */
		start: method(
			obj({
				schedule: ScheduleIdSchema,
				prompt: str(),
				onceAt: int(),
				cron: str(),
				tz: str(),
				target: WorkspaceId,
				nextAt: int(),
			}),
			nul(),
		),
		/** Writes a schedule's next run and what its last run came to. */
		advance: method(
			obj({
				schedule: ScheduleIdSchema,
				nextAt: int(),
				enabled: bool(),
				lastRunAt: int(),
				lastSession: str(),
				lastError: str(),
			}),
			nul(),
		),
		/** Pauses or resumes a schedule: writes enabled and its next time. */
		pause: method(obj({ schedule: ScheduleIdSchema, enabled: bool(), nextAt: int() }), nul()),
		/** Removes a schedule's row. Safe to repeat. */
		clear: method(obj({ schedule: ScheduleIdSchema }), nul()),
	},
});

/** Serves `ScheduleStore` on `host`. */
export function serveScheduleStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ScheduleStore, (_params, self) => {
		const rows = self.table(Rows);
		return {
			rows: self.queries(
				rows,
				{ map: (row: ScheduleRecord) => stateOf(row) },
				{ one: ({ schedule }: { schedule: ScheduleId }) => query(Rows).where((row) => eq(row.schedule, schedule)) },
			),
			row: ({ schedule }, ctx) => self.tx(async (tx) => (await tx.get(rows, { schedule })) ?? null, ctx),
			all: (_args, ctx) =>
				self.tx(async (tx) => {
					const list: ScheduleRecord[] = [];
					for await (const row of tx.rows(rows, query(Rows))) list.push(row);
					return list;
				}, ctx),
			start: ({ schedule, prompt, onceAt, cron, tz, target, nextAt }, ctx) =>
				self.tx(async (tx) => {
					tx.put(rows, {
						schedule,
						prompt,
						onceAt,
						cron,
						tz,
						target,
						nextAt,
						enabled: true,
						lastRunAt: 0,
						lastSession: "",
						lastError: "",
					});
					return null;
				}, ctx),
			advance: ({ schedule, nextAt, enabled, lastRunAt, lastSession, lastError }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(rows, { schedule });
					if (found === undefined) return null;
					tx.update(rows, { schedule }, { nextAt, enabled, lastRunAt, lastSession, lastError });
					return null;
				}, ctx),
			pause: ({ schedule, enabled, nextAt }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(rows, { schedule });
					if (found === undefined) return null;
					tx.update(rows, { schedule }, { enabled, nextAt });
					return null;
				}, ctx),
			clear: ({ schedule }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(rows, { schedule });
					if (found !== undefined) tx.delete(rows, { schedule });
					return null;
				}, ctx),
		};
	});
}
