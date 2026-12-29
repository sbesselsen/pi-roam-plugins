// The worker facet: the agents' one tool on VS Code, `show`: it answers with the folder/file/diff the person's
// transcript card turns into an "Open in VS Code" button, opening the app in a new tab. No thing is made and nothing
// opens in the session's sidebar.

import { type Context, contribute, defineFacet, int, invalid, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationKey, type Location } from "@earendil-works/pi-roam/v1/harness";
import { answered, defineTool, SessionHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { PreviewData, PreviewKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { vscodePlugin } from "./plugin.ts";

type LocationOf = (conversation: ConversationKey, context: Context) => Promise<Location | undefined>;

export default defineFacet((host) => {
	contribute(host, vscodePlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const locationOf: LocationOf = async (conversation, context) => harness.value?.location(conversation, context);
		thingTools(self, PreviewKind, {
			description:
				"VS Code: give the person a button in the chat that opens a folder, file or diff in VS Code in a new tab.",
			instructions:
				'Use `show` to give the person an "Open in VS Code" button in the chat; pressing it opens VS Code on ' +
				"This device in a new tab at the folder and file (line) or diff. `folder` is a folder on This device (a " +
				"full path or ~/...); left out, the conversation's working folder. `file`, `primary` and `secondary` " +
				"may be full paths or relative to the folder.",
			tools: () => [showTool(locationOf)],
		});
	});
});

/** The `show` tool: resolves what to open and answers the details its transcript card uses. */
function showTool(locationOf: LocationOf) {
	return defineTool({
		name: "show",
		description:
			"Gives the person a button in the chat to open VS Code in a new tab. Give `folder` (a folder on This " +
			"device; left out, the conversation's working folder) and optionally `file` (with an optional `line` and " +
			"`column`) or both `primary` and `secondary` (the two files to compare). Without `file` or the diff, it " +
			"opens the folder in VS Code. Paths may be full or relative to the folder. Answers `{ folder, file, line, " +
			"column, primary, secondary }`.",
		parameters: obj({
			folder: opt(str({ min: 1, max: 4096 })),
			file: opt(str({ min: 1, max: 4096 })),
			line: opt(int({ min: 1, max: 1_000_000 })),
			column: opt(int({ min: 1, max: 1_000 })),
			primary: opt(str({ min: 1, max: 4096 })),
			secondary: opt(str({ min: 1, max: 4096 })),
		}),
		structuredOutputSchema: PreviewData,
		replay: "safe",
		execute: async (args, api, context) => {
			const conversation = conversationKey(api.conversationId);
			const location = await locationOf(conversation, context);
			const folder = args.folder ?? location?.folder;
			if (folder === undefined) {
				throw invalid("args", "vscode: give folder: this conversation works on no machine", {
					message: messages.message("noFolder"),
				});
			}
			const hasDiff = args.primary !== undefined || args.secondary !== undefined;
			if (hasDiff && (args.primary === undefined || args.secondary === undefined)) {
				throw invalid("args", "vscode: give both primary and secondary for a diff", {
					message: messages.message("needBothFiles"),
				});
			}
			const details = {
				folder,
				file: hasDiff ? "" : (args.file ?? ""),
				line: hasDiff ? 0 : (args.line ?? 0),
				column: hasDiff ? 0 : (args.column ?? 0),
				primary: hasDiff ? (args.primary ?? "") : "",
				secondary: hasDiff ? (args.secondary ?? "") : "",
			};
			await api.details(details, context);
			return answered(details);
		},
	});
}
