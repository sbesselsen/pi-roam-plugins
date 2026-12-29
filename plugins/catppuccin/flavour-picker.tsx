// The preference's control in the person's own settings: one row offering Off and the four Catppuccin flavours from
// darkest to lightest, saved at once.

import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { FLAVOUR_CHOICES, Flavour } from "./contract.ts";
import { messages } from "./messages.ts";

/** The choices in the order the row offers them: Off, then Mocha, Macchiato, Frappé and Latte. */
const OPTIONS = FLAVOUR_CHOICES;

/** The Catppuccin flavour's control: Off, Mocha, Macchiato, Frappé or Latte, saved at once. */
export function FlavourPicker(named: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const [flavour, set] = usePreference(Flavour);
	return (
		<PreferenceChoice
			data={{ "data-catppuccin-flavour": Flavour.name }}
			onPick={set}
			options={OPTIONS.map((value) => ({ value, label: t(value) }))}
			value={flavour}
			{...named}
		/>
	);
}
