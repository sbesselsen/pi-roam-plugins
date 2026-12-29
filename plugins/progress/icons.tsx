// The five status glyphs of the progress widget, as inline SVGs so the widget carries no icon dependency:
// Material Symbols (Apache-2.0) paths for help, check_box_outline_blank, autorenew, check_box and cancel.

import type { ReactElement } from "react";
import type { ProgressStatus } from "./contract.ts";

const VIEW_BOX = "0 -960 960 960";

function Svg({ d }: { readonly d: string }) {
	return (
		<svg
			aria-hidden="true"
			fill="currentColor"
			focusable="false"
			viewBox={VIEW_BOX}
			xmlns="http://www.w3.org/2000/svg"
		>
			<path d={d} />
		</svg>
	);
}

export function HelpIcon() {
	return (
		<Svg d="M480-240q20 0 34-14t14-34q0-20-14-34t-34-14q-20 0-34 14t-14 34q0 20 14 34t34 14Zm-36-153h73q0-37 6.5-52.5T555-485q35-34 48.5-58t13.5-53q0-55-37.5-89.5T484-720q-51 0-88.5 27T343-620l65 27q9-28 28.5-43.5T482-652q28 0 46 16t18 42q0 23-15.5 41T496-518q-35 32-43.5 52.5T444-393Zm36 297q-79 0-149-30t-122.5-82.5Q156-261 126-331T96-480q0-80 30-149.5t82.5-122Q261-804 331-834t149-30q80 0 149.5 30t122 82.5Q804-699 834-629.5T864-480q0 79-30 149t-82.5 122.5Q699-156 629.5-126T480-96Zm0-72q130 0 221-91t91-221q0-130-91-221t-221-91q-130 0-221 91t-91 221q0 130 91 221t221 91Zm0-312Z" />
	);
}

export function CheckBoxOutlineBlankIcon() {
	return (
		<Svg d="M216-144q-29.7 0-50.85-21.15Q144-186.3 144-216v-528q0-29.7 21.15-50.85Q186.3-816 216-816h528q29.7 0 50.85 21.15Q816-773.7 816-744v528q0 29.7-21.15 50.85Q773.7-144 744-144H216Zm0-72h528v-528H216v528Z" />
	);
}

export function AutorenewIcon() {
	return (
		<Svg d="M227-346q-16-30-25.5-63.5T192-480q0-121 85-206t209-82l-57-57 51-51 144 144-144 144-51-51 57-57q-94-2-158 62t-64 154q0 22 4 42t12 39l-53 53ZM480-84 336-228l144-144 51 51-57 57q94 2 158-62t64-154q0-22-4-42t-12-39l53-53q16 30 25.5 63.5T768-480q0 120-85 205.5T474-192l57 57-51 51Z" />
	);
}

export function ArrowRightAltIcon() {
	return <Svg d="m576-288-51-51 105-105H192v-72h438L525-621l51-51 192 192-192 192Z" />;
}

export function CheckBoxIcon() {
	return (
		<Svg d="m429-336 238-237-51-51-187 186-85-84-51 51 136 135ZM216-144q-29.7 0-50.85-21.15Q144-186.3 144-216v-528q0-29.7 21.15-50.85Q186.3-816 216-816h528q29.7 0 50.85 21.15Q816-773.7 816-744v528q0 29.7-21.15 50.85Q773.7-144 744-144H216Zm0-72h528v-528H216v528Zm0-528v528-528Z" />
	);
}

export function CancelIcon() {
	return (
		<Svg d="m339-288 141-141 141 141 51-51-141-141 141-141-51-51-141 141-141-141-51 51 141 141-141 141 51 51ZM480-96q-79 0-149-30t-122.5-82.5Q156-261 126-331T96-480q0-80 30-149.5t82.5-122Q261-804 331-834t149-30q80 0 149.5 30t122 82.5Q804-699 834-629.5T864-480q0 79-30 149t-82.5 122.5Q699-156 629.5-126T480-96Zm0-72q130 0 221-91t91-221q0-130-91-221t-221-91q-130 0-221 91t-91 221q0 130 91 221t221 91Zm0-312Z" />
	);
}

/** The icon of each status: a question mark, an open todo, rotating arrows, a checked box, a cross. */
export const STATUS_ICONS: Readonly<Record<ProgressStatus, () => ReactElement>> = {
	considering: HelpIcon,
	planned: CheckBoxOutlineBlankIcon,
	in_progress: AutorenewIcon,
	done: CheckBoxIcon,
	failed: CancelIcon,
};
