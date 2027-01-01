// The little mark floating over the editor's top left while the VS Code app hides the chrome: Pi's mark (a link to
// Home) and the person's name (their settings, the chrome's own modal route). The pill takes only its own small area;
// the editor frame beneath it keeps the rest.

import { homePath, PiMark, useLinkHref, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { messages } from "./messages.ts";
import styles from "./vscode.module.css";

export function VscodePill() {
	const { t } = useMessages(messages);
	const me = useMe();
	const linkHref = useLinkHref();
	const modalHref = useModalRouteHref();
	const name = me?.kind === "person" ? me.name : undefined;
	return (
		<div className={styles.pill} data-vscode-pill="">
			<a aria-label={t("home")} className={styles.pillMark} data-vscode-pill-home="" href={linkHref(homePath([]))}>
				<PiMark size={16} />
			</a>
			{name === undefined ? null : (
				<a
					aria-label={t("account", name)}
					className={styles.pillName}
					data-vscode-pill-account=""
					href={modalHref(MeModalRoute)}
				>
					{name}
				</a>
			)}
		</div>
	);
}
