// The worker facet: while a session's worker runs it follows Durable's committed usage ledger, keeps the session's
// spend for the current local day, and reports it to the server through `UsageFeed`. On start (or a new day) it
// builds the day's total from the session's stored row and its entries' message timestamps, then adds every later
// ledger change as a delta. The server sums all sessions' rows for the sidebar's live counter.

import { setTimeout as delay } from "node:timers/promises";
import {
	awaitWithContext,
	type Context,
	contribute,
	defineFacet,
	type Reference,
	type RegistryValue,
	reportError,
	withCancel,
} from "@earendil-works/pi-roam/v1";
import type { ConversationId, Cursor } from "@earendil-works/pi-roam/v1/worker";
import { UsageDoc, WorkerBusy, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import type { Costs, DayKey } from "./contract.ts";
import { addCosts, addUsageCost, cloneCosts, costsOfLedger, sameCosts, subCosts, zeroCosts } from "./costs.ts";
import { dayKey, msUntilNextDay, startOfDay } from "./day.ts";
import { UsageFeed } from "./own.ts";
import { usagePlugin } from "./plugin.ts";

/** How many descending pages of one conversation the start-of-day scan reads at most. */
const MAX_ENTRY_PAGES = 100;
/** Entries per page of that scan. */
const ENTRY_PAGE = 100;
/** Conversations per page of the scan. */
const CONVERSATION_PAGE = 100;
/** A failed send or read waits this long before trying again. */
const RETRY_MS = 1_000;

export default defineFacet((host) => {
	contribute(host, usagePlugin.id("reporter"), (self) => {
		const runtime = self.registry(WorkerRuntime);
		const harnesses = self.registry(SessionHarness);
		const busy = self.writable(0);
		self.contribute(WorkerBusy, busy);
		self.onLive(async (ctx) => {
			// Reporting is not a dependency of the session's work: a missing feed waits without failing the worker.
			const feed = runtime.value.host.hold(UsageFeed, {}, ctx);
			try {
				await follow(feed, harnesses, (count) => busy.set(count), ctx);
			} finally {
				feed.release();
			}
		});
	});
});

async function follow(
	feed: Reference<typeof UsageFeed>,
	harnesses: RegistryValue<OpenHarness | undefined>,
	busy: (count: number) => void,
	context: Context,
): Promise<void> {
	const reporter = new Reporter(feed, busy);
	const stops: (() => Promise<unknown>)[] = [];
	try {
		const opened = await harnesses.watch(context);
		stops.push(() => opened.stop());
		opened.start(async () => reporter.attach(harnesses.value));
		reporter.attach(harnesses.value);
		const connected = await feed.state.watch(context);
		stops.push(() => connected.stop());
		connected.start(async (call) => {
			if (call.kind === "value") reporter.wake();
		});
		await reporter.run(harnesses, context);
	} catch (error) {
		if (!context.abortSignal?.aborted) throw error;
	} finally {
		reporter.close();
		await Promise.all(stops.map((stop) => stop()));
	}
}

/** One session's daily spend, reported live to the server. */
class Reporter {
	readonly #feed: Reference<typeof UsageFeed>;
	readonly #busy: (count: number) => void;
	#harness: OpenHarness | undefined;
	#observer: { detach(): void } | undefined;
	#wake = Promise.withResolvers<void>();
	/** The local day `#costs` is for. */
	#day: DayKey = dayKey();
	/** The session's spend today, as last accounted. */
	#costs: Costs = zeroCosts();
	/** The ledger cost last accounted per conversation (after `#initialize`, its snapshot). */
	#basis = new Map<ConversationId, Costs>();
	/** The newest ledger cost seen per conversation, from commit changes. */
	#ledger = new Map<ConversationId, Costs>();
	/** What the server last stored for this session (undefined: nothing sent yet). */
	#sent: { readonly day: DayKey; readonly costs: Costs } | undefined;
	#needInit = true;

	constructor(feed: Reference<typeof UsageFeed>, busy: (count: number) => void) {
		this.#feed = feed;
		this.#busy = busy;
	}

	wake(): void {
		this.#wake.resolve();
	}

	/** Follows the open harness `harness` (a reload's new one: everything again; none: nothing). */
	attach(harness: OpenHarness | undefined): void {
		if (harness === this.#harness) return;
		this.#observer?.detach();
		this.#observer = undefined;
		this.#harness = harness;
		this.#day = dayKey();
		this.#costs = zeroCosts();
		this.#basis.clear();
		this.#ledger.clear();
		this.#sent = undefined;
		this.#needInit = true;
		if (harness !== undefined) {
			this.#observer = harness.durable.observeCommits({
				advance: ({ changes }) => this.#onChanges(changes),
				end: () => this.wake(),
			});
		}
		this.wake();
	}

	close(): void {
		this.#observer?.detach();
		this.#observer = undefined;
		this.#harness = undefined;
	}

	async run(harnesses: RegistryValue<OpenHarness | undefined>, context: Context): Promise<void> {
		let next: "wait" | "retry" = "wait";
		while (!context.abortSignal?.aborted) {
			await this.#wait(next, context);
			next = "wait";
			const open = harnesses.value;
			if (open === undefined || open.closing) continue;
			if (this.#harness !== open) this.attach(open);
			const today = dayKey();
			if (today !== this.#day) {
				this.#day = today;
				this.#costs = zeroCosts();
				this.#needInit = true;
			}
			// A worker without a live line to the server waits for `connected` to wake it.
			if (this.#feed.state.value.kind !== "live") continue;
			try {
				if (this.#needInit) {
					this.#busy(1);
					try {
						await this.#initialize(open, context);
					} finally {
						this.#busy(0);
					}
				}
				this.#applyLedger();
				if (this.#needsSend()) await this.#send(context);
			} catch (error) {
				if (context.abortSignal?.aborted) return;
				reportError("usage: reporting failed", error, context);
				next = "retry";
			}
		}
	}

	async #wait(next: "wait" | "retry", context: Context): Promise<void> {
		const current = this.#wake;
		const timer = withCancel(context);
		try {
			const wait = next === "retry" ? RETRY_MS : msUntilNextDay();
			await Promise.race([
				awaitWithContext(current.promise, context),
				delay(wait, next, { signal: timer.context.abortSignal }),
			]);
		} finally {
			timer.cancel();
			this.#wake = Promise.withResolvers();
		}
	}

	/** Buffers a usage-ledger change (records only; the loop accounts for it). */
	#onChanges(changes: readonly { readonly type: string }[] | readonly unknown[]): void {
		for (const raw of changes) {
			const change = raw as {
				readonly type?: string;
				readonly kind?: string;
				readonly record?: { readonly kind?: string };
				readonly conversationId?: ConversationId;
				readonly value?: unknown;
			};
			if (
				change.type === "document" &&
				change.kind === "change" &&
				change.record?.kind === UsageDoc.definition.kind &&
				change.conversationId !== undefined
			) {
				this.#ledger.set(change.conversationId, costsOfLedger(change.value));
				this.wake();
			}
		}
	}

	/**
	 * Builds today's base at one committed point: the stored row for the day (what an earlier worker reported), and
	 * the entry costs whose message timestamps are today; the ledger snapshot of the same point is the basis for
	 * later deltas. A commit after it is counted as the difference from that basis.
	 */
	async #initialize(open: OpenHarness, context: Context): Promise<void> {
		const day = this.#day;
		const stored = await this.#feed.current({ day }, context);
		const dayStart = startOfDay(day);
		const fresh = await open.durable.commit(async (tx) => {
			const records = [];
			let cursor: Cursor | undefined;
			do {
				const page = await tx.scanConversations({}, CONVERSATION_PAGE, cursor);
				records.push(...page.items);
				cursor = page.next;
			} while (cursor !== undefined);
			const basis = new Map<ConversationId, Costs>();
			const entriesToday = zeroCosts();
			for (const record of records) {
				const ledger = await tx.doc(UsageDoc, record.id);
				basis.set(record.id, costsOfLedger(ledger));
				let entryCursor: Cursor | undefined;
				for (let page = 0; page < MAX_ENTRY_PAGES; page++) {
					const read = await tx.scanEntries(
						{ conversationId: record.id, order: "descending" },
						ENTRY_PAGE,
						entryCursor,
					);
					let oldest = Number.POSITIVE_INFINITY;
					for (const entry of read.items) {
						// A fork's window holds its parent's entries too: only this conversation's own count.
						if (entry.conversationId !== record.id) continue;
						const message = entry.model?.[0];
						const at = messageTime(message);
						if (at !== undefined && at < oldest) oldest = at;
						if (at !== undefined && at >= dayStart) addUsageCost(entriesToday, messageUsage(message));
					}
					if (oldest < dayStart || read.next === undefined) break;
					entryCursor = read.next;
				}
			}
			return { basis, entriesToday };
		}, context);
		const storedCosts = stored !== null && stored.day === day ? stored.costs : zeroCosts();
		const base = storedCosts.total >= fresh.entriesToday.total ? storedCosts : fresh.entriesToday;
		this.#basis = fresh.basis;
		this.#costs = cloneCosts(base);
		this.#needInit = false;
	}

	/** Adds every ledger growth since the basis into today's costs. */
	#applyLedger(): void {
		for (const [conversation, now] of this.#ledger) {
			const before = this.#basis.get(conversation) ?? zeroCosts();
			const delta = subCosts(now, before);
			if (delta.input > 0 || delta.output > 0 || delta.cacheRead > 0 || delta.cacheWrite > 0 || delta.total > 0) {
				addCosts(this.#costs, delta);
				this.#basis.set(conversation, now);
			}
		}
	}

	#needsSend(): boolean {
		return this.#sent === undefined || this.#sent.day !== this.#day || !sameCosts(this.#sent.costs, this.#costs);
	}

	async #send(context: Context): Promise<void> {
		this.#busy(1);
		try {
			await this.#feed.report({ day: this.#day, costs: this.#costs }, context);
			this.#sent = { day: this.#day, costs: cloneCosts(this.#costs) };
		} finally {
			this.#busy(0);
		}
	}
}

/** A message's timestamp (Unix milliseconds), when it has one. */
function messageTime(message: unknown): number | undefined {
	if (message === null || typeof message !== "object") return undefined;
	const timestamp = (message as { readonly timestamp?: unknown }).timestamp;
	return typeof timestamp === "number" && Number.isFinite(timestamp) ? timestamp : undefined;
}

/** A message's usage (an assistant answer's or a tool result's), when it has one. */
function messageUsage(message: unknown): unknown {
	if (message === null || typeof message !== "object") return undefined;
	const role = (message as { readonly role?: unknown }).role;
	if (role !== "assistant" && role !== "toolResult") return undefined;
	return (message as { readonly usage?: unknown }).usage;
}
