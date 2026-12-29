// The VS Code tile on Home: opens the VS Code app at home (its folder picker). Shown only while the reader may use VS
// Code at the Pi workspace (Use on This device there), the same check the app makes at home; none otherwise (the
// recipe's `onTile(null)`).

import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { homePath, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { Vscode, VscodeApp } from "./contract.ts";
import { messages } from "./messages.ts";

/** What the tile reads of Pi's own workspace: its id, where the app checks access at home. */
const INFO = ["info"] as const;

/** The `Vscode` hold reads no member: its admission is the access check. */
const NO_READ = [] as const;

/** A simple blue-angle glyph on the brand pixel grid. */
const GLYPH: PixelGlyph = {
	columns: 5,
	cells: [
		[0, 2, "blue"],
		[1, 1, "blue"],
		[2, 0, "blue"],
		[3, 1, "blue"],
		[4, 2, "blue"],
		[2, 3, "coral"],
		[2, 4, "coral"],
	],
};

export function VscodeTile({ onTile }: HomeTileProps) {
	const { t } = useMessages(messages);
	const title = t("app");
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const workspace = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const hold = useHeld(Vscode, workspace === undefined ? undefined : { workspace }, NO_READ);
	const shown = hold.kind === "ready";
	useLayoutEffect(() => {
		onTile(shown ? { title, glyph: GLYPH, path: homePath([], VscodeApp) } : null);
	}, [onTile, shown, title]);
	return null;
}
