// The Catppuccin flavour this browser last saw: kept in the origin's `localStorage`, beside the chrome's remembered
// theme, so a page starting before its connection answers draws the person's flavour at once, not Pi Roam's own
// colours first. A hint only: the person's preference replaces it as soon as its hold answers.

import { FLAVOUR_CHOICES, Flavour, type FlavourValue } from "./contract.ts";
import { catppuccinPlugin } from "./plugin.ts";

/** Where the flavour is kept; `localStorage` is the origin's, every plugin's, so the key is the plugin's own name. */
export const REMEMBERED_FLAVOUR = catppuccinPlugin.id("remembered-flavour");

/** The flavour this browser last saw for the person, else the preference's default (Mocha). */
export function rememberedFlavour(): FlavourValue {
	const kept = storage()?.getItem(REMEMBERED_FLAVOUR);
	// The device's storage is a trust boundary: anything may be there.
	return kept !== null && kept !== undefined && (FLAVOUR_CHOICES as readonly string[]).includes(kept)
		? (kept as FlavourValue)
		: Flavour.default;
}

/** Keeps `flavour` for the next page's start. */
export function rememberFlavour(flavour: FlavourValue): void {
	try {
		storage()?.setItem(REMEMBERED_FLAVOUR, flavour);
	} catch {
		// Storage full or refused: the next start draws the default until the preference answers.
	}
}

/** The page's localStorage, or `undefined` where the browser refuses it (a sandboxed frame, a private mode). */
function storage(): Storage | undefined {
	try {
		return localStorage;
	} catch {
		return undefined;
	}
}
