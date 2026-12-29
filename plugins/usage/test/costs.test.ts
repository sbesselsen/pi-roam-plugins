// Pure rules: Durable's ledger sums into the five cost amounts; deltas never go below zero; local day keys and the
// start of a day agree with the local calendar.

import assert from "node:assert/strict";
import { it } from "node:test";
import type { Costs } from "../contract.ts";
import { addUsageCost, costsOfLedger, sameCosts, subCosts, sumCosts, zeroCosts } from "../costs.ts";
import { dayKey, msUntilNextDay, startOfDay } from "../day.ts";

const costs = (total: number, input = total): Costs => ({
	input,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	total,
});

it("sums Durable's models and tools buckets by cost, ignoring malformed values", () => {
	const ledger = {
		models: {
			"openai/gpt": { cost: { input: 0.5, output: 0.25, cacheRead: 0.125, cacheWrite: 0.0625, total: 1 } },
			__proto__: { cost: { total: 99 } },
		},
		tools: {
			bash: { cost: { input: 0.25, total: 0.25 } },
			broken: { cost: { total: "nope" } },
		},
	};
	const sum = costsOfLedger(ledger);
	assert.deepEqual(sum, {
		input: 0.75,
		output: 0.25,
		cacheRead: 0.125,
		cacheWrite: 0.0625,
		total: 1.25,
	});
	assert.deepEqual(costsOfLedger(null), zeroCosts());
	assert.deepEqual(costsOfLedger({ models: [] }), zeroCosts());
});

it("subtracts per field without going below zero", () => {
	const before: Costs = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4, total: 10 };
	const after: Costs = { input: 1.5, output: 1, cacheRead: 5, cacheWrite: 4, total: 12 };
	assert.deepEqual(subCosts(after, before), {
		input: 0.5,
		output: 0,
		cacheRead: 2,
		cacheWrite: 0,
		total: 2,
	});
});

it("adds one message usage's cost into the total", () => {
	const total = zeroCosts();
	addUsageCost(total, { cost: { input: 0.1, output: 0.2, total: 0.3 } });
	addUsageCost(total, undefined);
	addUsageCost(total, { noCost: true });
	assert.deepEqual(total, { input: 0.1, output: 0.2, cacheRead: 0, cacheWrite: 0, total: 0.3 });
});

it("sums rows and compares cost shapes", () => {
	const a = costs(0.1, 0.04);
	const b = costs(0.25, 0.15);
	assert.deepEqual(sumCosts([{ costs: a }, { costs: b }]), {
		input: 0.19,
		output: 0,
		cacheRead: 0,
		cacheWrite: 0,
		total: 0.35,
	});
	assert.equal(sameCosts(a, { ...a }), true);
	assert.equal(sameCosts(a, b), false);
});

it("uses the local calendar for day keys, the start of a day and the next midnight", () => {
	const at = new Date(2026, 11, 28, 15, 30, 0, 0);
	assert.equal(dayKey(at), "2026-12-28");
	assert.equal(startOfDay("2026-12-28"), new Date(2026, 11, 28).getTime());
	assert.equal(msUntilNextDay(at.getTime()), new Date(2026, 11, 29).getTime() - at.getTime());
});
