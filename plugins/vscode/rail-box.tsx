// The VS Code server box at the bottom of the coding rail's sidebar (a `CodingRailSections` body group after Archive):
// while code-server is running, the CPU and memory its process group uses and Stop and Restart. It reads `Vscode` at
// the place the rail is drawn from (`root`) and draws nothing while loading, without access, or while the server is not
// running (the VS Code app has Start and Install).

import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import { formatBytes, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { RestartAltIcon, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Vscode } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./vscode.module.css";

/** What it reads of `Vscode`. */
const READ = ["status"] as const;

/** The VS Code server box (see the file's head); `root` is the place the rail is drawn from. */
export function VscodeRailBoxView({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const hold = useHeld(Vscode, { workspace: root }, READ);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	if (hold.kind !== "ready" || !hold.held.data.status.running) return null;
	const { status } = hold.held.data;
	const plain = hold.held.plain;
	const stop = () => void action.run((ctx) => plain.stop({}, ctx));
	const restart = () => void action.run((ctx) => plain.restart({}, ctx));
	return (
		<div className={styles.railBox} data-vscode-rail-box="" title={status.error === "" ? undefined : status.error}>
			<div className={styles.railHead}>
				<span aria-hidden="true" className={styles.railDot} />
				<span className={styles.railName}>{t("railTitle")}</span>
				<span className={styles.railActions}>
					<RailButton disabled={action.pending} label={t("stopServer")} onClick={stop}>
						<StopIcon />
					</RailButton>
					<RailButton disabled={action.pending} label={t("restartServer")} onClick={restart}>
						<RestartAltIcon />
					</RailButton>
				</span>
			</div>
			<div className={styles.railDetail}>
				<span data-vscode-rail-state="running">{t("railRunning")}</span>
				<span data-vscode-rail-metrics="">
					{t("railUsage", formatCpu(status.cpuPercent), formatBytes(status.memoryBytes))}
				</span>
			</div>
		</div>
	);
}

/** CPU percent as people read it: one decimal under 10%, whole numbers above. */
function formatCpu(percent: number): string {
	return `${percent >= 10 ? Math.round(percent) : percent.toFixed(1)}%`;
}

/** A compact icon action with its tooltip, as the rail's foot buttons have. */
function RailButton({
	label,
	disabled,
	onClick,
	children,
}: {
	readonly label: string;
	readonly disabled: boolean;
	readonly onClick: () => void;
	readonly children: ReactNode;
}) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={<IconButton aria-label={label} density="compact" disabled={disabled} onClick={onClick} />}
			>
				{children}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner side="top">
					<Tooltip.Popup data-coding-tip="">{label}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

function StopIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" focusable="false" height={16} viewBox="0 0 16 16" width={16}>
			<rect height="8.4" rx="1.6" width="8.4" x="3.8" y="3.8" />
		</svg>
	);
}
