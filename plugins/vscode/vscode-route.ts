// The VS Code app's piece of the address: home (pick a folder) or an open request (folder and file/diff), encoded in
// one URL-safe base64 segment so folder paths never have to be split into address segments.

import type { RouteShape } from "@earendil-works/pi-roam/v1/web";

/** What the app shows: the folder start screen, or the editor opened at a file or diff. */
export type VscodeRouteValue =
	| { readonly kind: "home" }
	| {
			readonly kind: "open";
			readonly folder: string;
			readonly file: string;
			readonly line: number;
			readonly column: number;
			readonly primary: string;
			readonly secondary: string;
	  };

/** An open route with default empty fields. */
export function openRoute(
	folder: string,
	file: string = "",
	line: number = 0,
	column: number = 0,
	primary: string = "",
	secondary: string = "",
): VscodeRouteValue {
	return { kind: "open", folder, file, line, column, primary, secondary };
}

/** The app's route shape: none is home, `~open/<encoded>` opens a folder/file/diff. */
export const vscodeAppRoute: RouteShape<VscodeRouteValue> = {
	parse: (segments) => {
		if (segments.length === 0) return { value: { kind: "home" }, inner: [] };
		if (segments.length === 2 && segments[0] === "~open") {
			const value = decodeValue(segments[1] ?? "");
			return value === undefined ? undefined : { value, inner: [] };
		}
		return undefined;
	},
	format: (value) => (value.kind === "home" ? [] : ["~open", encodeValue(value)]),
};

function encodeValue(value: VscodeRouteValue): string {
	const bytes = new TextEncoder().encode(JSON.stringify(value));
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeValue(segment: string): VscodeRouteValue | undefined {
	try {
		const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
		const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
		const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
		const raw = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
		if (raw === null || typeof raw !== "object" || raw.kind !== "open") return undefined;
		if (
			typeof raw.folder !== "string" ||
			typeof raw.file !== "string" ||
			typeof raw.line !== "number" ||
			typeof raw.column !== "number" ||
			typeof raw.primary !== "string" ||
			typeof raw.secondary !== "string"
		)
			return undefined;
		if (raw.folder === "" || !Number.isInteger(raw.line) || !Number.isInteger(raw.column)) return undefined;
		return {
			kind: "open",
			folder: raw.folder,
			file: raw.file,
			line: raw.line,
			column: raw.column,
			primary: raw.primary,
			secondary: raw.secondary,
		};
	} catch {
		return undefined;
	}
}
