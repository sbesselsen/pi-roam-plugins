// The closed-session backfill's read of a worker store: only entries whose message timestamp is today, and only their
// assistant/tool usage, summed; a missing file or table answers null.

import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, it } from "node:test";
import { entryCostsToday } from "../backfill.ts";
import { dayKey, startOfDay } from "../day.ts";

const made: string[] = [];
afterEach(async () => {
	for (const dir of made.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function storeWith(records: readonly string[]): Promise<{ path: string; dayStart: number }> {
	const dir = await mkdtemp(join(tmpdir(), "usage-backfill-"));
	made.push(dir);
	const path = join(dir, "store.sqlite");
	const db = new DatabaseSync(path);
	db.exec(`CREATE TABLE "pi.harness.durable:entries" ("record" TEXT NOT NULL)`);
	const insert = db.prepare(`INSERT INTO "pi.harness.durable:entries" ("record") VALUES (?)`);
	for (const record of records) insert.run(record);
	db.close();
	return { path, dayStart: startOfDay(dayKey()) };
}

it("sums today's assistant and tool usage in a worker store", async () => {
	const now = Date.now();
	const dayStart = startOfDay(dayKey(now));
	const { path } = await storeWith([
		JSON.stringify({
			model: [
				{
					role: "assistant",
					timestamp: now,
					usage: { cost: { input: 0.1, output: 0.2, cacheRead: 0.02, cacheWrite: 0, total: 0.32 } },
				},
			],
		}),
		JSON.stringify({
			model: [
				{
					role: "toolResult",
					timestamp: now,
					usage: { cost: { input: 0.01, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.01 } },
				},
			],
		}),
		JSON.stringify({
			model: [
				{
					role: "assistant",
					timestamp: dayStart - 1,
					usage: { cost: { input: 10, output: 10, cacheRead: 10, cacheWrite: 10, total: 40 } },
				},
			],
		}),
		JSON.stringify({ model: [{ role: "user", timestamp: now }] }),
		"not json",
	]);
	const total = await entryCostsToday(path, dayStart);
	assert.deepEqual(total, { input: 0.11, output: 0.2, cacheRead: 0.02, cacheWrite: 0, total: 0.33 });
});

it("answers null for a missing file or a store without Durable's entries table", async () => {
	const dir = await mkdtemp(join(tmpdir(), "usage-backfill-"));
	made.push(dir);
	assert.equal(await entryCostsToday(join(dir, "missing.sqlite"), Date.now()), null);
	const path = join(dir, "empty.sqlite");
	const db = new DatabaseSync(path);
	db.exec("CREATE TABLE other (x)");
	db.close();
	assert.equal(await entryCostsToday(path, Date.now()), null);
});
