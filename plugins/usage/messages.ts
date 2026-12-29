// The plugin's texts people read: the sidebar rows, Today's popover and the cost as the chat counters write it.

import { formatNumber } from "@earendil-works/pi-roam/v1";
import { usagePlugin } from "./plugin.ts";

const CENTS: Intl.NumberFormatOptions = { style: "currency", currency: "USD" };
const FRACTION: Intl.NumberFormatOptions = { style: "currency", currency: "USD", maximumSignificantDigits: 2 };
const DOLLARS: Intl.NumberFormatOptions = { style: "currency", currency: "USD", maximumFractionDigits: 0 };
const KILODOLLARS: Intl.NumberFormatOptions = {
	style: "currency",
	currency: "USD",
	notation: "compact",
	maximumFractionDigits: 1,
};

/** A thin space between the currency sign and the number: "$\u200912.40". */
function symbolSpace(text: string): string {
	return text.replace("$", "$\u2009");
}

/** An amount as exact as it is worth reading: "$\u200912.40", "$\u20090.031", "$\u20090.00". */
function exactDollars(amount: number): string {
	return symbolSpace(formatNumber(amount, amount === 0 || amount >= 1 ? CENTS : FRACTION));
}

/** The plugin's texts, by key. */
export const messages = usagePlugin.messages({
	en: {
		railTitle: "Usage",
		today: "Today",
		/** The row's accessible name: what it is and its exact amount. */
		todayName: (amount: number) => `Today's cost: ${exactDollars(amount)}`,
		todayTitle: "Today's cost",
		costLessThan: (amount: number) => symbolSpace(`<${formatNumber(amount, CENTS)}`),
		costCents: (amount: number) => symbolSpace(formatNumber(amount, CENTS)),
		costDollars: (amount: number) => symbolSpace(formatNumber(amount, DOLLARS)),
		costCompact: (amount: number) => symbolSpace(formatNumber(amount, KILODOLLARS)),
		money: (amount: number) => exactDollars(amount),
		input: "Input",
		output: "Output",
		cacheRead: "Cache reads",
		cacheWrite: "Cache writes",
		sessions: (count: number) => (count === 1 ? "1 session" : `${formatNumber(count)} sessions`),
		loading: "–",
		credit: "Credit",
	},
	de: {
		railTitle: "Nutzung",
		today: "Heute",
		todayName: (amount: number) => `Kosten heute: ${exactDollars(amount)}`,
		todayTitle: "Kosten heute",
		costLessThan: (amount: number) => symbolSpace(`<${formatNumber(amount, CENTS)}`),
		costCents: (amount: number) => symbolSpace(formatNumber(amount, CENTS)),
		costDollars: (amount: number) => symbolSpace(formatNumber(amount, DOLLARS)),
		costCompact: (amount: number) => symbolSpace(formatNumber(amount, KILODOLLARS)),
		money: (amount: number) => exactDollars(amount),
		input: "Eingabe",
		output: "Ausgabe",
		cacheRead: "Cache-Lesen",
		cacheWrite: "Cache-Schreiben",
		sessions: (count: number) => (count === 1 ? "1 Sitzung" : `${formatNumber(count)} Sitzungen`),
		loading: "–",
		credit: "Guthaben",
	},
});

/** The sidebar's short cost: as the chat's cost figure writes it. */
export function costFigure(t: ReturnType<typeof messages.in>, amount: number): string {
	if (amount > 0 && amount < 0.01) return t("costLessThan", 0.01);
	if (amount < 99.995) return t("costCents", amount);
	if (amount < 1_000) return t("costDollars", amount);
	return t("costCompact", amount);
}
