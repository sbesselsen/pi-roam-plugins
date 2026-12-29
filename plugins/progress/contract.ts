// The plugin's public shapes: the progress actions a session's agent shows in the sidebar, the server object that
// reads and writes one session's list, and the tool-switches kind that turns the widget and its agent tool on or off
// per place (Global, a project, a session). Data only: every facet imports it.

import type { IdOf, Static } from "@earendil-works/pi-roam/v1";
import {
	agentKind,
	agentTool,
	arr,
	int,
	method,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { progressPlugin } from "./plugin.ts";

/** The progress tool switches, in the order Settings shows them. */
export const PROGRESS_SWITCHES = ["update"] as const;

/** The progress tools kind: its one switch (update) and the harness's manage; seeded in Pi, overridable per place. */
export const ProgressToolsKind = progressPlugin.thing("tools", toolSwitches(PROGRESS_SWITCHES, "Progress"));

/** A progress tools thing's id. */
export type ProgressToolsId = IdOf<typeof ProgressToolsKind>;

/** The tools' namespace: the progress tools kind's agent form. */
export const PROGRESS_TOOLS = agentKind(ProgressToolsKind.name);

/** The agent's one progress tool: replaces the session's list, keeping numbers. */
export const PROGRESS_UPDATE = agentTool(ProgressToolsKind.name, "update");

/** The switch that turns the widget and the agent's tool on or off. */
export const PROGRESS_UPDATE_SWITCH = "update";

/** What an action can be: an idea not committed to, a planned todo, work in progress, finished well or badly. */
export const PROGRESS_STATUSES = ["considering", "planned", "in_progress", "done", "failed"] as const;
export const ProgressStatus = oneOf(...PROGRESS_STATUSES);
export type ProgressStatus = Static<typeof ProgressStatus>;

/** One action as the sidebar shows it. Every action has a stable number the person and the agent refer to. */
export const ProgressAction = obj({
	number: int({ min: 1, max: 1_000_000 }),
	text: str({ min: 1, max: 500 }),
	status: ProgressStatus,
	note: str({ max: 500 }),
});
export type ProgressAction = Static<typeof ProgressAction>;

/** One action as the agent's update gives it: number updates that existing action; left out, the tool assigns one. */
export const ProgressActionInput = obj({
	number: opt(int({ min: 1, max: 1_000_000 })),
	text: str({ min: 1, max: 500 }),
	status: ProgressStatus,
	note: opt(str({ max: 500 })),
});
export type ProgressActionInput = Static<typeof ProgressActionInput>;

/** A session's progress: its actions, in display order. */
export const ProgressState = obj({ actions: arr(ProgressAction) });
export type ProgressState = Static<typeof ProgressState>;

/**
 * Session session's progress list, live for whoever may read the session; its own session's worker may set the list
 * (Edit: setActions). The one way the sidebar widget and the agent's tool see the same state.
 */
export const ProgressOf = progressPlugin.remote("progress", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { actions: arr(ProgressAction) },
	methods: { setActions: method(obj({ actions: arr(ProgressActionInput) }), arr(ProgressAction)) },
	ticks: { edit: { gives: ["setActions"] } },
});
