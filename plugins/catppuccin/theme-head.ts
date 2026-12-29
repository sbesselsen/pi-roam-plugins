// The Catppuccin flavour before the page's first paint: a head script (`PageHeadScripts`, every page) that reads the
// flavour this browser last saw (`remembered-flavour.ts`) and puts it on `<html>` (`data-catppuccin`, which the
// stylesheet's palette blocks follow) with the light or dark `data-color-scheme` the flavour is drawn in and the
// browser's bar colour to match. Off, it leaves the page to the chrome's own theme script. Without it the first frame
// showed Pi Roam's own colours until the preference answered.

import { FLAVOURS, Flavour } from "./contract.ts";
import { REMEMBERED_FLAVOUR } from "./remembered-flavour.ts";
import { THEMES } from "./themes/index.ts";

/** Marks the bar-colour `meta` the Catppuccin head script sets, and the page hold keeps. */
export const CATPPUCCIN_THEME_COLOR = "data-catppuccin-theme-color";

/** Marks the bar-colour `meta` the chrome's own theme hold sets (`pi.chrome`'s `theme-head.ts`): ours keeps it in step. */
export const CHOSEN_THEME_COLOR = "data-chosen-theme-color";

/** What the head script needs of each flavour: the scheme it is drawn in and its `base`, the page's canvas and bar colour. */
const HEAD_THEMES = Object.fromEntries(
	FLAVOURS.map((flavour) => [flavour, { scheme: THEMES[flavour].scheme, base: THEMES[flavour].palette.base }]),
);

/**
 * The head script: a kept flavour goes onto `<html>` (`data-catppuccin`, `data-color-scheme`) and into a `theme-color`
 * tag of its own, first in the head (the browser takes the first that applies); `off` leaves both to the chrome's
 * script; nothing kept (or a value the device's storage invented) is the preference's default, Mocha.
 */
export const THEME_HEAD_SCRIPT = `(() => {
	let kept = null;
	try {
		kept = localStorage.getItem(${JSON.stringify(REMEMBERED_FLAVOUR)});
	} catch {
		kept = null;
	}
	if (kept === "off") return;
	const themes = ${JSON.stringify(HEAD_THEMES)};
	const flavour = Object.hasOwn(themes, kept) ? kept : ${JSON.stringify(Flavour.default)};
	const theme = themes[flavour];
	const root = document.documentElement;
	root.dataset.catppuccin = flavour;
	root.dataset.colorScheme = theme.scheme;
	const color = document.createElement("meta");
	color.name = "theme-color";
	color.content = theme.base;
	color.setAttribute(${JSON.stringify(CATPPUCCIN_THEME_COLOR)}, "");
	document.head.prepend(color);
})();`;
