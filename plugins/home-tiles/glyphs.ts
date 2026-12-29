// The pixel glyphs Home's tiles draw: a hand-drawn barn for Schuren, and a stable pattern of the brand's logo colours
// for every other app (Home can only draw a PixelGlyph, not an app's icon component). Pure functions: tested on their
// own.

import type { PixelGlyph } from "@earendil-works/pi-roam/v1/web/home";

/** A logo colour as the pixel grids name it. */
type LogoColor = "coral" | "yellow" | "blue" | "cyan";

/** Glyphs for apps we know a fitting drawing for, by app id. */
const KNOWN_GLYPHS: Readonly<Record<string, PixelGlyph>> = {
	// A shock-concrete barn: coral roof, blue walls, glowing yellow door and windows.
	"sbesselsen.schuren.app": {
		columns: 5,
		cells: [
			[0, 2, "coral"],
			[1, 1, "coral"],
			[1, 2, "coral"],
			[1, 3, "coral"],
			[2, 0, "blue"],
			[2, 1, "yellow"],
			[2, 2, "blue"],
			[2, 3, "yellow"],
			[2, 4, "blue"],
			[3, 0, "blue"],
			[3, 1, "blue"],
			[3, 2, "yellow"],
			[3, 3, "blue"],
			[3, 4, "blue"],
			[4, 0, "blue"],
			[4, 1, "blue"],
			[4, 2, "yellow"],
			[4, 3, "blue"],
			[4, 4, "blue"],
		],
	},
};

/** The colours of the five columns, mirrored around the middle so every generated glyph is symmetric. */
const COLUMN_COLORS: readonly LogoColor[] = ["coral", "yellow", "blue", "yellow", "coral"];

/**
 * The tile glyph for app `appId`: the known drawing where there is one, else a 5 x 5 pattern seeded by the id, the
 * same for the same app in every browser and every language.
 */
export function glyphFor(appId: string): PixelGlyph {
	const known = KNOWN_GLYPHS[appId];
	if (known !== undefined) return known;
	// FNV-1a: a small stable hash of the id (no crypto, same answer on every machine).
	let hash = 0x811c9dc5;
	for (let at = 0; at < appId.length; at++) {
		hash ^= appId.charCodeAt(at);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	const cells: (readonly [number, number, LogoColor])[] = [];
	for (let row = 0; row < 5; row++) {
		for (let column = 0; column < 3; column++) {
			const bit = (hash >>> ((row * 3 + column) % 32)) & 1;
			if (bit === 0 && !(row === 4 && column === 0)) continue;
			cells.push([row, column, COLUMN_COLORS[column] ?? "blue"]);
			if (column < 2) cells.push([row, 4 - column, COLUMN_COLORS[4 - column] ?? "blue"]);
		}
	}
	return { columns: 5, cells };
}
