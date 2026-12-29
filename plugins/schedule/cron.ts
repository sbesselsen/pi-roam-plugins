// A small reader for five-field cron expressions ("minute hour day-of-month month day-of-week"), and the next
// time one fires in an IANA time zone. Fields take "*", a number, a range `a-b`, a list `a,b,c` and steps `*/n`
// or `a-b/n`; months take JAN-DEC and weekdays SUN-SAT; 7 is Sunday as well as 0. As in Vixie cron, a day matches
// when both day-of-month and day-of-week are restricted and either does. Wall-clock times that don't exist in the
// zone (the hour a spring-forward skips) are skipped.

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
const DAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;

/** A parsed expression, its fields as sorted values (weekdays 0..6, Sunday 0). */
export type CronSpec = {
	readonly minutes: readonly number[];
	readonly hours: readonly number[];
	readonly days: ReadonlySet<number>;
	readonly months: ReadonlySet<number>;
	readonly weekdays: ReadonlySet<number>;
	readonly domAny: boolean;
	readonly dowAny: boolean;
};

/** Parses `expr`; throws an Error with a readable reason when it is not a valid five-field expression. */
export function parseCron(expr: string): CronSpec {
	const fields = expr.trim().split(/\s+/);
	if (fields.length !== 5)
		throw new Error("a cron expression has five fields: minute hour day-of-month month day-of-week");
	const [minuteText, hourText, dayText, monthText, weekdayText] = fields as [string, string, string, string, string];
	const minutes = parseField(minuteText, 0, 59, undefined, "minute");
	const hours = parseField(hourText, 0, 23, undefined, "hour");
	const days = parseField(dayText, 1, 31, undefined, "day of month");
	const months = parseField(monthText, 1, 12, MONTHS, "month");
	const weekdays = parseField(weekdayText, 0, 7, DAYS, "day of week", (value) => value % 7);
	// A field that is "*" leaves that day rule open (Vixie cron's rule for when both are restricted).
	return {
		minutes,
		hours,
		days: new Set(days),
		months: new Set(months),
		weekdays: new Set(weekdays),
		domAny: dayText.trim() === "*",
		dowAny: weekdayText.trim() === "*",
	};
}

/** One field's values; `map` maps a parsed value (a weekday's 7 to 0). */
function parseField(
	text: string,
	min: number,
	max: number,
	names: readonly string[] | undefined,
	field: string,
	map: (value: number) => number = (value) => value,
): number[] {
	const values = new Set<number>();
	const parseValue = (token: string): number => {
		const upper = token.toUpperCase();
		const named = names?.indexOf(upper) ?? -1;
		if (named >= 0) return min === 1 && names === MONTHS ? named + 1 : named;
		if (!/^\d+$/.test(token)) throw new Error(`${field}: "${token}" is no number${names ? " or name" : ""}`);
		const value = Number(token);
		if (value < min || value > max) throw new Error(`${field}: ${value} is outside ${min}-${max}`);
		return value;
	};
	for (const part of text.split(",")) {
		if (part === "") throw new Error(`${field}: an empty entry`);
		const bits = part.split("/");
		if (bits.length > 2) throw new Error(`${field}: "${part}" has more than one "/"`);
		const range = bits[0] as string;
		const step = bits[1] === undefined ? 1 : Number(bits[1]);
		if (!Number.isInteger(step) || step < 1) throw new Error(`${field}: the step of "${part}" must be 1 or more`);
		let lo: number;
		let hi: number;
		if (range === "*") {
			lo = min;
			hi = max;
		} else if (range.includes("-")) {
			const bounds = range.split("-");
			if (bounds.length !== 2) throw new Error(`${field}: "${range}" is no range`);
			lo = parseValue(bounds[0] as string);
			hi = parseValue(bounds[1] as string);
			if (lo > hi) throw new Error(`${field}: the range "${range}" runs backwards`);
		} else {
			lo = parseValue(range);
			hi = bits[1] === undefined ? lo : max;
		}
		for (let value = lo; value <= hi; value += step) values.add(map(value));
	}
	if (values.size === 0) throw new Error(`${field}: no value`);
	return [...values].sort((a, b) => a - b);
}

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();

/** The formatter for `tz` in the fixed shape `wallAt` and `wallToEpoch` read. */
function formatter(tz: string): Intl.DateTimeFormat {
	let found = FORMATTERS.get(tz);
	if (found === undefined) {
		found = new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
		FORMATTERS.set(tz, found);
	}
	return found;
}

