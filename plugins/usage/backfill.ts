// Backfilling closed sessions: while a session's worker runs it reports its spend live; a session whose worker
// stopped before this plugin was installed (or before today's row existed) has only its Durable store file left.
// On the plugin's start the server reads each such store read-only and sums the entries whose messages are from
// today, so the sidebar's total covers earlier sessions of the day too. The store is SQLite with Durable's entries
// table; no session worker is started for this.

import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Context, Reference, SessionId } from "@earendil-works/pi-roam/v1";
import type { Costs, DayKey } from "./contract.ts";
import { addUsageCost, zeroCosts } from "./costs.ts";
import { startOfDay } from "./day.ts";
import type { UsageStore } from "./own.server.ts";

/** A session id safe as one folder name below `workers/` (the runner's own rule). */
const SESSION_DIR = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

/** The durable entries table in a session's worker store. */
const ENTRIES_TABLE = "pi.harness.durable:entries";

/**
 * Fills missing rows of `day` from the worker stores of sessions that have no row yet. A session with a row for the
 * day is left alone: its worker either reported it or will report the next change live.
 */
export async function backfillUsage(
	dataDir: string,
	store: Reference<typeof UsageStore>,
	day: DayKey,
	ctx: Context,
): Promise<void> {
	const root = join(dataDir, "workers");
	let names: string[];
	try {
		const entries = await readdir(root, { withFileTypes: true });
		names = entries.filter((entry) => entry.isDirectory() && SESSION_DIR.test(entry.name)).map((entry) => entry.name);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
		throw error;
	}
	const dayStart = startOfDay(day);
	for (const name of names) {
		const session = name as SessionId;
		const current = await store.current({ session, day }, ctx);
		if (current !== null && current.costs.total > 0) continue;
		const costs = await entryCostsToday(join(root, name, "store.sqlite"), dayStart);
		if (costs === null || costs.total <= 0) continue;
		await store.report({ session, day, costs }, ctx);
	}
}

/**
 * The cost of the entries in a worker store whose message timestamps are at or after `dayStart`; `null` when the
 * store is not there, is still empty, or cannot be read (a worker starting or stopping).
 */
export async function entryCostsToday(path: string, dayStart: number): Promise<Costs | null> {
	let database: DatabaseSync | undefined;
	try {
		database = new DatabaseSync(path, { readOnly: true });
		database.exec("PRAGMA busy_timeout = 1000");
		const table = database
			.prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?")
			.get(ENTRIES_TABLE);
		if (table === undefined) return null;
		const total = zeroCosts();
		const rows = database.prepare(`SELECT record FROM "${ENTRIES_TABLE}"`);
		for (const row of rows.iterate() as Iterable<{ readonly record: string }>) {
			const message = parseRecord(row.record);
			if (message === undefined) continue;
			for (const item of message) {
				if (item.timestamp === undefined || item.timestamp < dayStart) continue;
				addUsageCost(total, item.usage);
			}
		}
		return total;
	} catch {
		return null;
	} finally {
		try {
			database?.close();
		} catch {
			// The read-only connection had nothing to flush.
		}
	}
}

type RecordMessage = {
	readonly role?: unknown;
	readonly timestamp?: number;
	readonly usage?: unknown;
};

/** The model messages of an entries row's JSON record, when it parses as one. */
function parseRecord(record: string): readonly RecordMessage[] | undefined {
	try {
		const parsed = JSON.parse(record) as { readonly model?: unknown };
		if (!Array.isArray(parsed.model)) return undefined;
		return parsed.model.filter(
			(item): item is RecordMessage => item !== null && typeof item === "object" && "role" in item,
		);
	} catch {
		return undefined;
	}
}
