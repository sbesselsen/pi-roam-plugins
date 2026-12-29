// The plugin's texts people read: its row in the person's settings and the names of its choices.

import { catppuccinPlugin } from "./plugin.ts";

export const messages = catppuccinPlugin.messages({
	en: {
		title: "Catppuccin theme",
		description: "The Catppuccin flavour Pi Roam is drawn in. Off keeps Pi Roam's own light and dark.",
		appearance: "Appearance",
		off: "Off",
		mocha: "Mocha",
		macchiato: "Macchiato",
		frappe: "Frappé",
		latte: "Latte",
	},
	nl: {
		title: "Catppuccin-thema",
		description: "De Catppuccin-variant waarin Pi Roam wordt getekend. Uit houdt Pi Roams eigen licht en donker.",
		appearance: "Weergave",
		off: "Uit",
		mocha: "Mocha",
		macchiato: "Macchiato",
		frappe: "Frappé",
		latte: "Latte",
	},
});