/** Whether `tz` is an IANA time zone this runtime knows. */
export function isTimeZone(tz: string): boolean {
	try {
		formatter(tz);
		return true;
	} catch {
		return false;
	}
}

/** The time zone of the process (the machine running this code). */
export function localTimeZone(): string {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
	} catch {
		return "UTC";
	}
}

type Wall = {
	readonly year: number;
	readonly month: number;
	readonly day: number;
	readonly hour: number;
	readonly minute: number;
	readonly second: number;
};

/** The wall-clock time `tz` shows at `epoch` (milliseconds since the epoch). */
function wallAt(epoch: number, tz: string): Wall {
	const parts = formatter(tz).formatToParts(epoch);
	const value = (type: Intl.DateTimeFormatPartTypes): number =>
		Number(parts.find((part) => part.type === type)?.value ?? "0");
	return {
		year: value("year"),
		month: value("month"),
		day: value("day"),
		hour: value("hour") % 24,
		minute: value("minute"),
		second: value("second"),
	};
}

/** The epoch milliseconds of wall-clock time `wall` in `tz` (may land in a gap: check with `wallAt`). */
function wallToEpoch(
	wall: { year: number; month: number; day: number; hour: number; minute: number },
	tz: string,
): number {
	const guess = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0, 0);
	const at = wallAt(guess, tz);
	const offset = Date.UTC(at.year, at.month - 1, at.day, at.hour, at.minute, at.second, 0) - guess;
	let epoch = guess - offset;
	const after = wallAt(epoch, tz);
	const offset2 = Date.UTC(after.year, after.month - 1, after.day, after.hour, after.minute, after.second, 0) - epoch;
	if (offset2 !== offset) epoch = guess - offset2;
	return epoch;
}

/** Whether a local date (civil numbers `day`, `weekday`) matches `spec`'s day rules. */
function dayMatches(spec: CronSpec, day: number, weekday: number): boolean {
	const dom = spec.days.has(day);
	const dow = spec.weekdays.has(weekday);
	if (spec.domAny && spec.dowAny) return true;
	if (spec.domAny) return dow;
	if (spec.dowAny) return dom;
	return dom || dow;
}

/** How far ahead `nextCronAt` looks for a matching day: eight years, so a 29 February is found. */
const SEARCH_DAYS = 366 * 8;

/**
 * The first time after `from` (epoch milliseconds, never `from` itself) at which `expr` fires in `tz`; `null`
 * when no matching day comes within eight years. Throws for an invalid expression or unknown time zone.
 */
export function nextCronAt(expr: string, tz: string, from: number): number | null {
	const spec = parseCron(expr);
	if (!isTimeZone(tz)) throw new Error(`unknown time zone "${tz}"`);
	const start = wallAt(from, tz);
	let dayMs = Date.UTC(start.year, start.month - 1, start.day);
	const limit = dayMs + SEARCH_DAYS * 86_400_000;
	while (dayMs <= limit) {
		const date = new Date(dayMs);
		const year = date.getUTCFullYear();
		const month = date.getUTCMonth() + 1;
		const day = date.getUTCDate();
		const weekday = date.getUTCDay();
		if (spec.months.has(month) && dayMatches(spec, day, weekday)) {
			for (const hour of spec.hours) {
				for (const minute of spec.minutes) {
					const epoch = wallToEpoch({ year, month, day, hour, minute }, tz);
					if (epoch <= from) continue;
					const back = wallAt(epoch, tz);
					// A wall time that doesn't exist here (the skipped hour of a spring-forward) is no occurrence.
					if (
						back.year !== year ||
						back.month !== month ||
						back.day !== day ||
						back.hour !== hour ||
						back.minute !== minute
					)
						continue;
					return epoch;
				}
			}
		}
		dayMs += 86_400_000;
	}
	return null;
}

/** `epoch` as `YYYY-MM-DD HH:MM` in `tz` (the process's own zone left out). */
export function formatInZone(epoch: number, tz: string = localTimeZone()): string {
	const wall = wallAt(epoch, tz);
	const pad = (value: number, width = 2) => String(value).padStart(width, "0");
	return `${pad(wall.year, 4)}-${pad(wall.month)}-${pad(wall.day)} ${pad(wall.hour)}:${pad(wall.minute)}`;
}
