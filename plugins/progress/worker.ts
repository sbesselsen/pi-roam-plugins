// The worker facet: the session's agent gets one progress tool (sbesselsen__progress__tools__update) from the
// progress tools thing in effect with Use, while its update switch is on, and a prompt section telling it to use it.
// The tool is the main conversation's only; it replaces the session's live list through the server's ProgressOf.
// The kind's own make/config/switch tools come from switchesTools (under the manage switch).

import {
	arr,
	type Context,
	defineFacet,
	described,
	forbidden,
	type NativeWatchable,
	obj,
	type SessionId,
	type ThingId,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MANAGE } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	againWhen,
	answered,
	type CodeModeTool,
	defineTool,
	type HarnessTool,
	type HeldThing,
	managedPart,
	ROLE_FIX,
	type SessionObjects,
	switchesTools,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	PROGRESS_SWITCHES,
	PROGRESS_UPDATE,
	PROGRESS_UPDATE_SWITCH,
	ProgressAction,
	ProgressActionInput,
	ProgressOf,
	ProgressToolsKind,
} from "./contract.ts";

/** The namespace's line in code mode's section. */
export const PROGRESS_DESCRIPTION =
	"Progress: a numbered live list beside the chat of what the agent is considering, planning, working on and has finished.";

/** What api(PROGRESS_TOOLS) answers beside the tool: the statuses, numbering and the full-list rule. */
export const PROGRESS_INSTRUCTIONS =
	"Statuses: considering (an idea not committed to), planned (a todo), in_progress (working on it now), done, failed. " +
	"update replaces the whole list: pass every action to keep, with its number for an existing action and no number " +
	"for a new one; the tool assigns a stable number to new actions. Keep the list current as you plan and work, and " +
	"refer to actions by their number when you talk to the person.";

/** The prompt section telling the agent the tool is there and should be used (only while the tool is callable). */
export const PROGRESS_PROMPT =
	"You have a progress widget beside the chat for this session. Keep it current with " +
	PROGRESS_UPDATE +
	" (in code mode: await tools." +
	PROGRESS_UPDATE +
	"({ actions: [...] })) whenever your plan or the state of your work changes, and use it for any task with " +
	"several steps. List actions you are still weighing as considering, committed ones as planned, the action you " +
	"are working on now as in_progress, and finished actions as done or failed with a short note when it is " +
	"interesting. Pass the full list each time and keep each existing action's number so the person can refer to it; " +
	"omit number for a new action. Refer to actions by their number when you talk to the person.";

/** What a tool-switches reference gives with Use, as TypeScript can't follow the kind generic through toolSwitches. */
type Switches = {
	readonly granted: ReadonlySet<string>;
	readonly disabled: NativeWatchable<readonly string[]>;
};

/** ref with Use granted, as Switches; else undefined. */
function withUse(ref: object | undefined): Switches | undefined {
	const switches = ref as Switches | undefined;
	return switches?.granted.has("use") === true ? switches : undefined;
}

/** Waits until held's reference leaves loading (or context ends). */
async function settled(held: HeldThing<typeof ProgressToolsKind>, context: Context): Promise<void> {
	try {
		await until(held.ref.state, (now) => now.kind !== "loading", context);
	} catch {
		context.abortSignal?.throwIfAborted();
	}
}

/** Refuses the call once held is no longer what the part was given, loses Use, or has update switched off. */
function guarded(
	tool: CodeModeTool,
	held: HeldThing<typeof ProgressToolsKind>,
	inEffect: (thing: ThingId) => boolean,
): HarnessTool {
	return {
		...tool,
		execute: async (args, api, context) => {
			if (held.ref.state.value.kind === "loading") await settled(held, context);
			if (!inEffect(held.thing))
				throw forbidden(`${PROGRESS_UPDATE} comes from progress switches no longer in effect`);
			const use = held.ref.state.value.kind === "live" ? withUse(held.ref) : undefined;
			if (use === undefined) throw forbidden(`${PROGRESS_UPDATE} is no longer given here`);
			if (use.disabled.value.includes(PROGRESS_UPDATE_SWITCH))
				throw forbidden(`${PROGRESS_UPDATE} is switched off here`);
			return tool.execute(args, api, context);
		},
	};
}

/** The agent's progress tool: replaces the session's list and answers the stored list with its numbers. */
function updateTool(objects: SessionObjects): CodeModeTool {
	return defineTool({
		name: PROGRESS_UPDATE,
		scope: "main",
		description:
			"Replaces the session's progress list shown live beside the chat: the numbered actions the person sees " +
			"while you work. Pass the full list in display order. Each action has text, status (considering, planned, " +
			"in_progress, done or failed) and an optional note (a short status message, useful on done or failed). " +
			"Give an action's existing number to update it in place; leave number out for a new action and the tool " +
			"assigns the next one. Numbers stay stable so the person can refer to an action by number. Use this " +
			"whenever your plan or work state changes, for any task with several steps. Answers { actions } with the " +
			"stored list and its numbers.",
		parameters: obj({
			actions: described(arr(ProgressActionInput), "The complete current list of actions, in display order."),
		}),
		structuredOutputSchema: obj({ actions: arr(ProgressAction) }),
		execute: async ({ actions }, _api, context) => {
			const stored = await chord(async (ctx) => {
				const session = objects.here.info.value.workspace as SessionId;
				const held = await ctx.get(ProgressOf, { session });
				try {
					const edit = withTicks(held, "edit");
					if (edit === undefined) throw forbidden(`progress: cannot update this session's progress (${ROLE_FIX})`);
					return await edit.setActions({ actions }, ctx);
				} finally {
					held.release();
				}
			}, context);
			return answered({ actions: stored });
		},
	});
}

export default defineFacet((_host, self) => {
	let nearestNow: ThingId | undefined;
	const inEffect = (thing: ThingId) => thing === nearestNow;
	thingHarness(self, ProgressToolsKind, (things, objects) => {
		const nearest = things.at(-1);
		nearestNow = nearest?.thing;
		const use = nearest === undefined ? undefined : withUse(nearest.ref);
		if (nearest === undefined || use === undefined) return {};
		const off = use.disabled.value;
		const on = !off.includes(PROGRESS_UPDATE_SWITCH);
		return {
			tools: on ? [guarded(updateTool(objects), nearest, inEffect)] : [],
			prompt: on
				? [
						{
							key: "progress",
							render: ({ agent }) =>
								agent.callable.some(({ name }) => name === PROGRESS_UPDATE) ? PROGRESS_PROMPT : undefined,
						},
					]
				: [],
			...managedPart(off),
			again: againWhen([use.disabled], (now) =>
				[...PROGRESS_SWITCHES, MANAGE].filter((name) => now.includes(name)).join(","),
			),
		};
	});
	switchesTools(self, ProgressToolsKind, {
		description: PROGRESS_DESCRIPTION,
		instructions: PROGRESS_INSTRUCTIONS,
		names: PROGRESS_SWITCHES,
		seed: "Progress",
	});
});
