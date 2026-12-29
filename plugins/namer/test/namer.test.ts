// The namer plugin on a real server: a session started with a stand-in name gets a short title of its first message
// from the session's model, replacing the raw first-message name Pi Roam's sessions plugin gives it.
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	Workspace as WorkspaceContract,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A copy of the plugin's files in a fresh folder (see the schedule plugin's test). */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "namer-plugin-"));
	for (const name of await readdir(ROOT)) {
		if (!/\.(ts|tsx)$/.test(name) && name !== "plugin.json") continue;
		await cp(join(ROOT, name), join(dir, name));
	}
	return dir;
}

/** Waits for `read` to answer a value (not undefined), up to `ms`. */
async function waitFor<T>(read: () => Promise<T | undefined>, ms = 20_000): Promise<T> {
	const end = Date.now() + ms;
	for (;;) {
		const value = await read();
		if (value !== undefined) return value;
		if (Date.now() > end) throw new Error("timed out");
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
}

let copy: string;
let projectDir: string;
let t: TestServer;
let owner: PagePerson;
let pi: WorkspaceId;
beforeEach(async () => {
	copy = await pluginCopy();
	projectDir = await mkdtemp(join(tmpdir(), "namer-project-"));
	t = await testServer({ plugins: [copy, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	pi = await t.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
});
afterEach(async () => {
	try {
		await t?.close(context);
	} finally {
		await rm(copy, { recursive: true, force: true });
		await rm(projectDir, { recursive: true, force: true });
	}
});

it("names a session from its first message with the model's short title", async () => {
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Fix the login bug"] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const { project, session } = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Home", input: { folder: ids.folder(projectDir), model }, by },
			ctx,
		);
		const started = await makeWorkspace(
			things,
			SessionWorkspace,
			{
				workspace: made.workspace,
				name: "New session",
				input: { model, nameFromFirstMessage: true },
				by,
			},
			ctx,
		);
		return { project: made.workspace, session: started.workspace as SessionId };
	}, context);
	assert.ok(project);
	const prompt = "Please fix the login bug in the app.";
	await t.host.root(async (root) => {
		const control = await root.get(SessionControl, { session });
		await control.send(
			{
				text: prompt,
				author: { kind: "person", person: owner.person, name: "Owner" },
				requestId: "first-message",
			},
			root,
		);
	}, context);
	const name = await waitFor(async () => {
		const read = await t.host.root(async (ctx) => {
			const held = await ctx.get(WorkspaceContract, { workspace: session });
			try {
				return held.info.value.name;
			} finally {
				held.release();
			}
		}, context);
		return read === "Fix the login bug" ? read : undefined;
	});
	assert.equal(name, "Fix the login bug");
	assert.notEqual(name, prompt);
});

it("leaves a session that was given its own name alone", async () => {
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Fix the login bug"] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const session = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{
				workspace: pi,
				name: "Weekly report",
				input: { model },
				by: { kind: "person", person: owner.person },
			},
			ctx,
		);
		return made.workspace as SessionId;
	}, context);
	await t.host.root(async (root) => {
		const control = await root.get(SessionControl, { session });
		await control.send(
			{
				text: "Please fix the login bug in the app.",
				author: { kind: "person", person: owner.person, name: "Owner" },
				requestId: "first-message",
			},
			root,
		);
	}, context);
	// Longer than the namer's wait for a first-message name: the session keeps the name it was made with.
	await new Promise((resolve) => setTimeout(resolve, 6_000));
	const name = await t.host.root(async (ctx) => {
		const held = await ctx.get(WorkspaceContract, { workspace: session });
		try {
			return held.info.value.name;
		} finally {
			held.release();
		}
	}, context);
	assert.equal(name, "Weekly report");
});
