// Which apps the settings section offers and in what order, read from the page-wide Apps registry. The chosen apps
// come first in the order they were turned on (the order of their tiles on Home), then the other listed apps in
// plugin order.

import type { RegisteredApp, RegisteredApps } from "@earendil-works/pi-roam/v1/web";

/** The listed apps for the settings section, chosen ones first in their Home order. */
export function tileChoices(apps: RegisteredApps | undefined, selected: readonly string[]): RegisteredApp[] {
	if (apps === undefined) return [];
	const choices: RegisteredApp[] = [];
	const taken = new Set<string>();
	for (const id of selected) {
		if (taken.has(id)) continue;
		const app = apps.byId.get(id)?.value;
		if (app === undefined || !app.listed) continue;
		taken.add(id);
		choices.push(app);
	}
	for (const { value: app } of apps.byId.values()) {
		if (app.listed && !taken.has(app.id)) choices.push(app);
	}
	return choices;
}
