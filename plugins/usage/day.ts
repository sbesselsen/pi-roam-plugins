// Local calendar days: the day key (YYYY-MM-DD), the start of that day in milliseconds, and the time until the next
// one. A worker, the page and the server share the same machine's clock; the page uses its own zone for display.

import type { DayKey } from "./contract.ts";

/** Pads one calendar field to two digits. */
function two(value: number): string {
	return value < 10 ? `0${value}` : String(value);
}

/** The local day of `at` as YYYY-MM-DD. */
export function dayKey(at: number | Date = Date.now()): DayKey {
	const date = at instanceof Date ? at : new Date(at);
	return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Milliseconds since the epoch at the local start of `day`. */
export function startOfDay(day: DayKey): number {
	const [year, month, date] = day.split("-").map(Number);
	return new Date(year!, (month ?? 1) - 1, date ?? 1).getTime();
}

/** Milliseconds from `now` until the next local midnight (at least one). */
export function msUntilNextDay(now: number = Date.now()): number {
	const date = new Date(now);
	const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
	return Math.max(1, next - now);
}
