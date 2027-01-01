// The VS Code app: at home a folder picker with recents (and the install button while code-server is missing), and
// at an open piece the embedded editor. Access is the page's `Vscode { workspace }` object (Use on This device at the
// place: Editor there), and its refusal or the install status live.

import { Button, Heading, Stack, Text } from "@earendil-works/elanor-react";
import { formatBytes, PI_WORKSPACE, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type AppProps,
	ErrorLine,
	InputRow,
	NotAvailable,
	useAction,
	useHeld,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useChrome } from "@earendil-works/pi-roam/v1/web/chrome";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Vscode, type VscodeStatus } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./vscode.module.css";
import { VscodeFrame } from "./vscode-frame.tsx";
import { VscodePill } from "./vscode-pill.tsx";
import { openRoute, type VscodeRouteValue } from "./vscode-route.ts";

const INFO = ["info"] as const;
const READ = ["status", "machine"] as const;
const RECENTS_KEY = "sbesselsen.vscode.recents";

export function VscodeAppView({ root, focus, route }: AppProps<VscodeRouteValue>) {
	const wantPi = root === null && focus?.kind !== "workspace";
	const pi = useWorkspace(wantPi ? PI_WORKSPACE : undefined, INFO);
	if (wantPi) {
		if (pi.kind === "unavailable")
			return (
				<ChromeOn>
					<NotAvailable />
				</ChromeOn>
			);
		if (pi.kind === "failed")
			return (
				<ChromeOn>
					<ErrorLine text={pi.error} />
				</ChromeOn>
			);
	}
	const piId = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const workspace = focus?.kind === "workspace" ? focus.workspace : (root ?? piId);
	if (workspace === undefined) return <ChromeOn>{null}</ChromeOn>;
	return <VscodeAppReady key={workspace} workspace={workspace} route={route} />;
}

function VscodeAppReady({
	workspace,
	route,
}: {
	readonly workspace: WorkspaceId;
	readonly route: AppProps<VscodeRouteValue>["route"];
}) {
	const { t } = useMessages(messages);
	const hold = useHeld(Vscode, { workspace }, READ);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	// The ribbon is hidden while the editor frame is (or is about to be) drawn; the start and install screens keep it.
	const framing =
		route.value.kind === "open" &&
		(hold.kind === "loading" || (hold.kind === "ready" && hold.held.data.status.installed));
	useChrome(!framing);
	const [folderInput, setFolderInput] = useState("");
	const [folderError, setFolderError] = useState<string>();
	const [picking, setPicking] = useState(false);
	const [recents, setRecents] = useState<string[]>(() => loadRecents());
	const install = () => {
		if (hold.kind !== "ready") return;
		void action.run((ctx) => hold.held.plain.install({}, ctx));
	};
	const checked = useRef(false);
	const rescan = hold.kind === "ready" ? hold.held.plain.rescan : undefined;
	const rescanMissing = hold.kind === "ready" && !hold.held.data.status.installed && !hold.held.data.status.installing;
	useEffect(() => {
		if (!rescanMissing || rescan === undefined || checked.current) return;
		checked.current = true;
		void action.run((ctx) => rescan({}, ctx));
	}, [rescanMissing, rescan, action.run]);
	const openFolder = (folder: string) => {
		const trimmed = folder.trim();
		if (trimmed === "") {
			setFolderError(t("missingFolder"));
			return;
		}
		setFolderError(undefined);
		setRecents((before) => saveRecents([trimmed, ...before.filter((one) => one !== trimmed)].slice(0, 8)));
		route.go(openRoute(trimmed));
	};
	const stopServer = () => {
		if (hold.kind !== "ready") return;
		void action.run((ctx) => hold.held.plain.stop({}, ctx));
	};
	const startServer = () => {
		if (hold.kind !== "ready") return;
		void action.run((ctx) => hold.held.plain.restart({}, ctx));
	};

	if (hold.kind === "loading") {
		return (
			<div className={styles.app}>
				<div className={styles.start}>
					<Text>{t("loading")}</Text>
				</div>
			</div>
		);
	}
	if (hold.kind === "unavailable") {
		return (
			<div className={styles.start}>
				<Text data-vscode-no-access="">{t("noAccess")}</Text>
			</div>
		);
	}
	if (hold.kind === "failed") {
		return (
			<div className={styles.start}>
				<Text data-vscode-no-access="">{t("noAccess")}</Text>
				<ErrorLine text={hold.error} />
			</div>
		);
	}
	const { status, machine } = hold.held.data;
	const installPanel = (
		<InstallPanel actionError={action.error} onInstall={install} pending={action.pending} status={status} />
	);
	if (route.value.kind === "open") {
		const open = route.value;
		return (
			<div className={styles.app}>
				{status.installed ? (
					<div className={styles.frameShell}>
						<VscodeFrame
							open={{
								folder: open.folder,
								...(open.file === "" ? {} : { file: open.file }),
								...(open.line > 0 ? { line: open.line } : {}),
								...(open.column > 0 ? { column: open.column } : {}),
								...(open.primary === "" ? {} : { primary: open.primary }),
								...(open.secondary === "" ? {} : { secondary: open.secondary }),
							}}
							workspace={workspace}
						/>
						<VscodePill />
					</div>
				) : (
					<div className={styles.start}>{installPanel}</div>
				)}
			</div>
		);
	}
	return (
		<div className={styles.start}>
			<Heading level={2}>{t("appTitle")}</Heading>
			{status.installed ? (
				<>
					<InputRow
						data={{ "data-vscode-folder": "" }}
						label={t("folderLabel")}
						onChange={(value: string) => {
							setFolderInput(value);
							setFolderError(undefined);
						}}
						placeholder={t("folderPlaceholder")}
						value={folderInput}
					/>
					{folderError === undefined ? null : <ErrorLine text={folderError} />}
					<Stack direction="row" gap="small">
						<Button data-vscode-open="" onClick={() => openFolder(folderInput)}>
							{t("open")}
						</Button>
						<Button hierarchy="secondary" data-vscode-browse="" onClick={() => setPicking(true)}>
							{t("browse")}
						</Button>
					</Stack>
					<ServerControls
						onStart={startServer}
						onStop={stopServer}
						pending={action.pending}
						running={status.running}
					/>
					<Heading level={3}>{t("recents")}</Heading>
					<div className={styles.recents}>
						{recents.length === 0 ? (
							<Text>{t("noRecents")}</Text>
						) : (
							recents.map((folder) => (
								<button
									className={styles.recent}
									data-vscode-recent=""
									key={folder}
									onClick={() => openFolder(folder)}
									type="button"
								>
									{folder}
								</button>
							))
						)}
					</div>
					{picking ? (
						<FolderPicker
							machine={machine}
							onClose={() => setPicking(false)}
							onPick={(path) => {
								setPicking(false);
								openFolder(path);
							}}
							start={folderInput === "" ? undefined : folderInput}
							workspace={workspace}
						/>
					) : null}
				</>
			) : (
				installPanel
			)}
		</div>
	);
}

