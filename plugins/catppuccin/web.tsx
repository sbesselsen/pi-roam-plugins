// The plugin's page facet: the flavour's row in the person's own settings (under Appearance, beside the chrome's own
// theme) and the page hold that puts the chosen flavour on the page.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { Flavour } from "./contract.ts";
import { FlavourPicker } from "./flavour-picker.tsx";
import { messages } from "./messages.ts";
import { ThemeHold } from "./theme-hold.tsx";

export default defineFacet((_host, self) => {
	pageHold(self, ThemeHold);
	preferenceView(self, {
		preference: Flavour,
		title: messages.message("title"),
		description: messages.message("description"),
		group: messages.message("appearance"),
		component: FlavourPicker,
	});
	self.contribute(Translations, messages.translations);
});
