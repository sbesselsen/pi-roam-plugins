// The "Home tiles" section of the person's own settings (a preference section under "Your preferences"): every listed
// app with a switch turning its tile on or off; a write saves the personal preference at once, a refusal under the list.

import {
	Apps,
	ErrorLine,
	RowList,
	RowNote,
	SwitchRow,
	useAction,
	useMessages,
	useMessageText,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { tileChoices } from "./choices.ts";
import { HomeApps, MAX_TILES } from "./contract.ts";
import styles from "./home-tiles.module.css";
import { messages } from "./messages.ts";

/** The settings section: the apps that get a tile on Home. */
export function HomeTilesSection() {
	const { t } = useMessages(messages);
	const text = useMessageText();
	const apps = useRegistry(Apps);
	const [selected, setSelected] = usePreference(HomeApps);
	const action = useAction();
	const choices = tileChoices(apps, selected);
	const full = selected.length >= MAX_TILES;
	const toggle = (id: string, on: boolean) => {
		const next = on ? (selected.includes(id) ? selected : [...selected, id]) : selected.filter((one) => one !== id);
		if (next.length > MAX_TILES) return;
		void action.run((ctx) => setSelected(next, ctx));
	};
	return (
		<div className={styles.section} data-home-tiles-settings="">
			<RowNote>{t("sectionNote")}</RowNote>
			<RowNote>{t("order")}</RowNote>
			{choices.length === 0 ? (
				<RowNote>{t("noApps")}</RowNote>
			) : (
				<RowList>
					{choices.map((app) => {
						const checked = selected.includes(app.id);
						return (
							<SwitchRow
								checked={checked}
								data={{ "data-home-tiles-app": app.id }}
								description={checked ? t("shown") : undefined}
								disabled={action.pending || (!checked && full)}
								Icon={app.icon}
								key={app.id}
								label={text(app.title)}
								onChange={(on) => toggle(app.id, on)}
							/>
						);
					})}
				</RowList>
			)}
			{full ? <RowNote>{t("limit", MAX_TILES)}</RowNote> : null}
			<ErrorLine text={action.error} />
		</div>
	);
}
