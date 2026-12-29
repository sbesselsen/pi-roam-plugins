// The plugin in a real page on a real server: the Home tiles settings section turns Coding's tile on, Home draws the
// tile under the plugin's first part, pressing it opens the Coding app, and turning it off takes the tile away live.
// Needs Chrome or Chromium and PI_ROAM_BROWSER_TESTS=1 (CHROMIUM_BIN names one it doesn't find by itself).

import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const CODING = "pi.coding.app";
const OUR_TILE = "sbesselsen.home-tiles.tile-1";

/** A copy of the plugin's files in a fresh folder, without node_modules. */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "home-tiles-plugin-"));
	for (const name of await readdir(ROOT)) {
		if (!/\.(ts|tsx|css)$/.test(name) && name !== "plugin.json" && name !== "package.json") continue;
		await cp(join(ROOT, name), join(dir, name));
	}
	return dir;
}

it(
	"puts an app's tile on Home from the settings section and opens the app from it",
	{ skip: BROWSER_SKIP === false ? false : BROWSER_SKIP },
	async () => {
		const copy = await pluginCopy();
		const page = await openPage({ plugins: [copy], as: owner, viewport: DESKTOP }, context);
		const b = page.browser;
		try {
			await page.open("/?modal=pi.chrome.me/home-tiles");
			await b.wait(`document.querySelector('[data-home-tiles-app="${CODING}"]') !== null`);
			assert.equal(
				await b.evaluate(
					`document.querySelector('[data-home-tiles-app="${CODING}"]').getAttribute("aria-checked")`,
				),
				"false",
				"Coding's switch starts off",
			);

			// Turn Coding on: the preference is saved, the switch checked, and Home draws the tile underneath the modal.
			await b.click(`[data-home-tiles-app="${CODING}"]`);
			await b.wait(
				`document.querySelector('[data-home-tiles-app="${CODING}"]').getAttribute("aria-checked") === "true"`,
			);
			await b.wait(`document.querySelector('[data-app-tile="${OUR_TILE}"]') !== null`);
			assert.equal(
				await b.evaluate(
					`document.querySelector('[data-app-tile="${OUR_TILE}"]').textContent.trim().startsWith("Coding")`,
				),
				true,
				"the tile names Coding",
			);

			// Close the settings modal; skip the intro if it is playing, then press the tile: it opens the Coding app.
			await b.click("[data-me-close]");
			await b.wait(`document.querySelector('[data-me="modal"]') === null`);
			await b.wait(
				`document.querySelector("[data-home-intro]") === null || document.querySelector('[data-app-tile="${OUR_TILE}"]') !== null`,
			);
			if ((await b.evaluate(`document.querySelector("[data-home-intro]") !== null`)) === true) {
				await b.click("[data-home-intro]");
			}
			await b.wait(`document.querySelector("[data-home-intro]") === null`);
			await b.wait(`document.querySelector('[data-app-tile="${OUR_TILE}"]').closest("[inert]") === null`);
			await b.click(`[data-app-tile="${OUR_TILE}"]`);
			await b.wait(`location.search.includes("app=${CODING}")`);
			await b.wait(`document.querySelector("[data-coding-rail]") !== null`);
			assert.equal(await page.server.errors.length, 0, "the server reported no errors");
			assert.equal(b.errors.length, 0, "the page reported no errors");

			// Turning Coding off in the settings takes the tile off Home again, live, with Home still under the modal.
			await page.open("/?modal=pi.chrome.me/home-tiles");
			await b.wait(`document.querySelector('[data-app-tile="${OUR_TILE}"]') !== null`);
			await b.wait(
				`document.querySelector('[data-home-tiles-app="${CODING}"]')?.getAttribute("aria-checked") === "true"`,
			);
			await b.click(`[data-home-tiles-app="${CODING}"]`);
			await b.wait(
				`document.querySelector('[data-home-tiles-app="${CODING}"]').getAttribute("aria-checked") === "false"`,
			);
			await b.wait(`document.querySelector('[data-app-tile="${OUR_TILE}"]') === null`);
			assert.equal(await page.server.errors.length, 0, "the server reported no errors");
			assert.equal(b.errors.length, 0, "the page reported no errors");
		} finally {
			await page.close(context);
			await rm(copy, { recursive: true, force: true });
		}
	},
);
