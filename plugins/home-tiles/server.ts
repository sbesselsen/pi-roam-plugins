// The plugin's server facet: it declares the personal preference the page reads and writes. The tiles themselves are
// page data (the Apps registry needs no server), so there is nothing else to serve.
// roam-test: keeps no state

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { HomeApps } from "./contract.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [HomeApps]);
});
