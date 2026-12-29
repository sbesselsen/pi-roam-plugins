// The embedded VS Code editor: holds `Vscode { workspace }`, asks it for a one-time entry address for the folder (and
// file or diff), and renders code-server in a frame of Pi's own origin. The server sets the gateway cookie on the
// entry redirect; the frame's requests and WebSocket ride it.

import { Stack, Text } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, type Held, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef, useState } from "react";
import { Vscode } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./vscode.module.css";

/** What to open in the frame. */
export type FrameOpen = {
	readonly folder: string;
	readonly file?: string | undefined;
	readonly line?: number | undefined;
	readonly column?: number | undefined;
	readonly primary?: string | undefined;
	readonly secondary?: string | undefined;
};

/** The status the frame reads first: without code-server installed there is nothing to load. */
const READ = ["status"] as const;

type VscodeHeld = Held<typeof Vscode, typeof READ>;

export function VscodeFrame({
	workspace,
	open,
	reloadKey = 0,
}: {
	readonly workspace: WorkspaceId;
	readonly open: FrameOpen;
	readonly reloadKey?: number;
}) {
	const { t } = useMessages(messages);
	const hold = useHeld(Vscode, { workspace }, READ);
	switch (hold.kind) {
		case "loading":
			return <Text>{t("loading")}</Text>;
		case "unavailable":
			return (
				<Stack gap="small">
					<Text>{t("noAccess")}</Text>
				</Stack>
			);
		case "failed":
			return (
				<Stack gap="small">
					<Text>{t("noAccess")}</Text>
					<ErrorLine text={hold.error} />
				</Stack>
			);
		case "ready":
			return <ReadyFrame held={hold.held} open={open} reloadKey={reloadKey} />;
	}
}

function ReadyFrame({
	held,
	open,
	reloadKey,
}: {
	readonly held: VscodeHeld;
	readonly open: FrameOpen;
	readonly reloadKey: number;
}) {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const openRef = useRef(held.plain.open);
	openRef.current = held.plain.open;
	const overlapRef = useRef(action.overlap);
	overlapRef.current = action.overlap;
	const [url, setUrl] = useState<string>();
	const [error, setError] = useState<string>();
	const { folder, file, line, column, primary, secondary } = open;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `reloadKey` asks for a fresh entry address.
	useEffect(() => {
		let cancelled = false;
		setUrl(undefined);
		setError(undefined);
		const request = {
			folder,
			host: location.host,
			...(file === undefined || file === "" ? {} : { file }),
			...(line === undefined || line < 1 ? {} : { line }),
			...(column === undefined || column < 1 ? {} : { column }),
			...(primary === undefined || primary === "" ? {} : { primary }),
			...(secondary === undefined || secondary === "" ? {} : { secondary }),
		};
		void overlapRef
			.current((ctx) => openRef.current(request, ctx))
			.then((result) => {
				if (cancelled) return;
				if (result.kind === "done") setUrl(result.value.url);
				else setError(result.error);
			});
		return () => {
			cancelled = true;
		};
	}, [folder, file, line, column, primary, secondary, reloadKey]);
	if (error !== undefined) {
		return (
			<Stack gap="small">
				<Text>{t("openFailed")}</Text>
				<ErrorLine text={error} />
			</Stack>
		);
	}
	if (url === undefined) return <Text>{t("loading")}</Text>;
	return (
		<div className={styles.frameWrap}>
			<iframe allow="clipboard-read; clipboard-write" className={styles.frame} src={url} title={t("appTitle")} />
		</div>
	);
}
