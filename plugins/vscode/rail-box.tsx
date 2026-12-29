// The VS Code server box at the bottom of the coding rail's sidebar: whether code-server is running, the CPU and
// memory its process group uses, and Start, Stop, Restart and Install. It reads `Vscode` at Pi (the Global place,
// where Use on This device is checked) and draws nothing while loading or without access.

import { IconButton, Tooltip } from "@earendil-works/elanor-react";
import { formatBytes, PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { RestartAltIcon, useAction, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Vscode } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./vscode.module.css";

/** What the box reads of Pi: its own workspace, where the `Vscode` object is admitted. */
const INFO = ["info"] as const;
/** What it reads of `Vscode`. */
const READ = ["status", "machine"] as const;

type RailState = "running" | "stopped" | "installing" | "not-installed";

/** The VS Code server box (see the file's head). */
export function VscodeRailBoxView() {
	const { t } = useMessages(messages);
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const workspace = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const hold = useHeld(Vscode, workspace === undefined ? undefined : { workspace }, READ);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	if (hold.kind !== "ready") return null;
	const { status } = hold.held.data;
	const plain = hold.held.plain;
	const state: RailState = status.installing
		? "installing"
		: !status.installed
			? "not-installed"
			: status.running
				? "running"
				: "stopped";
	const stateLabel =
		state === "running"
			? t("railRunning")
			: state === "stopped"
				? t("railStopped")
				: state === "installing"
					? t("railInstalling")
					: t("railNotInstalled");
	const stop = () => void action.run((ctx) => plain.stop({}, ctx));
	const start = () => void action.run((ctx) => plain.restart({}, ctx));
	const install = () => void action.run((ctx) => plain.install({}, ctx));
	const controls =
		state === "running" ? (
			<>
				<RailButton disabled={action.pending} label={t("stopServer")} onClick={stop}>
					<StopIcon />
				</RailButton>
				<RailButton disabled={action.pending} label={t("restartServer")} onClick={start}>
					<RestartAltIcon />
				</RailButton>
			</>
		) : state === "stopped" ? (
			<RailButton disabled={action.pending} label={t("startServer")} onClick={start}>
				<PlayIcon />
			</RailButton>
		) : state === "not-installed" ? (
			<RailButton disabled={action.pending} label={t("install")} onClick={install}>
				<InstallIcon />
			</RailButton>
		) : null;
	return (
		<div
			className={styles.railBox}
			data-state={state}
			data-vscode-rail-box=""
			title={status.error === "" ? undefined : status.error}
		>
			<div className={styles.railHead}>
				<span aria-hidden="true" className={styles.railDot} data-state={state} />
				<span className={styles.railName}>{t("railTitle")}</span>
				<span className={styles.railActions}>{controls}</span>
			</div>
			<div className={styles.railDetail}>
				<span data-vscode-rail-state={state}>{stateLabel}</span>
				{state === "running" ? (
					<span data-vscode-rail-metrics="">
						{t("railUsage", formatCpu(status.cpuPercent), formatBytes(status.memoryBytes))}
					</span>
				) : null}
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

function PlayIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" focusable="false" height={16} viewBox="0 0 16 16" width={16}>
			<path d="M5 3.2v9.6L12.4 8 5 3.2Z" />
		</svg>
	);
}

function StopIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" focusable="false" height={16} viewBox="0 0 16 16" width={16}>
			<rect height="8.4" rx="1.6" width="8.4" x="3.8" y="3.8" />
		</svg>
	);
}

function InstallIcon() {
	return (
		<svg aria-hidden="true" fill="currentColor" focusable="false" height={16} viewBox="0 0 16 16" width={16}>
			<path d="M7.2 2.5h1.6v5.1l2.5-2.5 1.1 1.1L8 10.5 3.6 6.2l1.1-1.1 2.5 2.5V2.5ZM3 12.2h10v1.5H3v-1.5Z" />
		</svg>
	);
}
