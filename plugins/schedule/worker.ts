// The worker facet: the agents' tools for schedules (make, set-enabled, run-now). A schedule's tools are installed in
// every session (an acting kind's tools are, whether or not one of its things is held); a schedule made from a
// session lives in that session, and its fresh sessions go to the workspace above it unless workspace names one.

import {
	agentKind,
	bool,
	type Context,
	defineFacet,
	int,
	invalid,
	nul,
	obj,
	opt,
	SessionId,
	str,
	union,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { ScheduleIdSchema, ScheduleKind, type ScheduleTiming } from "./contract.ts";
import { isTimeZone, localTimeZone, nextCronAt, parseCron } from "./cron.ts";

export default defineFacet((_host, self) => {
	thingTools(self, ScheduleKind, {
		description:
			"Schedules: start a fresh session at a time, or on a repeating cron schedule, with a prompt to act on.",
		instructions: `A schedule is a thing of kind ${agentKind(ScheduleKind.name)}. When it fires, a fresh session is made in its target workspace and its prompt is sent to that session's agent as the first message; the fresh session does not see this conversation, so write the prompt self-contained. Find schedules with pi__things__workspace__things({ kind: "${agentKind(ScheduleKind.name)}" }); remove one with pi__things__workspace__remove({ thing }); rename it with pi__things__workspace__rename({ thing, name }). The schedule's state has nextAt (when it next fires), lastSession (the session the last run made) and lastError (why the last run failed).`,
		tools: ({ here }) => [make(here), setEnabled(), runNow()],
	});
});

/** Where a schedule's id comes from, as the tools' descriptions say it. */
function scheduleFrom(): string {
	const kind = agentKind(ScheduleKind.name);
	return `\`schedule\` from \`${kind}\`'s \`make\` tool or \`pi__things__workspace__things\``;
}

/** The make tool: a schedule in the session, with the place its fresh sessions go. */
function make(here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			"Makes a schedule in your session that starts a fresh session with prompt when it fires. Give exactly one " +
			"of: in (minutes from now, for a one-time run), at (an ISO 8601 date-time with an offset or Z, for a " +
			"one-time run) or cron (five fields: minute hour day-of-month month day-of-week; e.g. 0 20 * * 1 is every " +
			"Monday at 20:00; with tz, an IANA time zone like Europe/Berlin, left out this machine's). prompt is all the " +
			"fresh session sees: say what to do and what it needs to know, as a self-contained instruction. The fresh " +
			"session is made in workspace (" +
			WORKSPACE_FROM +
			"), left out the place above your session (a project, or Global); give a workspace that can hold sessions, " +
			"not a session. name names the schedule and its sessions (left out: from the prompt). Answers " +
			"{ schedule, nextAt }. " +
			MAKER_NOTE,
		parameters: obj({
			name: opt(str({ min: 1, max: 200 })),
			prompt: str({ min: 1, max: 10_000 }),
			in: opt(int({ min: 1, max: 525_600 })),
			at: opt(str({ min: 1, max: 100 })),
			cron: opt(str({ min: 1, max: 200 })),
			tz: opt(str({ min: 1, max: 100 })),
			workspace: opt(WorkspaceId),
		}),
		structuredOutputSchema: obj({ schedule: ScheduleIdSchema, nextAt: int({ min: 0 }) }),
		execute: async ({ name, prompt, in: inMinutes, at, cron, tz, workspace }, _api, context) => {
			const given = [inMinutes, at, cron].filter((value) => value !== undefined).length;
			if (given !== 1)
				throw invalid("args", "schedule: give exactly one of in (minutes), at (ISO date-time) or cron");
			const now = Date.now();
			let timing: ScheduleTiming;
			if (inMinutes !== undefined) {
				timing = { kind: "once", at: now + inMinutes * 60_000 };
			} else if (at !== undefined) {
				const parsed = Date.parse(at);
				if (!Number.isFinite(parsed))
					throw invalid(
						"args",
						`schedule: at ("${at}") is not an ISO 8601 date-time; give one with an offset or Z, e.g. 2026-01-05T20:00:00+01:00`,
					);
				if (parsed <= now)
					throw invalid(
						"args",
						"schedule: at is in the past; give a time later than now (check the date with bash date)",
					);
				timing = { kind: "once", at: parsed };
			} else {
				const zone = tz ?? localTimeZone();
				if (!isTimeZone(zone))
					throw invalid("args", `schedule: tz ("${zone}") is not a known IANA time zone, e.g. Europe/Berlin`);
				try {
					parseCron(cron ?? "");
				} catch (error) {
					throw invalid(
						"args",
						`schedule: cron is not valid: ${error instanceof Error ? error.message : String(error)}`,
					);
				}
				if (nextCronAt(cron ?? "", zone, now) === null)
					throw invalid("args", "schedule: this cron expression never fires");
				timing = { kind: "cron", cron: cron ?? "", tz: zone };
			}
			const target = workspace ?? targetOf(here);
			if (workspace !== undefined) await checkTarget(workspace, context);
			const made = await chord(
				(ctx) =>
					makeAsAgents(
						here,
						undefined,
						ScheduleKind,
						{ name: name ?? suggestedName(prompt), input: { prompt, timing, target } },
						ctx,
					),
				context,
			);
			const nextAt = timing.kind === "once" ? timing.at : (nextCronAt(timing.cron, timing.tz, now) ?? 0);
			return answered({ schedule: made, nextAt });
		},
	});
}

