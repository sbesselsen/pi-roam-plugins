// The VS Code tile on Home: opens the VS Code app at home (its folder picker).

import { homePath, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps, PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";
import { useLayoutEffect } from "react";
import { VscodeApp } from "./contract.ts";
import { messages } from "./messages.ts";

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
	useLayoutEffect(() => {
		onTile({ title, glyph: GLYPH, path: homePath([], VscodeApp) });
	}, [onTile, title]);
	return null;
}
