// The server facet: `SessionName`, a session's own worker's way to wait for its session's name and rename it. Only a
// worker may hold it, and its session comes from its identity, never from the call. The rename runs as the server
// (root), as the sessions plugin's own naming does, and only while the session still has the name from its first
// message: a name a person or a maker chose stays.

import {
	type Admit,
	allow,
	type Ctx,
	constant,
	defineFacet,
	deny,
	type PiRoamPrincipal,
	type SessionId,
	sleep,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionName } from "./contract.ts";

/** How often waiting for the session's name reads it again. */
const POLL_MS = 250;

/** Only a session's own worker may hold `SessionName`; its session is the worker's identity. */
const admitWorker: Admit<typeof SessionName, PiRoamPrincipal> = (_params, principal) =>
	constant(
		principal.kind === "worker" ? allow({ session: principal.session }) : deny("namer: a session's own worker only"),
	);

export default defineFacet((host) => {
	host.serve(
		SessionName,
		(_params, _principal, admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			const session = admitted.session;
			return {
				waitForName: async ({ expected, waitMs }, ctx) => {
					const until = Date.now() + waitMs;
					for (;;) {
						if ((await nameOf(runtime, session, ctx)) === expected) return { matches: true };
						const left = until - Date.now();
						if (left <= 0) return { matches: false };
						await sleep(Math.min(POLL_MS, left), ctx);
					}
				},
				rename: ({ name, expected }, ctx) => renameIf(runtime, session, name, expected, ctx),
			};
		},
		{ admit: admitWorker },
	);
});

/** What the handler reads of the server's runtime: its host, to act as the server (root). */
type Runtime = { readonly value: ServerRuntime };

/** The session `session`'s workspace name now, as the server. */
async function nameOf(runtime: Runtime, session: SessionId, ctx: Ctx<PiRoamPrincipal>): Promise<string> {
	return runtime.value.host.root(async (root) => {
		const ref = await root.get(Workspace, { workspace: session });
		try {
			return ref.info.value.name;
		} finally {
			ref.release();
		}
	}, ctx);
}

/** Renames session `session` to `name` if its name is still `expected`, as the server. */
async function renameIf(
	runtime: Runtime,
	session: SessionId,
	name: string,
	expected: string,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ readonly renamed: boolean }> {
	return runtime.value.host.root(async (root) => {
		const ref = await root.get(Workspace, { workspace: session });
		try {
			if (ref.info.value.name !== expected) return { renamed: false };
			const rename = withTicks(ref, "rename");
			if (rename === undefined) return { renamed: false };
			await rename.setName({ name }, root);
			return { renamed: true };
		} finally {
			ref.release();
		}
	}, ctx);
}
