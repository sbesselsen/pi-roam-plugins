// A schedule firing on a real server: at its time the scheduler makes a fresh session in the schedule's target
// workspace and the fresh session's agent gets the prompt as its first input.
import assert from "node:assert/strict";
import { cp, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { ScheduleKind } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

/** A copy of the plugin's files in a fresh folder (see harness.test.ts). */
async function pluginCopy(): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "schedule-plugin-"));
	for (const name of await readdir(ROOT)) {
		if (!/\.(ts|tsx)$/.test(name) && name !== "plugin.json" && name !== "package.json") continue;
		await cp(join(ROOT, name), join(dir, name));
	}
	return dir;
}

/** Waits for `read` to answer a value (not undefined), up to `ms`. */
async function waitFor<T>(read: () => Promise<T | undefined>, ms = 15_000): Promise<T> {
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
	projectDir = await mkdtemp(join(tmpdir(), "schedule-project-"));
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

it("fires a schedule: a fresh session in the target workspace gets the prompt", async () => {
	const provider = await testModelProvider(t, { workspace: pi, by: owner, script: ["Lights are off."] }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const { project, schedule } = await t.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const made = await makeWorkspace(
			things,
			Project,
			{ workspace: pi, name: "Home", input: { folder: ids.folder(projectDir), model }, by },
			ctx,
		);
		const fired = await makeThing(
			things,
			ScheduleKind,
			{
				workspace: pi,
				name: "Lights",
				input: {
					prompt: "Turn off the lights.",
					timing: { kind: "once", at: Date.now() + 400 },
					target: made.workspace,
				},
				by,
			},
			ctx,
		);
		return { project: made.workspace, schedule: fired.thing };
	}, context);
	assert.ok(schedule);
	// The scheduler fired at its time: a fresh session's worker starts (its folder appears under the server's
	// workers), made below the project, and the fresh session gets the prompt as its first input.
	const session = await waitFor(async () => {
		const names = await readdir(join(t.dataDir, "workers")).catch(() => [] as string[]);
		return names.find((name) => /^[0-9a-f-]{36}$/.test(name)) as SessionId | undefined;
	});
	assert.ok(session);
	// It was made below the schedule's target workspace (the project).
	const parent = await t.host.root(async (ctx) => {
		const held = await ctx.get(Workspace, { workspace: session });
		try {
			return held.info.value.parent;
		} finally {
			held.release();
		}
	}, context);
	assert.equal(parent, project);
	// Its agent got the prompt as its first input.
	const client = await t.client(owner, context);
	await client.root(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const [row] = (await until(things.list, (list) => list.rows.length > 0, within("A's row", ctx))).rows;
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
		const main = (await until(agent.main, (key) => key !== null, within("A's main", ctx)))!;
		const feed = await ctx.get(AgentConversation, { session, conversation: main });
		const read = withTicks(feed, "read")!;
		const found = await waitFor(async () => {
			const { items } = await read.entries({ limit: 20, order: "descending" }, ctx);
			const text = JSON.stringify(items);
			return text.includes("Turn off the lights.") ? true : undefined;
		});
		assert.equal(found, true);
	}, context);
});
