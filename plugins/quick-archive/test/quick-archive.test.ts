// The quick archive plugin in a real page on a real server: a session row's archive icon archives that session in
// one click, and a project row has none. The plugin is copied to a fresh folder without node_modules, as a test loads
// plugins (testing.md). Needs Chrome or Chromium (CHROMIUM_BIN names one it doesn't find by itself).
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { BROWSER_SKIP, DESKTOP, openPage, owner, thingsStore } from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BY = { kind: "manual" as const };

/** A copy of the plugin's files in a fresh folder, without node_modules. */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "quick-archive-plugin-"));
	for (const name of await readdir(ROOT)) {
		if (!/\.(ts|tsx|css)$/.test(name) && name !== "plugin.json" && name !== "package.json") continue;
		await cp(join(ROOT, name), join(dir, name));
	}
	return dir;
}

it(
	"archives a session from its sidebar row and leaves projects alone",
	{ skip: BROWSER_SKIP === false ? false : BROWSER_SKIP },
	async () => {
		const copy = await pluginCopy();
		const page = await openPage({ plugins: [copy], as: owner, viewport: DESKTOP }, context);
		try {
			const store = await thingsStore(page.server.host, context);
			const project = await store.makeWorkspace(
				{ kind: Project.name, workspace: store.pi, name: "Project", input: { folder: "/tmp" }, by: BY },
				context,
			);
			const session = await store.makeWorkspace(
				{ kind: SessionWorkspace.name, workspace: store.pi, name: "Session", input: {}, by: BY },
				context,
			);
			await page.open("/?app=pi.coding.app");
			await page.browser.wait(
				`document.querySelector('[data-quick-archive-row="${session}"]') !== null && document.querySelector('[data-coding-row="${project}"]') !== null`,
			);
			assert.equal(
				await page.browser.evaluate(`document.querySelector('[data-quick-archive-row="${project}"]') === null`),
				true,
				"a project row has no archive icon",
			);

			// Hover the row so its hover actions are shown, then click its archive icon: the session is archived.
			const box = await page.browser.box(`[data-quick-archive-row="${session}"]`);
			await page.browser.call("Input.dispatchMouseEvent", {
				type: "mouseMoved",
				x: box.x + box.width / 2,
				y: box.y + box.height / 2,
			});
			await page.browser.click(`[data-quick-archive-row="${session}"]`);
			await page.browser.wait(`document.querySelector('[data-quick-archive-row="${session}"]') === null`);
			assert.ok(((await store.workspace(session, context))?.archivedAt ?? 0) > 0, "the session is archived");
			assert.equal(await page.server.errors.length, 0, "the server reported no errors");
			assert.equal(page.browser.errors.length, 0, "the page reported no errors");
		} finally {
			await page.close(context);
			await rm(copy, { recursive: true, force: true });
		}
	},
);
