// The agents' tools on a real worker: make (one-time and cron) and set-enabled from a script.
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/**
 * A copy of the plugin's files in a fresh folder: a test server builds a plugin under a root of its own. The copy
 * lies outside the plugin's node_modules, where Pi Roam's package (the test's own copy) can be copied from as the
 * tests build a plugin on a machine whose package sits in the plugin's own node_modules.
 */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "schedule-plugin-"));
	for (const name of await readdir(ROOT)) {
		if (!/\.(ts|tsx)$/.test(name) && name !== "plugin.json" && name !== "package.json") continue;
		await cp(join(ROOT, name), join(dir, name));
	}
	return dir;
}

let copy: string;
let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	copy = await pluginCopy();
	t = await testServer({ plugins: [copy, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [copy] }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		try {
			await t?.close(context);
		} finally {
			await rm(copy, { recursive: true, force: true });
		}
	}
});

function lastResult(): Record<string, unknown> {
	const text = h.results()[0]!.text;
	return JSON.parse(text.slice(text.indexOf("{")));
}

it("makes a one-time schedule from a script and pauses it", async () => {
	h.respond([
		fauxAssistantMessage(
			[
				fauxToolCall("codemode", {
					code:
						'const made = await tools.sbesselsen__schedule__schedule__make({ name: "Lights", prompt: "Turn off the lights.", in: 15 }); ' +
						"const paused = await tools.sbesselsen__schedule__schedule__set_enabled({ schedule: made.schedule, enabled: false }); " +
						"return { ...made, paused };",
				}),
			],
			{ stopReason: "toolUse" },
		),
		fauxAssistantMessage([fauxText("Scheduled.")]),
	]);
	assert.equal((await h.ask("In 15 minutes turn off the lights.", context)).status, "done");
	const result = lastResult();
	assert.equal((result.paused as { enabled: boolean }).enabled, false);
	assert.ok(Number(result.nextAt) > Date.now());
	assert.ok(Number(result.nextAt) <= Date.now() + 16 * 60_000);
});

it("makes a repeating schedule from a cron expression in a time zone", async () => {
	h.respond([
		fauxAssistantMessage(
			[
				fauxToolCall("codemode", {
					code: 'return await tools.sbesselsen__schedule__schedule__make({ name: "News", prompt: "Look for security news.", cron: "0 20 * * 1", tz: "Europe/Berlin" });',
				}),
			],
			{ stopReason: "toolUse" },
		),
		fauxAssistantMessage([fauxText("Every Monday.")]),
	]);
	assert.equal((await h.ask("Every Monday at 20:00, look for news.", context)).status, "done");
	const result = lastResult();
	assert.ok(typeof result.schedule === "string");
	assert.ok(Number(result.nextAt) > Date.now());
});
