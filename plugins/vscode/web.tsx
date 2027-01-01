// The page facet: the VS Code app, the agents' show tool's transcript card, the Home tile, the sidebar's server box
// and the plugin's texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, CodeIcon } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { SHOW_TOOL, VscodeApp } from "./contract.ts";
import { VscodeTile } from "./home-tile.tsx";
import { messages } from "./messages.ts";
import { vscodePlugin } from "./plugin.ts";
import { VscodeRailBoxView } from "./rail-box.tsx";
import { VscodeCard } from "./tool-card.tsx";
import { VscodeAppView } from "./vscode-app.tsx";
import { vscodeAppRoute } from "./vscode-route.ts";

export default defineFacet((_host, self) => {
	appView(self, {
		id: VscodeApp,
		title: messages.message("appTitle"),
		icon: CodeIcon,
		component: VscodeAppView,
		route: vscodeAppRoute,
		// No Pi Roam ribbon over the editor: the app hides the chrome while the VS Code frame is up and draws its own
		// little Pi mark and the person's name at the top left (`VscodePill`).
		chrome: "app",
	});
	toolCard(self, SHOW_TOOL, {
		describe: () => ({ kind: "tool", verb: messages.message("cardShowed") }),
		running: () => ({ kind: "tool", verb: messages.message("cardShowing") }),
		standalone: true,
		item: ({ call }) => <VscodeCard call={call} />,
	});
	homePart(self, { slot: "tile", part: vscodePlugin.id("tile"), component: VscodeTile });
	self.contribute(CodingRailSections, [
		{ slot: "body", part: vscodePlugin.id("rail-box"), order: 92, component: VscodeRailBoxView },
	]);
	self.contribute(Translations, messages.translations);
});
