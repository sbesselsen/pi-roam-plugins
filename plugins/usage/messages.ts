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

/** An amount as exact as it is worth reading: "$12.40", "$0.031", "$0.00". */
function exactDollars(amount: number): string {
	return formatNumber(amount, amount === 0 || amount >= 1 ? CENTS : FRACTION);
}

/** The plugin's texts, by key. */
export const messages = usagePlugin.messages({
	en: {
		today: "Today",
		/** The row's accessible name: what it is and its exact amount. */
		todayName: (amount: number) => `Today's cost: ${exactDollars(amount)}`,
		todayTitle: "Today's cost",
		costLessThan: (amount: number) => `<${formatNumber(amount, CENTS)}`,
		costCents: (amount: number) => formatNumber(amount, CENTS),
		costDollars: (amount: number) => formatNumber(amount, DOLLARS),
		costCompact: (amount: number) => formatNumber(amount, KILODOLLARS),
		money: (amount: number) => exactDollars(amount),
		input: "Input",
		output: "Output",
		cacheRead: "Cache reads",
		cacheWrite: "Cache writes",
		sessions: (count: number) => (count === 1 ? "1 session" : `${formatNumber(count)} sessions`),
		loading: "–",
		credit: "Credit",
		settings: "Settings",
		home: "Home",
		showContent: "Show content",
		showAllThings: "Show all things",
		hideThings: "Hide things",
		expandRail: "Expand sidebar",
		collapseRail: "Collapse sidebar",
	},
	de: {
		today: "Heute",
		todayName: (amount: number) => `Kosten heute: ${exactDollars(amount)}`,
		todayTitle: "Kosten heute",
		costLessThan: (amount: number) => `<${formatNumber(amount, CENTS)}`,
		costCents: (amount: number) => formatNumber(amount, CENTS),
		costDollars: (amount: number) => formatNumber(amount, DOLLARS),
		costCompact: (amount: number) => formatNumber(amount, KILODOLLARS),
		money: (amount: number) => exactDollars(amount),
		input: "Eingabe",
		output: "Ausgabe",
		cacheRead: "Cache-Lesen",
		cacheWrite: "Cache-Schreiben",
		sessions: (count: number) => (count === 1 ? "1 Sitzung" : `${formatNumber(count)} Sitzungen`),
		loading: "–",
		credit: "Guthaben",
		settings: "Einstellungen",
		home: "Start",
		showContent: "Inhalte zeigen",
		showAllThings: "Alle Dinge zeigen",
		hideThings: "Dinge ausblenden",
		expandRail: "Seitenleiste ausklappen",
		collapseRail: "Seitenleiste einklappen",
	},
});

/** The sidebar's short cost: as the chat's cost figure writes it. */
export function costFigure(t: ReturnType<typeof messages.in>, amount: number): string {
	if (amount > 0 && amount < 0.01) return t("costLessThan", 0.01);
	if (amount < 99.995) return t("costCents", amount);
	if (amount < 1_000) return t("costDollars", amount);
	return t("costCompact", amount);
}
