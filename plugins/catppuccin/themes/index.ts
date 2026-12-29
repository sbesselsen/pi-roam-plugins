// The four Catppuccin flavours, darkest to lightest, under one lookup.

import { FLAVOURS, type FlavourName } from "../contract.ts";
import { frappe } from "./frappe.ts";
import { latte } from "./latte.ts";
import { macchiato } from "./macchiato.ts";
import { mocha } from "./mocha.ts";
import type { CatppuccinTheme } from "./palette.ts";

/** Each Catppuccin flavour by its id: Mocha, Macchiato, Frappé (dark) and Latte (light). */
export const THEMES: Readonly<Record<FlavourName, CatppuccinTheme>> = { mocha, macchiato, frappe, latte };

/** The theme of `flavour`. */
export function themeOf(flavour: FlavourName): CatppuccinTheme {
	return THEMES[flavour];
}

/** The flavours in order, darkest to lightest. */
export const ORDERED_THEMES: readonly CatppuccinTheme[] = FLAVOURS.map((flavour) => THEMES[flavour]);
