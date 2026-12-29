// The scheduler: one loop for the plugin's life, waiting until the earliest enabled schedule's next time and then
// firing every schedule that is due. Firing makes a fresh session in the schedule's target workspace (as the server,
// by the plugin) and sends it the schedule's prompt through the sessions plugin's SessionControl, as the plugin's own
// message. A one-shot is done once it fired; a cron schedule's next time is computed again after it fired.

import {
	type Ctx,
	type PiRoamPrincipal,
	reportError,
	type SessionId,
	sessionOf,
	sleep,
	untilAborted,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, type ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { ScheduleId } from "./contract.ts";
import { formatInZone, localTimeZone, nextCronAt } from "./cron.ts";
import { type ScheduleRecord, ScheduleStore } from "./own.server.ts";
import { schedulePlugin } from "./plugin.ts";

/** What firing a schedule came to: the fresh session made (or none), and why it failed (or ""). */
export type Fired = { readonly session: SessionId | null; readonly error: string };

/** How long the loop waits before trying again after checking the store failed. */
const RETRY_MS = 5_000;

/** The scheduling loop (see the file's head). */
export class Scheduler {
	#runtime: { readonly value: ServerRuntime } | undefined;
	#moved = Promise.withResolvers<void>();
	#firing = new Set<ScheduleId>();

	/** Gives the loop the server's host, which firing makes the session through. */
	attach(runtime: { readonly value: ServerRuntime }): void {
		this.#runtime = runtime;
	}

	/** Wakes the loop: a schedule was made, paused, resumed, removed or run by hand. */
	wake(): void {
		this.#moved.resolve();
		this.#moved = Promise.withResolvers<void>();
	}

	/** The loop, until ctx ends (the plugin's lifetime). */
	async run(ctx: Ctx<PiRoamPrincipal>): Promise<void> {
		for (;;) {
			ctx.abortSignal?.throwIfAborted();
			try {
				await this.#fireDue(ctx);
			} catch (error) {
				if (ctx.abortSignal?.aborted) throw error;
				reportError("schedule: checking the due schedules failed", error, ctx);
				await sleep(RETRY_MS, ctx).catch(() => {});
				continue;
			}
			// Captured before the store is read: a wake that lands during the read still ends the wait at once.
			const moved = this.#moved.promise;
			const next = await this.#nextAt(ctx);
			const wait = next === undefined ? Number.POSITIVE_INFINITY : Math.max(0, next - Date.now());
			if (wait <= 0) continue;
			const { context, cancel } = withCancel(ctx);
			const due = Number.isFinite(wait) ? sleep(wait, context) : untilAborted(context);
			await Promise.race([due.catch(() => {}), moved]);
			cancel();
		}
	}

	/** Fires every enabled schedule whose next time has come. */
	async #fireDue(ctx: Ctx<PiRoamPrincipal>): Promise<void> {
		const store = await ctx.get(ScheduleStore, {});
		const rows = await store.all({}, ctx);
		const now = Date.now();
		for (const row of rows) {
			if (!row.enabled || row.nextAt <= 0 || row.nextAt > now) continue;
			await this.fire(row.schedule, "due", row.nextAt, ctx);
		}
	}

	/** The earliest next time of an enabled schedule, if any. */
	async #nextAt(ctx: Ctx<PiRoamPrincipal>): Promise<number | undefined> {
		const store = await ctx.get(ScheduleStore, {});
		const rows = await store.all({}, ctx);
		let next: number | undefined;
		for (const row of rows) {
			if (!row.enabled || row.nextAt <= 0) continue;
			if (next === undefined || row.nextAt < next) next = row.nextAt;
		}
		return next;
	}

	/**
	 * Fires schedule `schedule`: makes its fresh session and sends its prompt (`mode` "due" at its next time `runAt`,
	 * or "manual" from its run-now method), then writes what came of it and its next time. Answers the session made
	 * (or none) and why it failed (or "").
	 */
	async fire(schedule: ScheduleId, mode: "due" | "manual", runAt: number, ctx: Ctx<PiRoamPrincipal>): Promise<Fired> {
		const runtime = this.#runtime;
		if (runtime === undefined) return { session: null, error: "the scheduler is not running" };
		if (this.#firing.has(schedule)) return { session: null, error: "this schedule is already starting a session" };
		this.#firing.add(schedule);
		try {
			const store = await ctx.get(ScheduleStore, {});
			const row = await store.row({ schedule }, ctx);
			if (row === null) return { session: null, error: "" };
			const now = Date.now();
			let session: SessionId | null = null;
			let error = "";
			try {
				session = await this.#start(runtime, row, `schedule:${schedule}:${runAt}`, ctx);
			} catch (failure) {
				error = textOf(failure);
			}
			const next = nextAfter(row, now, mode);
			await store.advance(
				{
					schedule,
					nextAt: next.nextAt,
					enabled: next.enabled,
					lastRunAt: now,
					lastSession: session ?? "",
					lastError: error,
				},
				ctx,
			);
			return { session, error };
		} finally {
			this.#firing.delete(schedule);
		}
	}

	/** Makes the fresh session for `row` and sends it `row.prompt`; answers the session made. */
	async #start(
		runtime: { readonly value: ServerRuntime },
		row: ScheduleRecord,
		requestId: string,
		ctx: Ctx<PiRoamPrincipal>,
	): Promise<SessionId> {
		const things = await ctx.get(Things, {});
		const named = await things.nameOf({ thing: row.schedule }, ctx);
		const title = named ?? "Scheduled task";
		const zone = row.cron === "" ? localTimeZone() : row.tz;
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{
				workspace: row.target,
				name: `${cut(title, 150)} · ${formatInZone(Date.now(), zone)}`,
				input: {},
				by: { kind: "plugin", plugin: schedulePlugin.name },
			},
			ctx,
		);
		const session = sessionOf(made.workspace);
		const prompt = row.prompt;
		const author = { kind: "plugin", plugin: schedulePlugin.name, name: cut(title, 100) } as const;
		await runtime.value.host.root(async (root) => {
			const control = await root.get(SessionControl, { session });
			await control.send({ text: prompt, author, requestId }, root);
		}, ctx);
		return session;
	}
}

/** `row`'s next time and whether it stays enabled after firing (`mode`, at `now`). */
function nextAfter(row: ScheduleRecord, now: number, mode: "due" | "manual"): { nextAt: number; enabled: boolean } {
	// A one-shot is done once it fired, due or by hand.
	if (row.cron === "") return { nextAt: 0, enabled: false };
	// A manual run of a repeating schedule keeps its coming run unless that is already past.
	if (mode === "manual" && row.nextAt > now) return { nextAt: row.nextAt, enabled: row.enabled };
	try {
		const next = nextCronAt(row.cron, row.tz, now);
		return next === null ? { nextAt: 0, enabled: false } : { nextAt: next, enabled: row.enabled };
	} catch {
		return { nextAt: 0, enabled: false };
	}
}

/** `text` collapsed to one line and cut at `max` characters. */
function cut(text: string, max: number): string {
	const line = text.replace(/\s+/g, " ").trim();
	return line.length <= max ? line : `${line.slice(0, max - 1)}…`;
}

/** An error's words. */
function textOf(error: unknown): string {
	const text = error instanceof Error ? error.message : String(error);
	return text.length <= 500 ? text : `${text.slice(0, 499)}…`;
}
