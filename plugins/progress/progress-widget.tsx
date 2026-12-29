// The progress pane: a side entry of a session's area, shown to the right of the chat like other widgets. It opens
// beside the transcript automatically while the session has actions (without taking the focus), and is also in the
// session area's "+" menu. It draws nothing until the progress tools thing in effect at the session has update on.

import { Heading } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { inEffectOf, useHeld, useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import {
	PROGRESS_UPDATE_SWITCH,
	type ProgressAction,
	ProgressOf,
	type ProgressStatus,
	type ProgressToolsId,
	ProgressToolsKind,
} from "./contract.ts";
import { ArrowRightAltIcon, STATUS_ICONS } from "./icons.tsx";
import { messages } from "./messages.ts";
import styles from "./progress.module.css";

/** What the widget reads of a session's progress. */
const ACTIONS = ["actions"] as const;
/** What it reads of the progress tools thing in effect to see its switch. */
const TOOL_READ = ["disabled"] as const;

const STATUS_LABELS: Readonly<
	Record<ProgressStatus, "statusConsidering" | "statusPlanned" | "statusInProgress" | "statusDone" | "statusFailed">
> = {
	considering: "statusConsidering",
	planned: "statusPlanned",
	in_progress: "statusInProgress",
	done: "statusDone",
	failed: "statusFailed",
};

/** A session's progress as the page shows it: whether it is switched on here, and its actions (live). */
export function useSessionProgress(session: SessionId): {
	readonly enabled: boolean;
	readonly actions: readonly ProgressAction[];
} {
	const listed = useThings(session, { kind: ProgressToolsKind });
	const row = listed.kind === "ready" ? inEffectOf(listed.rows, ProgressToolsKind.name) : undefined;
	const tool = useThing(
		ProgressToolsKind,
		session,
		row === undefined ? undefined : (row.thing as ProgressToolsId),
		TOOL_READ,
	);
	const progress = useHeld(ProgressOf, { session }, ACTIONS);
	const enabled =
		listed.kind === "ready" &&
		row !== undefined &&
		tool.kind === "ready" &&
		!tool.held.data.disabled.includes(PROGRESS_UPDATE_SWITCH);
	const actions = progress.kind === "ready" ? progress.held.data.actions : [];
	return { enabled, actions };
}

/** The pane's body: the widget with its actions, or a quiet line while there are none or it is switched off here. */
export function ProgressPaneView({ session }: { readonly session: SessionId }) {
	const { t } = useMessages(messages);
	const { enabled, actions } = useSessionProgress(session);
	if (!enabled) {
		return (
			<p className={styles.empty} data-progress-empty="disabled">
				{t("disabled")}
			</p>
		);
	}
	if (actions.length === 0) {
		return (
			<p className={styles.empty} data-progress-empty="empty">
				{t("empty")}
			</p>
		);
	}
	return (
		<div className={styles.pane} data-progress-pane={session}>
			<ProgressView actions={actions} heading={false} session={session} />
		</div>
	);
}

/**
 * The side entry's commands component (mounted while a session with an area shows): opens the progress pane beside
 * the chat the first time actions appear, without taking the focus or moving the address. If the person closes it
 * while actions remain, it is not reopened until the list is empty again (or the page loads anew).
 */
export function ProgressAutoOpen({
	session,
	open,
}: {
	readonly session: SessionId;
	readonly open: (value?: undefined, options?: { readonly focus?: boolean }) => void;
}) {
	const { enabled, actions } = useSessionProgress(session);
	const opened = useRef(false);
	const active = enabled && actions.length > 0;
	useEffect(() => {
		if (!active) {
			opened.current = false;
			return;
		}
		if (opened.current) return;
		opened.current = true;
		open(undefined, { focus: false });
	}, [active, open]);
	return null;
}

/** The widget's look alone: the numbered actions with their status icons and optional notes. */
export function ProgressView({
	actions,
	session,
	heading = true,
}: {
	readonly actions: readonly ProgressAction[];
	readonly session?: SessionId;
	readonly heading?: boolean;
}) {
	const { t } = useMessages(messages);
	if (actions.length === 0) return null;
	return (
		<section aria-label={t("widgetLabel")} className={styles.widget} data-progress-widget={session ?? ""}>
			{heading ? (
				<Heading className={styles.title} level={3} size={6}>
					{t("title")}
				</Heading>
			) : null}
			<div className={styles.panel}>
				<ol className={styles.list} data-progress-list="">
					{actions.map((action) => {
						const Icon = STATUS_ICONS[action.status];
						return (
							<li
								className={styles.row}
								data-progress-action={action.number}
								data-progress-status={action.status}
								key={action.number}
							>
								<span className={styles.number} data-progress-number="">
									{action.number}
								</span>
								<span
									aria-label={t(STATUS_LABELS[action.status])}
									className={`${styles.icon}${action.status === "in_progress" ? ` ${styles.spin}` : ""}`}
									role="img"
								>
									<Icon />
								</span>
								<span className={styles.body}>
									<span className={styles.text} data-progress-text="">
										{action.text}
									</span>
									{action.note === "" ? null : (
										<span className={styles.noteRow}>
											<span aria-hidden="true" className={styles.arrow}>
												<ArrowRightAltIcon />
											</span>
											<span className={styles.note} data-progress-note="">
												{action.note}
											</span>
										</span>
									)}
								</span>
							</li>
						);
					})}
				</ol>
			</div>
		</section>
	);
}
