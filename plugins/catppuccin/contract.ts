// The plugin's shared contract: the personal preference naming the Catppuccin flavour the page is drawn in, its
// values from darkest to lightest, and the palette types the theme data is written in. Data only: the server and the
// page import it.

import { oneOf } from "@earendil-works/pi-roam/v1";
import { catppuccinPlugin } from "./plugin.ts";

/** The four Catppuccin flavours, darkest to lightest. */
export const FLAVOURS = ["mocha", "macchiato", "frappe", "latte"] as const;

/** One Catppuccin flavour's id. */
export type FlavourName = (typeof FLAVOURS)[number];

/** What the preference takes: a flavour, or `off` for Pi Roam's own light and dark theme. */
export const FLAVOUR_CHOICES = ["off", ...FLAVOURS] as const;

/** A value of the flavour preference. */
export type FlavourValue = (typeof FLAVOUR_CHOICES)[number];

/** The flavour the page is drawn in: Mocha (the darkest) until the person picks another. */
export const Flavour = catppuccinPlugin.preference<FlavourValue>("flavour", {
	version: 1,
	schema: oneOf("off", ...FLAVOURS),
	default: "mocha",
});
