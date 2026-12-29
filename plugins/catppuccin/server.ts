// The plugin's server facet: it declares the personal preference the page reads and writes, and the head script that
// draws the person's flavour from the first frame (theme-head.ts).

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { PageHeadScripts } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Flavour } from "./contract.ts";
import { THEME_HEAD_SCRIPT } from "./theme-head.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [Flavour]);
	self.contribute(PageHeadScripts, { source: THEME_HEAD_SCRIPT, when: "always" });
});
