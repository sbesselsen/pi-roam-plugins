// The plugin's page facet: the "Home tiles" section in the person's settings, the Home tile parts (one per place in
// the person's list), and its texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { AppsIcon } from "@earendil-works/pi-roam/v1/web";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { preferenceSection } from "@earendil-works/pi-roam/v1/web/preferences";
import { MAX_TILES } from "./contract.ts";
import { tileSlot } from "./home-tile.tsx";
import { messages } from "./messages.ts";
import { homeTilesPlugin } from "./plugin.ts";
import { HomeTilesSection } from "./settings-section.tsx";

export default defineFacet((_host, self) => {
	preferenceSection(self, {
		name: "home-tiles",
		title: messages.message("sectionTitle"),
		icon: AppsIcon,
		component: HomeTilesSection,
	});
	for (let index = 0; index < MAX_TILES; index++) {
		homePart(self, {
			slot: "tile",
			part: homeTilesPlugin.id(`tile-${index + 1}`),
			component: tileSlot(index),
		});
	}
	self.contribute(Translations, messages.translations);
});
