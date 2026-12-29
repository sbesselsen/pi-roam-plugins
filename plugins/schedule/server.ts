// The server facet: the schedule kind's store and live state, its make and delete hooks, and the scheduling loop
// that starts a fresh session when a schedule is due (see `scheduler.ts`). The loop runs for the plugin's life.

import {
	type Ctx,
	contribute,
	defineFacet,
	invalid,
	type PiRoamPrincipal,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ScheduleKind, type ScheduleTiming } from "./contract.ts";
import { isTimeZone, nextCronAt, parseCron } from "./cron.ts";
import { type ScheduleRecord, ScheduleStore, serveScheduleStore } from "./own.server.ts";
import { schedulePlugin } from "./plugin.ts";
import { Scheduler } from "./scheduler.ts";

export default defineFacet((host) => {
	serveScheduleStore(host);
	const scheduler = new Scheduler();
	thingServer(host, ScheduleKind, {
		implement: ({ thing, self }) => {
			const store = self.get(ScheduleStore, {});
			// The schedule's one row: one read, declared by whichever builder runs first (as the tally's).
			const read = () => self.liveQuery(store.rows.one, { schedule: thing }, { first: 1 });
			let held: ReturnType<typeof read> | undefined;
			const theRow = () => {
				if (held === undefined) held = read();
				return held;
			};
			return {
				prompt: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.prompt ?? ""),
				timing: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.timing ?? { kind: "once" as const, at: 0 }),
				target: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.target ?? ("" as WorkspaceId)),
				nextAt: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.nextAt ?? 0),
				enabled: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.enabled ?? false),
				lastRunAt: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.lastRunAt ?? 0),
				lastSession: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.lastSession ?? null),
				lastError: () => self.derive([theRow()], ([{ rows }]) => rows[0]?.lastError ?? ""),
				setEnabled: async ({ enabled }, ctx) => {
					const current = await store.row({ schedule: thing }, ctx);
					if (current === null) return { enabled: false, nextAt: 0 };
					const nextAt = enabled ? nextAfterEnable(current, Date.now()) : current.nextAt;
					await store.pause({ schedule: thing, enabled, nextAt }, ctx);
					scheduler.wake();
					return { enabled, nextAt };
				},
				runNow: (_args, ctx) => scheduler.fire(thing, "manual", Date.now(), ctx),
			};
		},
		making: async ({ thing, workspace, input }, ctx) => {
			const target = input.target ?? (await defaultTarget(workspace, ctx));
			await checkTarget(target, ctx);
			const resolved = timingOf(input.timing, Date.now());
			await (await ctx.get(ScheduleStore, {})).start(
				{ schedule: thing, prompt: input.prompt, target, ...resolved },
				ctx,
			);
		},
		// After the commit: the loop reads the new row now.
		made: async () => {
			scheduler.wake();
		},
		deleted: async (thing, ctx) => {
			await (await ctx.get(ScheduleStore, {})).clear({ schedule: thing }, ctx);
			scheduler.wake();
		},
	});
	contribute(host, schedulePlugin.id("scheduler"), (self) => {
		const runtime = self.registry(ServerRuntime);
		scheduler.attach(runtime);
		self.onLive((ctx) => scheduler.run(ctx));
		return {};
	});
});

/** `timing` checked at `now`, as the row stores it: its onceAt / cron / tz and its next time. */
function timingOf(
	timing: ScheduleTiming,
	now: number,
): { readonly onceAt: number; readonly cron: string; readonly tz: string; readonly nextAt: number } {
	if (timing.kind === "once") {
		if (!Number.isFinite(timing.at) || timing.at <= now)
			throw invalid("args", "schedule: the time to run at is in the past");
		return { onceAt: timing.at, cron: "", tz: "", nextAt: timing.at };
	}
	if (!isTimeZone(timing.tz)) throw invalid("args", `schedule: unknown time zone "${timing.tz}"`);
	let next: number | null;
	try {
		parseCron(timing.cron);
		next = nextCronAt(timing.cron, timing.tz, now);
	} catch (error) {
		throw invalid("args", `schedule: ${error instanceof Error ? error.message : String(error)}`);
	}
	if (next === null) throw invalid("args", "schedule: this cron expression never fires");
	return { onceAt: 0, cron: timing.cron, tz: timing.tz, nextAt: next };
}

/** Where a schedule living in `workspace` makes its sessions when its input names no target: `workspace` itself, or
 * the workspace above a session (a session holds no workspaces). */
async function defaultTarget(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<WorkspaceId> {
	const held = await ctx.get(Workspace, { workspace });
	try {
		const info = held.info.value;
		return info.kind === SessionWorkspace.name ? (info.parent ?? info.workspace) : info.workspace;
	} finally {
		held.release();
	}
}

/** Refuses a target that is a session (a session holds no workspaces) or isn't there. */
async function checkTarget(target: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const held = await ctx.get(Workspace, { workspace: target });
	try {
		if (held.info.value.kind === SessionWorkspace.name)
			throw invalid(
				"args",
				`schedule: ${target} is a session, which holds no workspaces: give a project or another place that can hold sessions`,
			);
	} finally {
		held.release();
	}
}

/** `row`'s next time after it is switched on at `now`: a one-shot keeps its time (and fires at once if it passed);
 * a repeating schedule keeps a coming run, else the next one after `now`. */
function nextAfterEnable(row: ScheduleRecord, now: number): number {
	if (row.cron === "") return row.nextAt;
	if (row.enabled && row.nextAt > now) return row.nextAt;
	try {
		return nextCronAt(row.cron, row.tz, now) ?? 0;
	} catch {
		return 0;
	}
}
