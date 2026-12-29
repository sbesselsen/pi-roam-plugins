// Pure rules of the Home tiles plugin: every generated glyph is a valid 5 x 5 PixelGlyph, stable for an app id, and
// Schuren gets its known barn; the apps preference accepts only up to MAX_TILES valid app ids.

import assert from "node:assert/strict";
import { it } from "node:test";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { HomeApps, MAX_TILES } from "../contract.ts";
import { glyphFor } from "../glyphs.ts";

const COLORS = new Set(["coral", "yellow", "blue", "cyan"]);

/** A glyph as the home tile can draw it: 5 columns of cells, each once, in bounds with a logo colour. */
function assertGlyph(appId: string): void {
	const glyph = glyphFor(appId);
	assert.equal(glyph.columns, 5, `${appId}: five columns`);
	assert.ok(glyph.cells.length > 0, `${appId}: not empty`);
	const seen = new Set<string>();
	for (const [row, column, color] of glyph.cells) {
		assert.ok(Number.isInteger(row) && row >= 0 && row < 5, `${appId}: row ${row}`);
		assert.ok(Number.isInteger(column) && column >= 0 && column < glyph.columns, `${appId}: column ${column}`);
		assert.ok(COLORS.has(color), `${appId}: color ${color}`);
		const at = `${row}:${column}`;
		assert.ok(!seen.has(at), `${appId}: cell ${at} twice`);
		seen.add(at);
	}
}

it("gives every app a valid, stable glyph and Schuren its barn", () => {
	for (const appId of ["pi.coding.app", "pi.home.app", "acme.reading-list.app", "x", ""]) {
		assertGlyph(appId);
		assert.deepEqual(glyphFor(appId), glyphFor(appId), `${appId}: same glyph each time`);
	}
	assertGlyph("sbesselsen.schuren.app");
	assert.notDeepEqual(glyphFor("sbesselsen.schuren.app"), glyphFor("pi.coding.app"));
	assert.notDeepEqual(glyphFor("pi.coding.app"), glyphFor("pi.home.app"));
});

it("accepts only up to the tile limit valid app ids in the preference", () => {
	assert.equal(checkValue(HomeApps.schema, HomeApps.default), undefined, "the empty default");
	assert.equal(checkValue(HomeApps.schema, ["sbesselsen.schuren.app", "pi.coding.app"]), undefined, "two apps");
	assert.notEqual(
		checkValue(
			HomeApps.schema,
			Array.from({ length: MAX_TILES + 1 }, () => "pi.coding.app"),
		),
		undefined,
	);
	assert.notEqual(checkValue(HomeApps.schema, ["not an app id"]), undefined);
});
