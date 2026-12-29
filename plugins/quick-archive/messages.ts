// The plugin's texts people read: the row button's tooltip.

import { quickArchivePlugin } from "./plugin.ts";

export const messages = quickArchivePlugin.messages({
	en: {
		archiveNamed: (name: string) => `Archive “${name}”`,
	},
	de: {
		archiveNamed: (name: string) => `„${name}“ archivieren`,
	},
});
