// The plugin's texts people read: the settings section, its rows and the section's note.

import { homeTilesPlugin } from "./plugin.ts";

export const messages = homeTilesPlugin.messages({
	en: {
		sectionTitle: "Home tiles",
		sectionNote: "Pick the apps that get a tile on Home. Each tile opens its app in one click.",
		shown: "Tile on Home",
		order: "Tiles show on Home in the order you turn them on.",
		limit: (max: number) => `Up to ${max} apps can be on Home at once.`,
		noApps: "There are no apps to choose from yet.",
	},
	nl: {
		sectionTitle: "Tegels op Home",
		sectionNote: "Kies de apps die een tegel op Home krijgen. Elke tegel opent zijn app met één klik.",
		shown: "Tegel op Home",
		order: "Tegels staan op Home in de volgorde waarin je ze aanzet.",
		limit: (max: number) => `Er kunnen maximaal ${max} apps tegelijk op Home staan.`,
		noApps: "Er zijn nog geen apps om uit te kiezen.",
	},
});
