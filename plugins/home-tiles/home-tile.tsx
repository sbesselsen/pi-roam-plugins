// One of the Home tile parts: tells Home the tile at this place in the person's chosen apps, or none. A component per
// place (the parts are contributed up front; Home takes a part's tile in and out at each call).

import { Apps, homePath, useMessageText, useRegistry } from "@earendil-works/pi-roam/v1/web";
import type { HomeTileProps } from "@earendil-works/pi-roam/v1/web/home";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useLayoutEffect } from "react";
import { HomeApps } from "./contract.ts";
import { glyphFor } from "./glyphs.ts";

/** The tile part drawing the app at `index` of the person's list (none while they have no app there). */
export function tileSlot(index: number) {
	return function HomeAppTile({ onTile }: HomeTileProps) {
		const [selected] = usePreference(HomeApps);
		const apps = useRegistry(Apps);
		const text = useMessageText();
		const id = selected[index];
		const app = id === undefined || apps === undefined ? undefined : apps.byId.get(id)?.value;
		const listed = app?.listed ? app : undefined;
		const title = listed === undefined ? undefined : text(listed.title);
		useLayoutEffect(() => {
			onTile(
				listed === undefined || title === undefined
					? null
					: { title, glyph: glyphFor(listed.id), path: homePath([], listed.id) },
			);
		}, [onTile, listed, title]);
		return null;
	};
}
