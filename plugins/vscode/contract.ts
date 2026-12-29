// The plugin's shared contract: the VS Code remote object the page holds, the preview kind the agents make and the
// page shows beside a conversation, and the names the facets share. Data only.

import {
	agentTool,
	bool,
	editor,
	type IdOf,
	int,
	method,
	num,
	obj,
	opt,
	Server,
	type Static,
	str,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { messages } from "./messages.ts";
import { vscodePlugin } from "./plugin.ts";

/** The app: the full-page browser VS Code. */
export const VscodeApp = vscodePlugin.app("app");

/** The preview kind's one view. */
export const PreviewView = vscodePlugin.view("preview");

/** How the code-server install and process stand. */
export const VscodeStatusSchema = obj({
	installed: bool(),
	installing: bool(),
	/** Bytes downloaded so far during an install. */
	received: int({ min: 0 }),
	/** Total bytes of the download (`0` while unknown). */
	total: int({ min: 0 }),
	version: str({ max: 100 }),
	/** The code-server program found or installed (`""` when none). */
	binary: str({ max: 4096 }),
	running: bool(),
	/** CPU the code-server process group uses right now, in percent of one core (summed over its processes). */
	cpuPercent: num({ min: 0 }),
	/** Resident memory of the code-server process group, in bytes. */
	memoryBytes: int({ min: 0 }),
	error: str({ max: 2000 }),
});
/** See `VscodeStatusSchema`. */
export type VscodeStatus = Static<typeof VscodeStatusSchema>;

/** What the page asks the server for: where to open the editor. */
const OpenArgs = obj({
	/** A folder on This device (full path or `~/...`). */
	folder: str({ min: 1, max: 4096 }),
	/** A file to open, full path or relative to the folder. */
	file: opt(str({ min: 1, max: 4096 })),
	line: opt(int({ min: 1, max: 1_000_000 })),
	column: opt(int({ min: 1, max: 1_000 })),
	/** Two files to compare, instead of a file to edit (both full paths or relative to the folder). */
	primary: opt(str({ min: 1, max: 4096 })),
	secondary: opt(str({ min: 1, max: 4096 })),
	/** The browser page's host (`location.host`), for the remote file URIs VS Code expects. */
	host: str({ min: 1, max: 255 }),
});

/**
 * `Vscode { workspace }`: the page's way into VS Code on This device, admitted for a person with hands-on access
 * (Use on This device) at the place. `open` gives a one-time address the page's frame loads; `install` starts
 * installing code-server when none is found.
 */
export const Vscode = vscodePlugin.remote("vscode", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { status: VscodeStatusSchema, machine: MachineId },
	methods: {
		open: method(OpenArgs, obj({ url: str() })),
		install: method(obj({}), obj({ started: bool() })),
		rescan: method(obj({}), obj({ installed: bool() })),
		/** Stops code-server (keeps the app open; Start restarts it). */
		stop: method(obj({}), obj({ running: bool() })),
		/** Stops and starts code-server again (or starts it when stopped). */
		restart: method(obj({}), obj({ running: bool() })),
	},
});

/** What a preview shows: a folder and either a file at a line or two files to compare. */
export const PreviewData = obj({
	folder: str({ min: 1, max: 4096 }),
	file: str({ max: 4096 }),
	line: int({ min: 0, max: 1_000_000 }),
	column: int({ min: 0, max: 1_000 }),
	primary: str({ max: 4096 }),
	secondary: str({ max: 4096 }),
});
/** See `PreviewData`. */
export type PreviewData = Static<typeof PreviewData>;

/** What an agent makes a preview with. */
export const PreviewInput = obj({
	folder: str({ min: 1, max: 4096 }),
	file: opt(str({ min: 1, max: 4096 })),
	line: opt(int({ min: 1, max: 1_000_000 })),
	column: opt(int({ min: 1, max: 1_000 })),
	primary: opt(str({ min: 1, max: 4096 })),
	secondary: opt(str({ min: 1, max: 4096 })),
});
/** See `PreviewInput`. */
export type PreviewInput = Static<typeof PreviewInput>;

/** A VS Code preview: the thing an agent shows beside the conversation. Read sees its file and folder. */
export const PreviewKind = vscodePlugin.thing("preview", {
	version: 1,
	make: { atLeast: editor, for: "agents" },
	state: { data: PreviewData },
	ticks: {
		read: {
			label: messages.message("tickReadPreview"),
			gives: ["data"],
			atLeast: viewer,
		},
	},
	input: PreviewInput,
});

/** A preview's id. */
export type PreviewId = IdOf<typeof PreviewKind>;

/** The installed name of the agents' `show` tool (`sbesselsen__vscode__preview__show`): the transcript card's key. */
export const SHOW_TOOL = agentTool(PreviewKind.name, "show");
/** A preview's id's schema. */
export const PreviewIdSchema = str<PreviewId>();
