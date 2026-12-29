// The page hold: puts the chosen Catppuccin flavour on `<html>` (`data-catppuccin`, which the stylesheet's palette
// blocks follow), keeps the page's light or dark scheme on the flavour's, and the browser's bar colour with it. The
// head script (theme-head.ts) drew the flavour this browser saw last before the first paint; the person's preference
// replaces it as soon as its hold answers.

import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useState } from "react";
import "./catppuccin.module.css";
import { Flavour, type FlavourName, type FlavourValue } from "./contract.ts";
import { rememberedFlavour, rememberFlavour } from "./remembered-flavour.ts";
import { CATPPUCCIN_THEME_COLOR, CHOSEN_THEME_COLOR } from "./theme-head.ts";
import { themeOf } from "./themes/index.ts";

/** What the preference's hold reads: its current value. */
const CURRENT = ["current"] as const;

/**
 * Applies the person's flavour, and the browser's bar colour with it; Off takes it off and lets the chrome's own
 * theme show. Until the preference answers (the page starts before its connection does) the flavour this browser saw
 * last holds the page, which the head script drew already.
 */
export function ThemeHold() {
	const hold = useHeld(MyPreferences, { key: Flavour.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	const [known, setKnown] = useState<FlavourValue>(rememberedFlavour);
	const live = current === undefined ? undefined : readPreferenceValue(Flavour, current);
	if (live !== undefined && live !== known) setKnown(live);
	const flavour = live ?? known;
	useLayoutEffect(() => {
		if (live !== undefined) rememberFlavour(live);
	}, [live]);
	useLayoutEffect(() => {
		if (flavour === "off") return;
		return applyFlavour(flavour);
	}, [flavour]);
	return null;
}

/**
 * Applies `flavour` to the page and keeps it applied: the attribute the palette blocks hang off; `data-color-scheme`,
 * so native controls, images and open terminals follow the flavour — and stay on it when the chrome's own light or
 * dark preference is picked; and the bar colour, our own `theme-color` tag and the chrome's chosen one alike. The
 * returned cleanup takes it all off again.
 */
function applyFlavour(flavour: FlavourName): () => void {
	const root = document.documentElement;
	const theme = themeOf(flavour);
	const scheme = theme.scheme;
	const colour = theme.palette.base;
	const chosen = document.head.querySelector<HTMLMetaElement>(`meta[${CHOSEN_THEME_COLOR}]`) ?? undefined;
	const previousChosen = chosen?.content;

	const bar = document.createElement("meta");
	bar.name = "theme-color";
	bar.content = colour;
	bar.setAttribute(CATPPUCCIN_THEME_COLOR, "");
	document.head.prepend(bar);

	root.dataset.catppuccin = flavour;

	// The page's scheme and bar colour follow the flavour, whoever writes them: the chrome's hold re-applies its own
	// light or dark preference when the person picks it, and the terminal's watcher watches this attribute.
	const sync = () => {
		if (root.dataset.colorScheme !== scheme) root.dataset.colorScheme = scheme;
		if (chosen?.isConnected === true && chosen.content !== colour) chosen.content = colour;
		if (bar.isConnected && bar.content !== colour) bar.content = colour;
	};
	sync();
	const observer = new MutationObserver(sync);
	observer.observe(root, { attributes: true, attributeFilter: ["data-color-scheme"] });
	observer.observe(bar, { attributes: true, attributeFilter: ["content"] });
	if (chosen !== undefined) observer.observe(chosen, { attributes: true, attributeFilter: ["content"] });

	return () => {
		observer.disconnect();
		delete root.dataset.catppuccin;
		if (root.dataset.colorScheme === scheme) delete root.dataset.colorScheme;
		bar.remove();
		if (chosen !== undefined) chosen.content = previousChosen ?? "";
	};
}
