// The page facet: the coding rail's Usage box at the bottom of the sidebar (a `CodingRailSections` body group after
// Archive), shaped like the VS Code server box: a euro sign and title, then Pi's live "Today" spend and the OpenRouter
// account's remaining credit on the detail line. Today's part opens its breakdown popover; the day is the reader's local
// day and re-holds at midnight.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Popover, useHeld, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { type ReactNode, useEffect, useState } from "react";
import { type Costs, type DayKey, OpenRouterCredit, TodayUsage } from "./contract.ts";
import { dayKey, msUntilNextDay } from "./day.ts";
import { costFigure, messages } from "./messages.ts";
import { usagePlugin } from "./plugin.ts";
import styles from "./usage.module.css";

/** What the counter reads of `TodayUsage`. */
const READ = ["costs", "sessions"] as const;
/** What the OpenRouter part reads of `OpenRouterCredit`. */
const OPENROUTER_READ = ["credit"] as const;

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ slot: "body", part: usagePlugin.id("rail-box"), order: 91, component: UsageRailBox },
	]);
	self.contribute(Translations, messages.translations);
});

/** The sidebar's box, shaped like the VS Code server box: a euro sign and title, then Today and Credit on the detail line. */
function UsageRailBox() {
	const { t } = useMessages(messages);
	const day = useToday();
	const todayHold = useHeld(TodayUsage, { day }, READ);
	const creditHold = useHeld(OpenRouterCredit, {}, OPENROUTER_READ);
	const todayMissing = todayHold.kind === "unavailable" || todayHold.kind === "failed";
	const creditMissing = creditHold.kind === "unavailable" || creditHold.kind === "failed";
	if (todayMissing && creditMissing) return null;
	const costs = todayHold.kind === "ready" ? todayHold.held.data.costs : null;
	const sessions = todayHold.kind === "ready" ? todayHold.held.data.sessions : null;
	const remaining =
		creditHold.kind === "ready" && creditHold.held.data.credit !== null
			? creditHold.held.data.credit.remaining
			: null;
	return (
		<div className={styles.box} data-usage-rail-box="">
			<div className={styles.head}>
				<span aria-hidden="true" className={styles.euro}>
					€
				</span>
				<span className={styles.name}>{t("railTitle")}</span>
			</div>
			<div className={styles.detail}>
				{costs !== null && sessions !== null ? (
					<TodayPart costs={costs} day={day} sessions={sessions} />
				) : (
					<span className={styles.item} data-usage-today={day} data-usage-today-loading="">
						<span className={styles.label}>{t("today")}</span>
						<span className={styles.amount}>{t("loading")}</span>
					</span>
				)}
				<span className={styles.item} data-openrouter-credit={remaining ?? ""}>
					<span className={styles.label}>{t("credit")}</span>
					<span className={styles.amount} data-openrouter-credit-amount="">
						{remaining === null ? t("loading") : t("money", remaining)}
					</span>
				</span>
			</div>
		</div>
	);
}

/** Today's amount as the trigger of its breakdown popover. */
function TodayPart({
	costs,
	sessions,
	day,
}: {
	readonly costs: Costs;
	readonly sessions: number;
	readonly day: DayKey;
}) {
	const { t } = useMessages(messages);
	const popup = usePopup();
	return (
		<Popover.Root popup={popup}>
			<Popover.Trigger
				aria-label={t("todayName", costs.total)}
				className={styles.item}
				data-usage-today={day}
				data-usage-today-total={costs.total}
			>
				<span className={styles.label}>{t("today")}</span>
				<span className={styles.amount} data-usage-today-amount="">
					{costFigure(t, costs.total)}
				</span>
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="top" sideOffset={4}>
					<Popover.Popup className={styles.popup} data-usage-today-detail="">
						<Popover.Title className={styles.title}>{t("todayTitle")}</Popover.Title>
						<div className={styles.total} data-usage-today-detail-total="">
							{t("money", costs.total)}
						</div>
						<dl className={styles.parts}>
							<Part label={t("input")} value={costs.input} />
							<Part label={t("output")} value={costs.output} />
							<Part label={t("cacheRead")} value={costs.cacheRead} />
							<Part label={t("cacheWrite")} value={costs.cacheWrite} />
						</dl>
						<div className={styles.sessions} data-usage-today-sessions={sessions}>
							{t("sessions", sessions)}
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** One line of a breakdown. */
function DetailRow({ label, children }: { readonly label: string; readonly children: ReactNode }) {
	return (
		<div className={styles.part}>
			<dt>{label}</dt>
			<dd>{children}</dd>
		</div>
	);
}

/** One money line of the Today breakdown. */
function Part({ label, value }: { readonly label: string; readonly value: number }) {
	const { t } = useMessages(messages);
	return <DetailRow label={label}>{t("money", value)}</DetailRow>;
}

/** The reader's local day, re-read at each local midnight. */
function useToday(): DayKey {
	const [day, setDay] = useState<DayKey>(() => dayKey());
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let stopped = false;
		const arm = () => {
			if (stopped) return;
			timer = setTimeout(() => {
				setDay(dayKey());
				arm();
			}, msUntilNextDay() + 50);
		};
		arm();
		return () => {
			stopped = true;
			if (timer !== undefined) clearTimeout(timer);
		};
	}, []);
	return day;
}
