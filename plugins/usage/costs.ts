// Arithmetic over the five-dollar cost shape and Durable's usage ledger: pure, shared by the worker and the server.

import type { Costs } from "./contract.ts";

/** Every field zero. */
export function zeroCosts(): Costs {
	return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 };
}

/** A copy of `costs` (plain numbers only). */
export function cloneCosts(costs: Costs): Costs {
	return {
		input: costs.input,
		output: costs.output,
		cacheRead: costs.cacheRead,
		cacheWrite: costs.cacheWrite,
		total: costs.total,
	};
}

/** A finite non-negative number, else zero. */
function amount(value: unknown): number {
	return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Adds one cost shape into `total`, field by field. */
export function addCosts(total: Costs, costs: Partial<Record<keyof Costs, unknown>>): void {
	total.input += amount(costs.input);
	total.output += amount(costs.output);
	total.cacheRead += amount(costs.cacheRead);
	total.cacheWrite += amount(costs.cacheWrite);
	total.total += amount(costs.total);
}

/** Sum of `rows`' costs. */
export function sumCosts(rows: readonly { readonly costs: Costs }[]): Costs {
	const total = zeroCosts();
	for (const row of rows) addCosts(total, row.costs);
	return total;
}

/** `a` minus `b` per field, never below zero (the ledger only grows). */
export function subCosts(a: Costs, b: Costs): Costs {
	return {
		input: Math.max(0, a.input - b.input),
		output: Math.max(0, a.output - b.output),
		cacheRead: Math.max(0, a.cacheRead - b.cacheRead),
		cacheWrite: Math.max(0, a.cacheWrite - b.cacheWrite),
		total: Math.max(0, a.total - b.total),
	};
}

/** Whether two cost shapes have the same five amounts. */
export function sameCosts(a: Costs | undefined, b: Costs | undefined): boolean {
	if (a === undefined || b === undefined) return a === b;
	return (
		a.input === b.input &&
		a.output === b.output &&
		a.cacheRead === b.cacheRead &&
		a.cacheWrite === b.cacheWrite &&
		a.total === b.total
	);
}

/** One `pi.usage` bucket's value: a usage with a cost. */
type Costed = { readonly cost?: Partial<Record<keyof Costs, unknown>> };

/** Durable's usage ledger (`UsageState`): models and tools by key. Only the cost-bearing shape is read here. */
type Ledger = {
	readonly models?: Readonly<Record<string, Costed>>;
	readonly tools?: Readonly<Record<string, Costed>>;
};

/** The cost sum of Durable's usage ledger, models' and tools' buckets together. */
export function costsOfLedger(value: unknown): Costs {
	const total = zeroCosts();
	if (value === null || typeof value !== "object") return total;
	const ledger = value as Ledger;
	for (const bucket of [ledger.models, ledger.tools]) {
		if (bucket === null || typeof bucket !== "object") continue;
		for (const key of Object.keys(bucket)) {
			const entry = bucket[key];
			if (entry !== null && typeof entry === "object" && entry.cost !== undefined) addCosts(total, entry.cost);
		}
	}
	return total;
}

/** Adds one message usage's cost into `total`. */
export function addUsageCost(total: Costs, usage: unknown): void {
	if (usage === null || typeof usage !== "object") return;
	const cost = (usage as Costed).cost;
	if (cost !== null && typeof cost === "object") addCosts(total, cost);
}
