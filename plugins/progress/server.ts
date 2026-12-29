// The server facet: the progress tools kind's switches (the harness's serveToolSwitches), the one-table store of
// session progress and its live ProgressOf object on the server. A session's own worker sets the list; anyone who
// may read the session reads it live. A session removed for good takes its progress row with it.

import {
	type Admission,
	type Admit,
	allow,
	arr,
	constant,
	defineFacet,
	deny,
	eq,
	type FacetHost,
	int,
	invalid,
	json,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
} from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { callerOfPrincipal, givesTo, WorkspaceKindOf } from "@earendil-works/pi-roam/v1/server";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	PROGRESS_SWITCHES,
	ProgressAction,
	ProgressActionInput,
	ProgressOf,
	ProgressState,
	ProgressToolsKind,
} from "./contract.ts";
import { progressPlugin } from "./plugin.ts";

/** The progress tools' switches, a value per thing (switchesValue). */
const ProgressSwitches = progressPlugin.thingValue(ProgressToolsKind, "switches", switchesValue(PROGRESS_SWITCHES));

/** One stored progress row: the session it belongs to, the next number to assign, and its actions. */
const Rows = progressPlugin.table("plans", {
	version: 1,
	columns: {
		session: SessionId,
		next: int(),
		actions: json(arr(ProgressAction), { version: 1 }),
	},
	key: ["session"],
});

/** The server's local progress store: its live row reads and its writes. */
export const ProgressStore = progressPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		/** Live reads of one session's progress. */
		rows: queries(ProgressState, { one: obj({ session: SessionId }) }),
		/** Replaces a session's list: numbers given update existing actions; new ones get the next free number. */
		setActions: method(obj({ session: SessionId, actions: arr(ProgressActionInput) }), arr(ProgressAction)),
		/** Removes a session's progress row. Safe to repeat. */
		clear: method(obj({ session: SessionId }), nul()),
	},
});

/** Serves ProgressStore on host. */
function serveProgressStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(ProgressStore, (_params, self) => {
		const table = self.table(Rows);
		return {
			rows: self.queries(
				table,
				{ map: (row) => ({ actions: row.actions }) },
				{
					one: ({ session }: { session: SessionId }) => query(Rows).where((row) => eq(row.session, session)),
				},
			),
			setActions: ({ session, actions }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(table, { session });
					let next = found?.next ?? 1;
					const taken = new Set<number>();
					const result: ProgressAction[] = [];
					for (const item of actions) {
						let number = item.number;
						if (number === undefined) {
							number = next++;
						} else {
							if (taken.has(number))
								throw invalid("args", `progress: the list has two actions numbered ${number}`);
							if (number >= next) next = number + 1;
						}
						taken.add(number);
						result.push({ number, text: item.text, status: item.status, note: item.note ?? "" });
					}
					if (found === undefined) tx.put(table, { session, next, actions: result });
					else tx.update(table, { session }, { next, actions: result });
					return result;
				}, ctx),
			clear: ({ session }, ctx) =>
				self.tx(async (tx) => {
					const found = await tx.get(table, { session });
					if (found !== undefined) tx.delete(table, { session });
					return null;
				}, ctx),
		};
	});
}

const READ = allow({});
const EDIT = allow({ granted: ["edit"] });
const NOT_HERE: Admission<never> = deny("progress: no access to this session");

/** ProgressOf's admission: the server and the session's own worker edit (the agents' tool); a person let in reads. */
const admitProgress: Admit<typeof ProgressOf, PiRoamPrincipal> = ({ session }, principal, self) => {
	if (principal.kind === "server") return constant(EDIT);
	if (principal.kind === "worker")
		return constant(principal.session === session ? EDIT : deny("progress: another session's progress"));
	const caller = callerOfPrincipal(principal);
	const kind = self.get(WorkspaceKindOf, { workspace: session }).kind;
	return self.derive([kind, givesTo(self, session, caller)], ([of, answers]) => {
		if (of !== SessionWorkspace.name || !Object.hasOwn(answers, session)) return NOT_HERE;
		return READ;
	});
};

export default defineFacet((host, self) => {
	serveToolSwitches(host, ProgressToolsKind, PROGRESS_SWITCHES, ProgressSwitches);
	serveProgressStore(host);
	self.contribute(SessionRemoved, async (session, ctx) => {
		await (await ctx.get(ProgressStore, {})).clear({ session }, ctx);
	});
	host.serve(
		ProgressOf,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(ProgressStore, {});
			const rows = self.liveQuery(store.rows.one, { session }, { first: 1 });
			return {
				actions: self.derive([rows], ([{ rows: list }]) => list[0]?.actions ?? []),
				setActions: ({ actions }, ctx) => store.setActions({ session, actions }, ctx),
			};
		},
		{ admit: admitProgress },
	);
});
