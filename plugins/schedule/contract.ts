// The schedule kind (`sbesselsen.schedule.schedule`): a thing that starts a fresh session at a time, or on a
// repeating cron schedule. Its state is its prompt, its timing, where the fresh session goes, its next and last run.
// Read reads it; Write pauses, resumes and runs it by hand. Data only: every facet imports it.

import {
	bool,
	type IdOf,
	int,
	lit,
	method,
	nul,
	obj,
	opt,
	participant,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { schedulePlugin } from "./plugin.ts";

/** A schedule's view (`sbesselsen.schedule.schedule`). */
export const ScheduleView = schedulePlugin.view("schedule");

/**
 * When a schedule fires: once at an instant (milliseconds since the epoch), or on a five-field cron expression
 * (`minute hour day-of-month month day-of-week`, see `cron.ts`) in an IANA time zone.
 */
export const ScheduleTiming = union([
	obj({ kind: lit("once"), at: int({ min: 0 }) }),
	obj({ kind: lit("cron"), cron: str({ min: 1, max: 200 }), tz: str({ min: 1, max: 100 }) }),
]);
/** When a schedule fires (see `ScheduleTiming`). */
export type ScheduleTiming = Static<typeof ScheduleTiming>;

/** What making a schedule takes: its prompt, its timing, and where its fresh sessions go (left out: the place above). */
export const ScheduleInput = obj({
	prompt: str({ min: 1, max: 10_000 }),
	timing: ScheduleTiming,
	/** The workspace each fresh session is made in; left out, the workspace above where the schedule lives. */
	target: opt(WorkspaceId),
});
/** What making a schedule takes (see `ScheduleInput`). */
export type ScheduleInput = Static<typeof ScheduleInput>;

/** A schedule's state fields (see `ScheduleState` and `ScheduleKind`). */
const SCHEDULE_FIELDS = {
	prompt: str({ min: 1, max: 10_000 }),
	timing: ScheduleTiming,
	/** The workspace each fresh session is made in. */
	target: WorkspaceId,
	/** When the schedule next fires (milliseconds since the epoch); 0: never again (done). */
	nextAt: int({ min: 0 }),
	/** Paused schedules keep their next time but don't fire. */
	enabled: bool(),
	/** When the schedule last fired (0: never). */
	lastRunAt: int({ min: 0 }),
	/** The session the last run made, if any. */
	lastSession: union([SessionId, nul()]),
	/** Why the last run failed to start its session, or "". */
	lastError: str(),
};

/** A schedule's state's schema (see `ScheduleState`). */
export const ScheduleStateSchema = obj(SCHEDULE_FIELDS);
/** A schedule's state (see `ScheduleStateSchema`). */
export type ScheduleState = Static<typeof ScheduleStateSchema>;

/** A schedule: a prompt that starts a fresh session at a time or on a cron rule. */
export const ScheduleKind = schedulePlugin.thing("schedule", {
	version: 1,
	make: { atLeast: participant },
	state: SCHEDULE_FIELDS,
	methods: {
		/** Pauses or resumes future runs; answers the nextAt and enabled written. */
		setEnabled: method(obj({ enabled: bool() }), obj({ nextAt: int({ min: 0 }), enabled: bool() })),
		/** Starts the schedule's fresh session now; answers the session made (or none) and why it failed (or ""). */
		runNow: method(obj({}), obj({ session: union([SessionId, nul()]), error: str() })),
	},
	ticks: {
		read: {
			label: messages.message("tickRead"),
			gives: ["prompt", "timing", "target", "nextAt", "enabled", "lastRunAt", "lastSession", "lastError"],
			atLeast: viewer,
		},
		write: {
			label: messages.message("tickWrite"),
			gives: ["read", "setEnabled", "runNow"],
			atLeast: participant,
		},
	},
	input: ScheduleInput,
});

/** A schedule's id: a thing of `ScheduleKind`. */
export type ScheduleId = IdOf<typeof ScheduleKind>;

/** A schedule's id's schema (see `ScheduleId`). */
export const ScheduleIdSchema = str<ScheduleId>();
