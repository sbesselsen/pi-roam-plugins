// The agent's progress tool through a real worker on a test server: it replaces the session's list, assigns stable
// numbers to new actions, keeps existing numbers, and the prompt tells the model to use it.

import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { PROGRESS_UPDATE, ProgressToolsKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let t: TestServer;
let h: TestHarness;
beforeEach(async () => {
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	h = await testHarness(t, { plugins: [ROOT] }, context);
});
afterEach(async () => {
	try {
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

it("tells the model to use the progress tool and stores numbered actions", async () => {
	h.respond([
		fauxAssistantMessage(
			[
				fauxToolCall("codemode", {
					code:
						"const first = await tools." +
						PROGRESS_UPDATE +
						"({ actions: [{ text: 'Look around', status: 'considering' }, { text: 'Change code', status: 'planned' }] });" +
						"const second = await tools." +
						PROGRESS_UPDATE +
						"({ actions: [{ number: first.actions[0].number, text: 'Look around', status: 'done', note: 'Two files.' }, { number: first.actions[1].number, text: 'Change code', status: 'in_progress' }, { text: 'Run tests', status: 'planned' }] });" +
						"return { first, second };",
				}),
			],
			{ stopReason: "toolUse" },
		),
		fauxAssistantMessage([fauxText("Tracking it.")]),
	]);
	assert.equal((await h.ask("Do the task; keep your progress visible.", context)).status, "done");
	assert.match(h.sections().get("progress") ?? "", /progress widget beside the chat/i);
	const result = h.results()[0];
	assert.ok(result !== undefined && !result.isError, "the script ran");
	const parsed = JSON.parse(result.text.slice(result.text.indexOf("{")));
	assert.deepEqual(
		parsed.first.actions.map((a: { number: number }) => a.number),
		[1, 2],
	);
	assert.deepEqual(
		parsed.second.actions.map((a: { number: number; status: string; note: string }) => [a.number, a.status, a.note]),
		[
			[1, "done", "Two files."],
			[2, "in_progress", ""],
			[3, "planned", ""],
		],
	);
});

it("stops telling the model to use the progress tool when a session turns it off", async () => {
	const store = await thingsStore(t.host, context);
	await store.make(
		{
			workspace: h.workspace,
			kind: ProgressToolsKind.name,
			name: "Progress",
			input: { disabled: ["update"] },
			by: { kind: "system", as: "owner" },
		},
		context,
	);
	h.respond([fauxAssistantMessage([fauxText("Still here.")])]);
	assert.equal((await h.ask("Are you still tracking progress?", context)).status, "done");
	assert.equal(h.sections().has("progress"), false, "no progress instructions while switched off here");
});
