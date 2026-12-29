// Server-only names and helpers of the plugin: the route paths, the gateway cookie's name, the local contract the
// server facet serves to its own routes and remote object, and the machine-use check the proxy and admission share.

import { createHash } from "node:crypto";
import {
	BACKGROUND_CONTEXT,
	bool,
	type Host,
	int,
	method,
	nul,
	obj,
	PiRoamPrincipal,
	type Reference,
	str,
	type ThingId,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerOfPrincipal, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAccess, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { VscodeStatusSchema } from "./contract.ts";
import { vscodePlugin } from "./plugin.ts";

/** The one-time entry route: `/x/sbesselsen.vscode/enter/<token>`. */
export const ENTER_PATH = vscodePlugin.route("enter");

/** The workspace route root: `/x/sbesselsen.vscode/w/<workspace>/ed/...`. */
export const WORKSPACE_PATH = vscodePlugin.route("w");

/** The proxy segment below a workspace's route: `/x/sbesselsen.vscode/w/<workspace>/ed`. */
export const PROXY_SEGMENT = "ed";

/** The proxy's base path for `workspace`, percent-encoded as the browser sees it. */
export function proxyBaseRaw(workspace: string): string {
	return `${WORKSPACE_PATH}/${encodeURIComponent(workspace)}/${PROXY_SEGMENT}`;
}

/** The cookie carrying gateway `gateway` of `workspace`'s proxy. */
export function cookieName(workspace: string): string {
	return `pi_vscode_${createHash("sha256").update(workspace).digest("hex").slice(0, 12)}`;
}

/** The cookie's path: everything below the workspace's route. */
export function cookiePath(workspace: string): string {
	return `${WORKSPACE_PATH}/${encodeURIComponent(workspace)}`;
}

/**
 * The server facet's own object (`VscodeHost`): the install status as a watchable, the code-server lifecycle, the
 * gateway sessions and the access check. Local: only server code holds it.
 */
export const VscodeHost = vscodePlugin.local("host", {
	version: 1,
	params: {},
	members: {
		status: VscodeStatusSchema,
		/** The port of the running code-server, started if none runs. */
		ensure: method(obj({}), obj({ port: int({ min: 1, max: 65535 }) })),
		/** Starts installing code-server if none is found: `{ started }`. */
		install: method(obj({}), obj({ started: bool() })),
		/** Stops code-server for a person's Stop button: `{ running }`. */
		stop: method(obj({}), obj({ running: bool() })),
		/** Stops and starts code-server again for a person's Restart/Start button: `{ running }`. */
		restart: method(obj({}), obj({ running: bool() })),
		/** Looks for code-server again: `{ installed }`. */
		rescan: method(obj({}), obj({ installed: bool() })),
		/** A one-time entry token for `target`, bound to `principal` and `workspace`. */
		grant: method(
			obj({ principal: PiRoamPrincipal, workspace: WorkspaceId, target: str({ min: 1 }) }),
			obj({ token: str() }),
		),
		/** Redeems an entry token: what it was issued for, or `null` when unknown or expired. */
		redeem: method(str(), union([obj({ principal: PiRoamPrincipal, workspace: WorkspaceId, target: str() }), nul()])),
		/** Whether `principal` may use VS Code at `workspace` now (Use on This device there). */
		usable: method(obj({ principal: PiRoamPrincipal, workspace: WorkspaceId }), bool()),
		/** A gateway session id for `principal` at `workspace`: the cookie's value. */
		session: method(obj({ principal: PiRoamPrincipal, workspace: WorkspaceId }), obj({ gateway: str() })),
		/** Whether gateway `gateway` is live, bound to `workspace` and still allowed to use VS Code there. */
		authorize: method(obj({ gateway: str({ min: 1 }), workspace: WorkspaceId }), bool()),
	},
});

/** Whether `principal` may use VS Code at `workspace` now: Use on This device there (the machine rule). */
export async function canUse(
	host: Host<PiRoamPrincipal>,
	principal: PiRoamPrincipal,
	workspace: WorkspaceId,
): Promise<boolean> {
	const caller = callerOfPrincipal(principal);
	if (caller.kind !== "person") return false;
	try {
		return await host.root(
			async (root) => {
				const things: Reference<typeof Things> = await root.get(Things, {});
				const device = (await root.get(OneThing, { kind: ThisDevice.name })).thing.value;
				if (device === "") return false;
				const answer = await machineAnswer(things, workspace, device as ThingId, caller, root);
				return machineAccess(caller, answer) === "use";
			},
			BACKGROUND_CONTEXT,
			{ principal },
		);
	} catch {
		return false;
	}
}
