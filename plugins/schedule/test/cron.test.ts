// The cron reader: fields, names, steps, the next time in a zone, DST gaps and day rules.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatInZone, isTimeZone, nextCronAt, parseCron } from "../cron.ts";

describe("cron", () => {
	it("parses fields, ranges, lists, steps and names", () => {
		const spec = parseCron("*/15 9-17 * JAN-MAR MON-FRI");
		assert.deepEqual(spec.minutes, [0, 15, 30, 45]);
		assert.deepEqual(spec.hours, [9, 10, 11, 12, 13, 14, 15, 16, 17]);
		assert.equal(spec.domAny, true);
		assert.deepEqual(
			[...spec.months].sort((a, b) => a - b),
			[1, 2, 3],
		);
		assert.deepEqual(
			[...spec.weekdays].sort((a, b) => a - b),
			[1, 2, 3, 4, 5],
		);
	});
	it("reads 7 as Sunday as well as 0", () => {
		assert.equal(parseCron("0 0 * * 7").weekdays.has(0), true);
		assert.equal(parseCron("0 0 * * 0").weekdays.has(0), true);
	});
	it("refuses what is not five valid fields", () => {
		assert.throws(() => parseCron("* * *"), /five fields/);
		assert.throws(() => parseCron("61 * * * *"), /outside 0-59/);
		assert.throws(() => parseCron("* * 32 * *"), /outside 1-31/);
		assert.throws(() => parseCron("* * * * 8"), /outside 0-7/);
		assert.throws(() => parseCron("*/0 * * * *"), /step/);
	});
	it("finds the next Monday 20:00 in a zone, never the time it starts from", () => {
		const now = Date.parse("2026-01-05T12:00:00Z"); // a Monday in Berlin
		const next = nextCronAt("0 20 * * 1", "Europe/Berlin", now);
		assert.equal(next, Date.parse("2026-01-05T19:00:00Z"));
		assert.equal(nextCronAt("0 20 * * 1", "Europe/Berlin", next!), Date.parse("2026-01-12T19:00:00Z"));
		assert.equal(formatInZone(next!, "Europe/Berlin"), "2026-01-05 20:00");
	});
	it("finds the next quarter hour", () => {
		assert.equal(
			nextCronAt("*/15 * * * *", "UTC", Date.parse("2026-01-05T12:07:30Z")),
			Date.parse("2026-01-05T12:15:00Z"),
		);
		assert.equal(
			nextCronAt("*/15 * * * *", "UTC", Date.parse("2026-01-05T12:15:00Z")),
			Date.parse("2026-01-05T12:30:00Z"),
		);
	});
	it("skips a wall-clock time the zone skips (spring forward)", () => {
		const from = Date.parse("2026-03-28T12:00:00Z"); // Berlin: DST starts 29 March
		const next = nextCronAt("30 2 * * *", "Europe/Berlin", from);
		assert.equal(next, Date.parse("2026-03-30T00:30:00Z")); // 02:30 CEST on 30 March
		assert.equal(formatInZone(next!, "Europe/Berlin"), "2026-03-30 02:30");
	});
	it("finds a 29 February", () => {
		assert.equal(
			nextCronAt("0 0 29 2 *", "UTC", Date.parse("2026-01-05T00:00:00Z")),
			Date.parse("2028-02-29T00:00:00Z"),
		);
	});
	it("matches either day rule when both day-of-month and day-of-week are restricted", () => {
		// The 1st of a month or a Monday: 2026-01-05 is a Monday.
		const next = nextCronAt("0 0 1 * 1", "UTC", Date.parse("2026-01-02T12:00:00Z"));
		assert.equal(next, Date.parse("2026-01-05T00:00:00Z"));
	});
	it("knows its time zones", () => {
		assert.equal(isTimeZone("Europe/Berlin"), true);
		assert.equal(isTimeZone("Mars/Olympus"), false);
		assert.throws(() => nextCronAt("0 0 * * *", "Mars/Olympus", 0), /unknown time zone/);
	});
});