/** Shows the chrome while mounted: the app hides it only while the editor frame is up. */
function ChromeOn({ children }: { readonly children: ReactNode }) {
	useChrome(true);
	return <>{children}</>;
}

function ServerControls({
	running,
	pending,
	onStop,
	onStart,
}: {
	readonly running: boolean;
	readonly pending: boolean;
	readonly onStop: () => void;
	readonly onStart: () => void;
}) {
	const { t } = useMessages(messages);
	return (
		<Stack direction="row" gap="small">
			{running ? (
				<>
					<Button hierarchy="tertiary" data-vscode-stop="" pending={pending} onClick={onStop}>
						{t("stopServer")}
					</Button>
					<Button hierarchy="tertiary" data-vscode-restart="" pending={pending} onClick={onStart}>
						{t("restartServer")}
					</Button>
				</>
			) : (
				<Button data-vscode-start="" hierarchy="secondary" pending={pending} onClick={onStart}>
					{t("startServer")}
				</Button>
			)}
		</Stack>
	);
}

function InstallPanel({
	status,
	actionError,
	pending,
	onInstall,
}: {
	readonly status: VscodeStatus;
	readonly actionError: string | undefined;
	readonly pending: boolean;
	readonly onInstall: () => void;
}) {
	const { t } = useMessages(messages);
	const total = status.total > 0 ? formatBytes(status.total) : "";
	return (
		<Stack gap="small" data-vscode-install="">
			<Heading level={3}>{t("notInstalledTitle")}</Heading>
			<Text>{t("notInstalledBody")}</Text>
			{status.installing ? (
				<Text data-vscode-progress="">{t("installing", formatBytes(status.received), total)}</Text>
			) : (
				<Button data-vscode-install-button="" pending={pending} onClick={onInstall}>
					{t("install")}
				</Button>
			)}
			{status.error === "" ? null : (
				<>
					<Text>{t("installFailed")}</Text>
					<ErrorLine text={status.error} />
				</>
			)}
			{actionError === undefined ? null : <ErrorLine text={actionError} />}
		</Stack>
	);
}

function loadRecents(): string[] {
	try {
		const raw = localStorage.getItem(RECENTS_KEY);
		if (raw === null) return [];
		const parsed = JSON.parse(raw) as unknown;
		return Array.isArray(parsed) ? parsed.filter((one): one is string => typeof one === "string").slice(0, 8) : [];
	} catch {
		return [];
	}
}

function saveRecents(recents: string[]): string[] {
	try {
		localStorage.setItem(RECENTS_KEY, JSON.stringify(recents));
	} catch {}
	return recents;
}
