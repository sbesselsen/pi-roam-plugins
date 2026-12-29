// The page facet: an archive icon on each session row of the coding sidebar (archive one in one click). The row icons
// are portalled into the rail's own hover-action cell, so they show, hide and lay out exactly like the row's ⋯, and
// they read the session's own facts and its parent's Move through the public holds. Projects (and other workspace
// kinds) get no row icon. Archiving the session on screen opens its parent, as the row's menu does.

import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import { defineFacet, Translations, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ArchiveIcon,
	createPortal,
	ErrorLine,
	useAction,
	useLinks,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections, type RailModel, type RailRow } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useMemo, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { quickArchivePlugin } from "./plugin.ts";
import styles from "./quick-archive.module.css";

/** What the row button reads of a session. */
const INFO = ["info"] as const;
/** What the button reads of its parent: none, only its granted Move. */
const NO_READ = [] as const;

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ slot: "header", part: quickArchivePlugin.id("archive-sessions"), order: 4, component: ArchiveRailHeader },
	]);
	self.contribute(Translations, messages.translations);
});

/** A row's session facts: its id, the slot its button is portalled into, and its name as the row draws it. */
type RowTarget = {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly slot: HTMLElement;
};

/** The rail's header contribution: its invisible anchor, and the portal buttons on the session rows. */
function ArchiveRailHeader({ model }: { readonly root: WorkspaceId; readonly model: RailModel }) {
	const anchor = useRef<HTMLSpanElement>(null);
	const [targets, setTargets] = useState<readonly RowTarget[]>([]);
	useEffect(() => {
		const rail = anchor.current?.closest("[data-coding-rail]");
		if (!(rail instanceof HTMLElement)) return;
		let frame: number | undefined;
		const scan = () => {
			frame = undefined;
			const next = rowTargets(rail);
			setTargets((before) => (sameTargets(before, next) ? before : next));
		};
		const schedule = () => {
			if (frame === undefined) frame = requestAnimationFrame(scan);
		};
		const observer = new MutationObserver(schedule);
		observer.observe(rail, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["data-coding-row"],
		});
		scan();
		return () => {
			observer.disconnect();
			if (frame !== undefined) cancelAnimationFrame(frame);
		};
	}, []);
	return (
		<>
			<span aria-hidden="true" hidden ref={anchor} />
			{targets.map((target) =>
				createPortal(
					<RowArchiveButton
						key={target.workspace}
						model={model}
						name={target.name}
						workspace={target.workspace}
					/>,
					target.slot,
					target.workspace,
				),
			)}
		</>
	);
}

/**
 * The session rows' slots in the rail: one span before the row's ⋯ in its desktop hover cell (never the phone's
 * always-shown ⋯, which has no hover cell). A row that is not a session still gets a slot for now; the portalled
 * button renders nothing there and the empty slot hides itself.
 */
function rowTargets(rail: HTMLElement): RowTarget[] {
	const found: RowTarget[] = [];
	for (const link of rail.querySelectorAll<HTMLElement>("[data-coding-row]")) {
		const workspace = link.getAttribute("data-coding-row") as WorkspaceId | null;
		if (workspace === null) continue;
		const line = link.parentElement;
		if (line === null) continue;
		let slot = line.querySelector<HTMLElement>("[data-quick-archive-slot]");
		if (slot === null) {
			const more = line.querySelector<HTMLElement>("[data-coding-more]");
			if (more === null) continue;
			const reveal = more.parentElement;
			// Desktop rows: more -> reveal -> cell -> end -> line. Phones have no reveal cell (more -> end -> line).
			if (reveal === null || reveal.parentElement?.parentElement?.parentElement !== line) continue;
			slot = document.createElement("span");
			slot.setAttribute("data-quick-archive-slot", "");
			slot.className = styles.slot;
			reveal.insertBefore(slot, more);
		}
		const name = link.querySelector("[data-coding-row-name]")?.textContent ?? "";
		found.push({ workspace, name, slot });
	}
	return found;
}

/** Whether two scans found the same rows in the same slots, under the same names. */
function sameTargets(a: readonly RowTarget[], b: readonly RowTarget[]): boolean {
	return (
		a.length === b.length &&
		a.every((one, at) => one.workspace === b[at]?.workspace && one.slot === b[at]?.slot && one.name === b[at]?.name)
	);
}

/** One session row's archive button: one click archives it (and, if it is the session on screen, opens its parent). */
function RowArchiveButton({
	workspace,
	name: fallbackName,
	model,
}: {
	readonly workspace: WorkspaceId;
	readonly name: string;
	readonly model: RailModel;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const action = useAction();
	const infoHold = useWorkspace(workspace, INFO);
	const info = infoHold.kind === "ready" ? infoHold.held.data.info : undefined;
	const session = info?.kind === SessionWorkspace.name;
	const parent = session && info?.parent !== null && info?.parent !== undefined ? info.parent : undefined;
	const parentHold = useWorkspace(parent, NO_READ);
	const move = parentHold.kind === "ready" ? parentHold.held.can.move : undefined;
	const name = info?.name ?? fallbackName;
	const row = useMemo<RailRow>(
		() => ({
			kind: "workspace",
			workspace,
			workspaceKind: info?.kind ?? SessionWorkspace.name,
			name,
			path: parent === undefined ? [workspace] : [parent, workspace],
			presence: { kind: "inert" },
			access: undefined,
		}),
		[workspace, info?.kind, name, parent],
	);
	const selected = model.state.useSelected(row);
	if (!session || parent === undefined || move === undefined) return null;
	const archive = () => {
		if (selected) links.open({ kind: "workspace", workspace: parent });
		void action.run((ctx) => move.archiveWorkspace({ workspace, archived: true }, ctx));
	};
	const label = t("archiveNamed", name);
	return (
		<>
			<Tooltip.Root>
				<Tooltip.Trigger
					render={
						<IconButton
							aria-label={label}
							data-quick-archive-row={workspace}
							density="compact"
							disabled={action.pending}
							hierarchy="tertiary"
							onClick={archive}
						/>
					}
				>
					<ArchiveIcon />
				</Tooltip.Trigger>
				<Tooltip.Portal>
					<Tooltip.Positioner side="top" sideOffset={4}>
						<Tooltip.Popup>{label}</Tooltip.Popup>
					</Tooltip.Positioner>
				</Tooltip.Portal>
			</Tooltip.Root>
			{action.error === undefined ? null : (
				<span className={styles.rowError}>
					<ErrorLine text={action.error} />
				</span>
			)}
		</>
	);
}
