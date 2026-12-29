// The page facet: replaces the coding rail's foot with one that has a small box above its buttons, showing Pi's live
// "Today" spend and the OpenRouter account's remaining credit on a single line. Today's part opens its breakdown
// popover; the day is the reader's local day and re-holds at midnight. The buttons are the built-in foot's.

import { IconButton, type IconButtonProps, Sidebar, Tooltip } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	Components,
	componentOf,
	DockToRightIcon,
	homePath,
	InboxIcon,
	PiMark,
	Popover,
	SettingsIcon,
	useHeld,
	useLinkHref,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type RailFootModel, RailFootView } from "@earendil-works/pi-roam/v1/web/coding";
import { type ComponentType, type ReactNode, useEffect, useState } from "react";
import { VscodeRailBox } from "../vscode/contract.web.ts";
import { type Costs, type DayKey, OpenRouterCredit, TodayUsage } from "./contract.ts";
import { dayKey, msUntilNextDay } from "./day.ts";
import { costFigure, messages } from "./messages.ts";
import styles from "./usage.module.css";

/** What the counter reads of `TodayUsage`. */
const READ = ["costs", "sessions"] as const;
/** What the OpenRouter part reads of `OpenRouterCredit`. */
const OPENROUTER_READ = ["credit"] as const;

export default defineFacet((_host, self) => {
	self.contribute(Components, [componentOf(RailFootView, UsageRailFoot, { replaces: true })]);
	self.contribute(Translations, messages.translations);
});

/** The rail's foot: our one-line usage box above the built-in buttons. */
function UsageRailFoot({ model }: { readonly model: RailFootModel }) {
	const { t } = useMessages(messages);
	const href = useLinkHref();
	const { frame, settings, inbox, things } = model;
	const compact = frame.kind === "sidebar" && frame.collapsed;
	const side = compact ? "inline-end" : "top";
	const inboxButton =
		inbox === undefined ? null : (
			<ToolButton
				aria-current={inbox.pressed ? "page" : undefined}
				aria-pressed={inbox.pressed}
				data-coding-inbox-entry=""
				label={inbox.label}
				onClick={inbox.toggle}
				side={side}
				tip={inbox.tip}
			>
				<span className={styles.inboxGlyph}>
					<InboxIcon />
					{inbox.waiting ? (
						<span aria-hidden="true" className={styles.inboxDot} data-coding-inbox-badge="" />
					) : null}
				</span>
			</ToolButton>
		);
	const gear =
		settings === undefined ? null : (
			<ToolButton
				aria-pressed={settings.pressed}
				data-coding-pi-settings={settings.pressed ? "on" : "off"}
				label={t("settings")}
				onClick={settings.toggle}
				side={side}
			>
				<SettingsIcon />
			</ToolButton>
		);
	const mark = (
		<Tooltip.Root>
			<Tooltip.Trigger
				render={
					// biome-ignore lint/a11y/useAnchorContent: the trigger renders the mark inside it; the label names it.
					<a aria-label={t("home")} className={styles.footMark} data-coding-pi-mark="" href={href(homePath([]))} />
				}
			>
				<PiMark size={20} />
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner side={side}>
					<Tooltip.Popup data-coding-tip="">{t("home")}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
	const ThingsIcon = THINGS_ICONS[things.shown];
	return (
		<div className={styles.foot} data-coding-rail-foot="" data-compact={compact ? "" : undefined}>
			{compact ? null : <CombinedUsage />}
			{compact ? null : <VscodeRailBox />}
			<div className={styles.footButtons}>
				{compact ? null : mark}
				{compact ? inboxButton : null}
				{compact ? gear : null}
				{frame.kind === "sidebar" ? <Collapse collapsed={compact} /> : null}
				{compact ? mark : null}
				{compact ? null : inboxButton}
				{compact ? null : (
					<ToolButton
						data-coding-things-switch={things.shown}
						label={t(TURN[things.shown].label)}
						onClick={() => things.show(TURN[things.shown].next)}
						side="top"
					>
						<ThingsIcon />
					</ToolButton>
				)}
				{compact ? null : gear}
			</div>
		</div>
	);
}

/** The one-line box: Pi's Today amount and OpenRouter's remaining credit. */
function CombinedUsage() {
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
		<div className={styles.box} data-usage-footer="">
			<div className={styles.row}>
				{costs !== null && sessions !== null ? (
					<TodayPart costs={costs} day={day} sessions={sessions} />
				) : (
					<span className={styles.item} data-usage-today={day} data-usage-today-loading="">
						<span className={styles.label}>{t("today")}</span>
						<span className={styles.amount}>{t("loading")}</span>
					</span>
				)}
				<span aria-hidden="true" className={styles.sep}>
					·
				</span>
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

/** The rail's icon-only foot actions: the same accessible name and tooltip, unless the name carries a count. */
function ToolButton({
	label,
	tip = label,
	side,
	children,
	...props
}: Omit<IconButtonProps, "children" | "density"> & {
	readonly label: string;
	readonly tip?: string;
	readonly side: "top" | "bottom" | "inline-end";
	readonly children: ReactNode;
}) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger render={<IconButton aria-label={label} density="compact" {...props} />}>
				{children}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner side={side}>
					<Tooltip.Popup data-coding-tip="">{tip}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

/** Keep the same trigger focused when the sidebar opens or closes. */
function Collapse({ collapsed }: { readonly collapsed: boolean }) {
	const { t } = useMessages(messages);
	return (
		<Sidebar.Trigger
			aria-expanded={!collapsed}
			aria-label={t(collapsed ? "expandRail" : "collapseRail")}
			// biome-ignore lint/a11y/useValidAriaValues: omit Elanor’s default toggle state; this disclosure announces aria-expanded instead.
			aria-pressed={undefined}
			className={styles.collapse}
			data-coding-rail-collapse=""
		>
			<DockToRightIcon aria-hidden="true" />
		</Sidebar.Trigger>
	);
}

/** The things switch's turn from each state: none, content, all, none again. */
const TURN = {
	none: { next: "content", label: "showContent" },
	content: { next: "all", label: "showAllThings" },
	all: { next: "none", label: "hideThings" },
} as const satisfies Record<
	RailThings,
	{ readonly next: RailThings; readonly label: "showContent" | "showAllThings" | "hideThings" }
>;

type RailThings = RailFootModel["things"]["shown"];

/** The things switch's icons: one, two or three layers for none, content, all. */
const THINGS_ICONS: Readonly<Record<RailThings, ComponentType>> = {
	none: layers("M480 -216L144 -480L480 -744L816 -480ZM480 -308L698.9 -480L480 -652L261.1 -480Z"),
	content: layers(
		"M480 -312L144 -576L480 -840L816 -576ZM480 -404L698.9 -576L480 -748L261.1 -576ZM480 -120L144 -384L202 -430L480 -211.6L758 -430L816 -384Z",
	),
	all: layers(
		"M480 -394L180 -630L480 -866L780 -630ZM480 -486L663.1 -630L480 -774L296.9 -630ZM480 -244L180 -480L238 -526L480 -335.6L722 -526L780 -480ZM480 -94L180 -330L238 -376L480 -185.6L722 -376L780 -330Z",
	),
};

/** An icon of `path`, on Material's 960 grid. */
function layers(path: string): ComponentType {
	return function LayersIcon() {
		return (
			<svg aria-hidden="true" fill="currentColor" focusable="false" height={20} viewBox="0 -960 960 960" width={20}>
				<path d={path} />
			</svg>
		);
	};
}
