// The plugin's public shapes and the live "today" object the sidebar holds: today's total spend across every
// session (the server sums the rows its workers reported), owners only.

import { int, nul, num, obj, Server, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { usagePlugin } from "./plugin.ts";

/** A day in the server's local calendar: YYYY-MM-DD. */
export const DayKey = str({ min: 10, max: 10 });
export type DayKey = Static<typeof DayKey>;

/** Dollars spent, by kind: the five amounts of pi-ai's `Usage["cost"]`. */
export const Costs = obj({
	input: num({ min: 0 }),
	output: num({ min: 0 }),
	cacheRead: num({ min: 0 }),
	cacheWrite: num({ min: 0 }),
	total: num({ min: 0 }),
});
export type Costs = Static<typeof Costs>;

/**
 * Today's spend across the whole Pi (see `TodayUsage`): the day asked for, every session's reported costs summed
 * (`costs`) and how many sessions spent today (`sessions`). Live: a worker's report changes it at once. Owners only
 * (`admitOwner`); anyone else is refused.
 */
export const TodayUsage = usagePlugin.remote("today", {
	version: 1,
	params: { day: DayKey },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { costs: Costs, sessions: int({ min: 0 }) },
});

/** A stored row's day and costs, as the worker's feed reads one back. */
export const DayCosts = obj({ day: DayKey, costs: Costs });
export type DayCosts = Static<typeof DayCosts>;

/** A time, in milliseconds since the epoch, for a row's last write. */
export const UpdatedAt = int({ min: 0 });

/** What the OpenRouter MCP box shows: the account's remaining credit in USD. */
export const OpenRouterCreditState = obj({
	remaining: num({ min: 0 }),
	updatedAt: int({ min: 0 }),
});
export type OpenRouterCreditState = Static<typeof OpenRouterCreditState>;

/**
 * The OpenRouter account's remaining credit, read through the configured OpenRouter MCP server: owners only, live.
 * `credit` is null until the first successful read (no MCP server, or not connected yet).
 */
export const OpenRouterCredit = usagePlugin.remote("openrouter-credit", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { credit: union([OpenRouterCreditState, nul()]) },
});
