// The schedule kind on the server: its state, the timing checks at the make, pausing and resuming; a Viewer reads and
// can't change it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { type KindServer, kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { ScheduleKind } from "../contract.ts";
import { schedulePlugin } from "../plugin.ts";
import scheduleServer from "../server.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let k: KindServer<typeof ScheduleKind>;
beforeEach(async () => {
	k = await kindServer({ name: schedulePlugin.name, root: ROOT, server: scheduleServer }, ScheduleKind, context);
});
afterEach(() => k.close());

it("makes a one-time schedule that runs at its time, and lets a Participant pause it", async () => {
	const ann = await k.person("Ann");
	const at = Date.now() + 15 * 60_000;
	const schedule = await k.thingIn(k.pi, "Lights", {
		prompt: "Turn off the lights.",
		timing: { kind: "once", at },
	});
	await k.role(k.pi, schedule, { kind: "person", person: ann.person }, "participant");
	await k.holding(ann, k.pi, schedule, async (ref, ctx) => {
		await until(ref.nextAt!, (next) => next === at, within("nextAt", ctx));
		assert.equal(ref.prompt!.value, "Turn off the lights.");
		assert.equal(ref.enabled!.value, true);
		assert.equal(ref.lastSession!.value, null);
		const paused = await ref.setEnabled!({ enabled: false }, ctx);
		assert.deepEqual(paused, { enabled: false, nextAt: at });
		await until(ref.enabled!, (on) => on === false, within("paused", ctx));
		const resumed = await ref.setEnabled!({ enabled: true }, ctx);
		assert.deepEqual(resumed, { enabled: true, nextAt: at });
	});
});

it("computes a cron schedule's next time in its zone and recomputes it on resume", async () => {
	const ann = await k.person("Ann");
	const before = Date.now();
	const schedule = await k.thingIn(k.pi, "News", {
		prompt: "Look for news.",
		timing: { kind: "cron", cron: "0 20 * * 1", tz: "Europe/Berlin" },
	});
	await k.role(k.pi, schedule, { kind: "person", person: ann.person }, "participant");
	await k.holding(ann, k.pi, schedule, async (ref, ctx) => {
		const next = await until(ref.nextAt!, (at) => at > before, within("nextAt", ctx));
		assert.ok(next !== null);
		await ref.setEnabled!({ enabled: false }, ctx);
		await until(ref.enabled!, (on) => on === false, within("paused", ctx));
		const resumed = await ref.setEnabled!({ enabled: true }, ctx);
		assert.ok(resumed.nextAt > before);
	});
});

it("lets a Viewer read the schedule, not pause it", async () => {
	const ann = await k.person("Ann");
	const schedule = await k.thingIn(k.pi, "Lights", {
		prompt: "Turn off the lights.",
		timing: { kind: "once", at: Date.now() + 60_000 },
	});
	await k.role(k.pi, schedule, { kind: "person", person: ann.person }, "viewer");
	await k.holding(ann, k.pi, schedule, async (ref, ctx) => {
		assert.equal(ref.setEnabled, undefined);
		assert.equal(ref.runNow, undefined);
		await until(ref.prompt!, (text) => text === "Turn off the lights.", within("prompt", ctx));
	});
});

it("refuses a time in the past and a bad cron expression at the make", async () => {
	await assert.rejects(
		k.thingIn(k.pi, "Past", { prompt: "x", timing: { kind: "once", at: Date.now() - 1000 } }),
		/in the past/,
	);
	await assert.rejects(
		k.thingIn(k.pi, "Bad", { prompt: "x", timing: { kind: "cron", cron: "* * *", tz: "UTC" } }),
		/five fields/,
	);
	await assert.rejects(
		k.thingIn(k.pi, "Zone", { prompt: "x", timing: { kind: "cron", cron: "0 0 * * *", tz: "Mars/Olympus" } }),
		/unknown time zone/,
	);
});
