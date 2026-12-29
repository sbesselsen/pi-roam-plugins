// The Catppuccin plugin in a real page on a real server: the page starts in Mocha (the preference's default, the
// darkest flavour) with the stylesheet's colours on :root, and picking Latte in the person's own settings repaints the
// page light at once. Needs Chrome or Chromium and PI_ROAM_BROWSER_TESTS=1 (CHROMIUM_BIN names one it doesn't find by
// itself).

import assert from "node:assert/strict";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, DESKTOP, openPage, owner } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A copy of the plugin's folder (its themes included) in a fresh folder. */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "catppuccin-plugin-"));
	await cp(ROOT, dir, { recursive: true });
	return dir;
}

/** What the page's root says of its colour: the token's computed value and the scheme. */
const ROOT_COLOUR = `getComputedStyle(document.documentElement).getPropertyValue("--semantic-color-background-canvas").trim()`;

it(
	"draws the page in Mocha at first and switches to Latte from the settings",
	{ skip: BROWSER_SKIP === false ? false : BROWSER_SKIP },
	async () => {
		const copy = await pluginCopy();
		const page = await openPage({ plugins: [copy], as: owner, viewport: DESKTOP }, context);
		const b = page.browser;
		try {
			await page.open("/");
			await b.wait(`document.documentElement.dataset.catppuccin === "mocha"`);
			assert.equal(await b.evaluate(ROOT_COLOUR), "#1e1e2e", "the canvas is Mocha's base");
			assert.equal(await b.evaluate(`document.documentElement.dataset.colorScheme`), "dark", "Mocha is dark");
			assert.equal(
				await b.evaluate(
					`document.querySelector('meta[name="theme-color"][data-catppuccin-theme-color]')?.content`,
				),
				"#1e1e2e",
				"the browser's bar takes Mocha's base",
			);

			// The flavour's row in the person's own settings, under Appearance: open it and pick Latte.
			await page.open("/?modal=pi.chrome.me/preferences");
			await b.wait(`document.querySelector("[data-catppuccin-flavour]") !== null`);
			await b.click("[data-catppuccin-flavour]");
			await b.wait(`document.querySelector('[data-pick-option="latte"]') !== null`);
			await b.click('[data-pick-option="latte"]');
			await b.wait(`document.documentElement.dataset.catppuccin === "latte"`);
			assert.equal(await b.evaluate(ROOT_COLOUR), "#eff1f5", "the canvas is Latte's base");
			assert.equal(await b.evaluate(`document.documentElement.dataset.colorScheme`), "light", "Latte is light");
			assert.equal(
				await b.evaluate(`localStorage.getItem("sbesselsen.catppuccin.remembered-flavour")`),
				"latte",
				"this browser remembers Latte for its next start",
			);
			assert.equal(await page.server.errors.length, 0, "the server reported no errors");
			assert.equal(b.errors.length, 0, "the page reported no errors");
		} finally {
			await page.close(context);
			await rm(copy, { recursive: true, force: true });
		}
	},
);
