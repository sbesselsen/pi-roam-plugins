// The server facet: the plugin's own host object (code-server's status, process and gateway sessions), the page's
// `Vscode` object (admitted for a person with Use on This device at the place), the preview kind's value, and the
// authenticated HTTP/WebSocket proxy.

import {
	type Admission,
	type AdmitSelf,
	allow,
	constant,
	defineFacet,
	deny,
	type FacetHost,
	type PiRoamPrincipal,
	type ThingId,
	type Watchable,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Machine, type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { callerOfPrincipal, givesTo, OneThing, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { machineDenial } from "@earendil-works/pi-roam/v1/server/environments";
import { PreviewData, PreviewKind, Vscode, type VscodeStatus } from "./contract.ts";
import { serveProxy } from "./http-proxy.ts";
import { ACCESS_CHECK_MS, INITIAL_STATUS, Manager } from "./manager.ts";
import { canUse, ENTER_PATH, VscodeHost } from "./own.server.ts";
import { vscodePlugin } from "./plugin.ts";
import { buildTarget } from "./target.ts";

/** The preview kind's empty value. */
const EMPTY_PREVIEW: PreviewData = {
	folder: "/",
	file: "",
	line: 0,
	column: 0,
	primary: "",
	secondary: "",
};

/** The preview kind's one value per preview. */
const PreviewValue = vscodePlugin.thingValue(PreviewKind, "data", {
	version: 1,
	schema: PreviewData,
	empty: EMPTY_PREVIEW,
});

export default defineFacet((host) => {
	serveHost(host);
	serveVscode(host);
	servePreview(host);
	serveProxy(host);
});

/** Serves `VscodeHost`: its manager for the facet's life, the status writable, and the gateway operations. */
function serveHost(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(VscodeHost, (_params, self) => {
		const runtime = self.registry(ServerRuntime);
		const home = runtime.value.home;
		const status = self.writable<VscodeStatus>(INITIAL_STATUS);
		const opened = self.open(
			async () => {
				const manager = new Manager(home, (next) => status.set(next));
				await manager.init();
				return manager;
			},
			(manager) => manager.stop(),
		);
		const manager = () => opened.value;
		return {
			status: self.derive([status], ([value]) => value),
			ensure: async () => ({ port: await manager().ensure() }),
			install: async () => ({ started: manager().install() }),
			rescan: async () => ({ installed: await manager().rescan() }),
			stop: async () => {
				await manager().stopServer();
				return { running: false };
			},
			restart: async () => {
				await manager().restartServer();
				return { running: true };
			},
			grant: async ({ principal, workspace, target }) => ({
				token: manager().grant(principal, workspace, target),
			}),
			redeem: async (token) => {
				const entry = manager().redeem(token);
				return entry === null
					? null
					: { principal: entry.principal, workspace: entry.workspace, target: entry.target };
			},
			usable: async ({ principal, workspace }) => canUse(runtime.value.host, principal, workspace),
			session: async ({ principal, workspace }) => ({ gateway: manager().session(principal, workspace) }),
			authorize: async ({ gateway, workspace }) => {
				const found = manager().gateway(gateway, workspace);
				if (found === undefined) return false;
				const now = Date.now();
				if (now - found.checkedAt > ACCESS_CHECK_MS) {
					found.allowed = await canUse(runtime.value.host, found.principal, found.workspace);
					found.checkedAt = now;
				}
				return found.allowed;
			},
		};
	});
}

/** Serves the page's `Vscode` object, admitted for a person with Use on This device at the place. */
function serveVscode(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Vscode,
		({ workspace }, principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			const home = runtime.value.home;
			const service = self.get(VscodeHost, {});
			const device = self.get(OneThing, { kind: ThisDevice.name }).thing;
			return {
				status: self.derive([service.status], ([value]) => value),
				machine: self.derive([device], ([id]) => id as MachineId),
				open: async (args, ctx) => {
					const target = await buildTarget({ ...args, home, workspace });
					const { token } = await service.grant({ principal, workspace, target }, ctx);
					return { url: `${ENTER_PATH}/${token}` };
				},
				install: async (_args, ctx) => {
					const { started } = await service.install({}, ctx);
					return { started };
				},
				rescan: async (_args, ctx) => {
					const { installed } = await service.rescan({}, ctx);
					return { installed };
				},
				stop: async (_args, ctx) => {
					const { running } = await service.stop({}, ctx);
					return { running };
				},
				restart: async (_args, ctx) => {
					const { running } = await service.restart({}, ctx);
					return { running };
				},
			};
		},
		{ admit: admitVscode },
	);
}

/** The `Vscode` object's admission: a person with Use on This device in `workspace`, live. */
function admitVscode(
	{ workspace }: { readonly workspace: WorkspaceId },
	principal: PiRoamPrincipal,
	self: AdmitSelf,
): Watchable<Admission<Record<string, never>>> {
	const caller = callerOfPrincipal(principal);
	if (caller.kind !== "person") return constant(deny("vscode: VS Code is for people"));
	const device = self.get(OneThing, { kind: ThisDevice.name }).thing;
	const answers = givesTo(self, workspace, caller);
	return self.derive([device, answers], ([id, answers]) => {
		const answer = id === "" ? undefined : answers[id as ThingId];
		const usable = answer !== undefined && answer.implements === Machine.name ? answer : undefined;
		const denial = machineDenial(id as ThingId, caller, usable);
		return denial === undefined ? allow({}) : deny(denial.text, denial.message);
	});
}

/** Serves `PreviewKind`: each preview's data, written at its make. */
function servePreview(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, PreviewKind, {
		values: [PreviewValue],
		implement: ({ thing, self }) => {
			const value = PreviewValue.at(self, thing);
			return {
				data: () => self.derive([value.value], ([data]) => data),
			};
		},
		making: async ({ thing, input }, ctx) => {
			await PreviewValue.start(
				thing,
				{
					folder: input.folder,
					file: input.file ?? "",
					line: input.line ?? 0,
					column: input.column ?? 0,
					primary: input.primary ?? "",
					secondary: input.secondary ?? "",
				},
				ctx,
			);
		},
	});
}
