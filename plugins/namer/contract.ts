// The plugin's shared contract: the server object a session's worker names its own session through. Data only: every
// facet imports it.

import { bool, int, method, NAME_MAX, obj, Server, SessionId, str } from "@earendil-works/pi-roam/v1";
import { sessionNamerPlugin } from "./plugin.ts";

/**
 * `SessionName`: session `session`'s own worker waits until its session has the name from its first message and then
 * renames it to a short title. The session is the worker's own (its identity, never a call): only a worker may hold it.
 */
export const SessionName = sessionNamerPlugin.remote("name", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ session: SessionId }),
	methods: {
		/**
		 * Answers once the session's name is `expected`, or after `waitMs`; `matches` says whether it is. The
		 * sessions plugin names a session from its first message only while it has its stand-in name, so a session
		 * someone or a schedule named never matches `expected`.
		 */
		waitForName: method(
			obj({ expected: str({ min: 1, max: NAME_MAX }), waitMs: int({ min: 0, max: 60_000 }) }),
			obj({ matches: bool() }),
		),
		/** Renames the session to `name` only while its name is still `expected`; `renamed` says whether it did. */
		rename: method(
			obj({ name: str({ min: 1, max: NAME_MAX }), expected: str({ min: 1, max: NAME_MAX }) }),
			obj({ renamed: bool() }),
		),
	},
});
