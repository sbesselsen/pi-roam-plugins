// The transcript card of the agents' `show` tool: a row with an "Open in VS Code" button that opens the app in a
// new tab at the folder, file and line (or diff) the call named, from the call's details (or arguments if settled).

import { FileCard, IconButton, Tooltip } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodeIcon, OpenInNewIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ItemCall } from "@earendil-works/pi-roam/v1/web/transcript";
import { type PreviewData, VscodeApp } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./tool-card.module.css";
import { openRoute, vscodeAppRoute } from "./vscode-route.ts";

/** The show tool's transcript card: its row's title and icon open VS Code in a new tab. */
export function VscodeCard({ call }: { readonly call: ItemCall }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const details = detailsOf(call);
	if (details === undefined) return null;
	const value = openRoute(
		details.folder,
		details.file,
		details.line,
		details.column,
		details.primary,
		details.secondary,
	);
	const href = links.href(
		{ kind: "workspace", workspace: call.session as unknown as WorkspaceId },
		{ kind: "app", app: VscodeApp, piece: vscodeAppRoute.format(value) },
	);
	const label =
		details.primary !== ""
			? `${details.secondary} ↔ ${details.primary}`
			: details.file !== ""
				? details.file
				: details.folder;
	const open = () => window.open(href, "_blank", "noopener,noreferrer");
	const title = t("openInVsCode");
	return (
		<FileCard.Root className={styles.card} data-vscode-card="">
			<FileCard.Icon>
				<CodeIcon />
			</FileCard.Icon>
			<FileCard.Title render={<button data-vscode-card-open="" onClick={open} type="button" />}>
				{title}
			</FileCard.Title>
			<FileCard.Description className={styles.target}>{label}</FileCard.Description>
			<FileCard.Actions className={styles.actions}>
				<Tooltip.Root>
					<Tooltip.Trigger
						render={
							<IconButton aria-label={title} hierarchy="tertiary" onClick={open}>
								<OpenInNewIcon />
							</IconButton>
						}
					/>
					<Tooltip.Portal>
						<Tooltip.Positioner>
							<Tooltip.Popup>{title}</Tooltip.Popup>
						</Tooltip.Positioner>
					</Tooltip.Portal>
				</Tooltip.Root>
			</FileCard.Actions>
		</FileCard.Root>
	);
}

/** The call's folder/file/diff from its details (or its arguments when details were cut), checked at the boundary. */
function detailsOf(call: ItemCall): PreviewData | undefined {
	const source = call.details ?? (call.args.kind === "object" ? call.args.value : undefined);
	if (source === null || typeof source !== "object" || Array.isArray(source)) return undefined;
	const raw = source as Record<string, unknown>;
	if (typeof raw.folder !== "string" || raw.folder === "") return undefined;
	return {
		folder: raw.folder,
		file: typeof raw.file === "string" ? raw.file : "",
		line: typeof raw.line === "number" ? raw.line : 0,
		column: typeof raw.column === "number" ? raw.column : 0,
		primary: typeof raw.primary === "string" ? raw.primary : "",
		secondary: typeof raw.secondary === "string" ? raw.secondary : "",
	};
}
