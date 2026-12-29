// What the page asks VS Code to open, checked on This device: an existing folder and either an existing file (at a
// line) or two existing files to compare. Builds code-server's URL: the folder query, and its `payload` for the file
// or diff to open, with vscode-remote file URIs for the browser workbench's remote authority.

import { stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { invalid } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { proxyBaseRaw } from "./own.server.ts";

/** What to open, and where the browser page is (its host names the remote authority). */
export type TargetArgs = {
	readonly folder: string;
	readonly file?: string | undefined;
	readonly line?: number | undefined;
	readonly column?: number | undefined;
	readonly primary?: string | undefined;
	readonly secondary?: string | undefined;
	readonly host: string;
	readonly workspace: string;
	readonly home: string;
};

/** The code-server URL that opens what `args` names, checked as files on the server's machine. */
export async function buildTarget(args: TargetArgs): Promise<string> {
	const folder = resolveFolder(args.home, args.folder);
	if (!(await isDirectory(folder))) {
		throw invalid("args", `vscode: ${folder} is not a folder`, {
			message: messages.message("folderMissing", folder),
		});
	}
	const params = new URLSearchParams();
	params.set("folder", folder);
	const payload = await payloadOf(args, folder);
	if (payload !== undefined) params.set("payload", JSON.stringify(payload));
	return `${proxyBaseRaw(args.workspace)}/?${params.toString()}`;
}

/** The payload entries for a file or a diff, checked as files under `folder`; none when only the folder opens. */
async function payloadOf(
	args: TargetArgs,
	folder: string,
): Promise<readonly (readonly [string, string])[] | undefined> {
	const primary = args.primary;
	const secondary = args.secondary;
	if (primary !== undefined && secondary !== undefined) {
		const a = await existingFile(args.home, folder, primary);
		const b = await existingFile(args.home, folder, secondary);
		return [
			["diffFilePrimary", remoteUri(args.host, a)],
			["diffFileSecondary", remoteUri(args.host, b)],
		];
	}
	if (primary !== undefined || secondary !== undefined) {
		throw invalid("args", "vscode: give both primary and secondary for a diff");
	}
	if (args.file === undefined) return undefined;
	const file = await existingFile(args.home, folder, args.file);
	const uri = remoteUri(args.host, file);
	if (args.line === undefined) return [["openFile", uri]];
	const column = args.column === undefined ? "" : `:${args.column}`;
	return [
		["openFile", `${uri}:${args.line}${column}`],
		["gotoLineMode", "true"],
	];
}

/** `value` as a full path on This device: `~` and `~/...` expanded, relative paths below `folder` or the home. */
function resolveFolder(home: string, value: string): string {
	const expanded = expandHome(home, value);
	return isAbsolute(expanded) ? resolve(expanded) : resolve(home, expanded);
}

async function existingFile(home: string, folder: string, value: string): Promise<string> {
	const expanded = expandHome(home, value);
	const path = isAbsolute(expanded) ? resolve(expanded) : resolve(folder, expanded);
	if (!(await isFile(path))) {
		throw invalid("args", `vscode: ${path} is not a file`, { message: messages.message("fileMissing", path) });
	}
	return path;
}

function expandHome(home: string, value: string): string {
	if (value === "~") return home;
	if (value.startsWith("~/") || value.startsWith("~\\")) return resolve(home, value.slice(2));
	return value;
}

async function isDirectory(path: string): Promise<boolean> {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
}

async function isFile(path: string): Promise<boolean> {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
}

/** The browser workbench's remote URI for local path `file`: `vscode-remote://<host>/<encoded path>`. */
function remoteUri(host: string, file: string): string {
	return `vscode-remote://${host}${pathToFileURL(file).pathname}`;
}