/** The set-enabled tool: pauses or resumes a schedule. */
function setEnabled() {
	return defineTool({
		name: "set-enabled",
		description:
			"Pauses (enabled: false) or resumes (enabled: true) a schedule you may manage (" +
			`${scheduleFrom()}` +
			"). A paused schedule keeps its next time but doesn't fire; resuming a repeating schedule sets its next run " +
			"after now (a one-time one fires at its time, at once if that passed). Answers { nextAt, enabled }.",
		parameters: obj({ schedule: ScheduleIdSchema, enabled: bool() }),
		structuredOutputSchema: obj({ nextAt: int({ min: 0 }), enabled: bool() }),
		execute: async ({ schedule, enabled }, _api, context) =>
			answered(
				await chord(
					async (ctx) => (await getThingWith(ScheduleKind, schedule, "write", ctx)).setEnabled({ enabled }, ctx),
					context,
				),
			),
	});
}

/** The run-now tool: starts the schedule's fresh session now. */
function runNow() {
	return defineTool({
		name: "run-now",
		description:
			"Starts the fresh session of a schedule you may manage (" +
			scheduleFrom() +
			") now, as if it fired: the fresh session is asked what its prompt says. Answers { session, error } (the " +
			"session made, or null and why it failed). A repeating schedule keeps its next run; a one-time one is done " +
			"afterwards.",
		parameters: obj({ schedule: ScheduleIdSchema }),
		structuredOutputSchema: obj({ session: union([SessionId, nul()]), error: str() }),
		execute: async ({ schedule }, _api, context) =>
			answered(
				await chord(
					async (ctx) => (await getThingWith(ScheduleKind, schedule, "write", ctx)).runNow({}, ctx),
					context,
				),
			),
	});
}

/** The place a schedule made from here makes its sessions when no workspace is given: the place above. */
function targetOf(here: SessionObjects["here"]): WorkspaceId {
	const info = here.info.value;
	return info.kind === SessionWorkspace.name ? (info.parent ?? info.workspace) : info.workspace;
}

/** Refuses a workspace the agents aren't present in, or one that is a session. */
async function checkTarget(workspace: WorkspaceId, context: Context): Promise<void> {
	await chord(async (ctx) => {
		const held = await ctx.get(Workspace, { workspace });
		try {
			if (held.info.value.kind === SessionWorkspace.name)
				throw invalid(
					"args",
					`schedule: ${workspace} is a session, which holds no workspaces: give a project or another place that can hold sessions`,
				);
		} finally {
			held.release();
		}
	}, context);
}

/** A name for a schedule whose tool call gave none: the prompt's first words. */
function suggestedName(prompt: string): string {
	const line = prompt.replace(/\s+/g, " ").trim();
	if (line === "") return "Scheduled task";
	return line.length <= 60 ? line : `${line.slice(0, 59)}…`;
}
