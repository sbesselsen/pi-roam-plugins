// The page facet: the Progress side entry in a session's area (beside the chat), the progress tools kind's Settings
// and make form (its switch and Disable here / Override here per place), and the plugin's texts.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { PROGRESS_SWITCHES, ProgressToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { ProgressAutoOpen, ProgressPaneView } from "./progress-widget.tsx";
import { ProgressPane } from "./web-plugin.ts";

export default defineFacet((_host, self) => {
	// A side entry opened beside the transcript (the right of the chat), in the session area's "+" menu, and opened
	// automatically the first time actions appear while the agent works.
	self.contribute(SessionParts, [
		sidePart({
			token: ProgressPane,
			title: messages.message("title"),
			icon: TaskAltIcon,
			component: ProgressPaneView,
			keepMounted: true,
			commands: ProgressAutoOpen,
		}),
	]);
	switchesPage(self, ProgressToolsKind, {
		makeRow: CheckRow,
		title: messages.message("kindTitle"),
		icon: TaskAltIcon,
		switches: PROGRESS_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			update: { label: messages.message("toolUpdate"), line: messages.message("toolUpdateLine") },
		},
	});
	self.contribute(Translations, messages.translations);
});
