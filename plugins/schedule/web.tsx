// The schedule on the page: its view (status, prompt, the last run with a link to the session it made, Pause/Resume
// and Run now for those who may manage it) and its make form (a prompt, and once in some minutes or a cron rule with
// its time zone). The plugin's texts come with it.

import { Button, Link, Stack, Text, TextArea } from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	CalendarMonthIcon,
	ErrorLine,
	InputRow,
	type MakeProps,
	PickRow,
	RowList,
	RowNote,
	type ThingViewProps,
	thingPage,
	useAction,
	useLinks,
	useMakeState,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { useMemo, useState } from "react";
import { type ScheduleInput, ScheduleKind, type ScheduleTiming, ScheduleView } from "./contract.ts";
import { isTimeZone, localTimeZone, parseCron } from "./cron.ts";
import { messages } from "./messages.ts";

/** What the view reads of a schedule. */
const READ = ["prompt", "timing", "nextAt", "enabled", "lastRunAt", "lastSession", "lastError"] as const;

export default defineFacet((_host, self) => {
	thingPage(self, ScheduleKind, {
		title: messages.message("kindTitle"),
		icon: CalendarMonthIcon,
		make: { component: ScheduleMake },
		views: [
			{ id: ScheduleView, title: messages.message("view"), area: "main", component: ScheduleScreen, read: READ },
		],
	});
	self.contribute(Translations, messages.translations);
});

/** The make form: a prompt, and when (in some minutes, or a cron rule in a time zone). */
function ScheduleMake({ onState, prefill }: MakeProps<ScheduleInput>) {
	const { t } = useMessages(messages);
	const [prompt, setPrompt] = useState(prefill?.prompt ?? "");
	const [mode, setMode] = useState<"once" | "cron">(prefill?.timing?.kind === "cron" ? "cron" : "once");
	const [minutes, setMinutes] = useState("15");
	const [cron, setCron] = useState(prefill?.timing?.kind === "cron" ? prefill.timing.cron : "0 20 * * 1");
	const [tz, setTz] = useState("");
	const options = useMemo(
		() => [
			{ value: "once" as const, label: t("makeOnce") },
			{ value: "cron" as const, label: t("makeRepeating") },
		],
		[t],
	);
	useMakeState(onState, () => {
		if (prompt.trim() === "") return { kind: "missing", line: t("makeMissingPrompt") };
		if (mode === "once") {
			const count = Number(minutes);
			if (!Number.isInteger(count) || count < 1 || count > 525_600)
				return { kind: "missing", line: t("makeMissingIn") };
			const timing: ScheduleTiming = { kind: "once", at: Date.now() + count * 60_000 };
			return { kind: "ready", input: { prompt: prompt.trim(), timing } };
		}
		const expression = cron.trim();
		try {
			parseCron(expression);
		} catch {
			return { kind: "missing", line: t("makeMissingCron") };
		}
		const zone = tz.trim() === "" ? localTimeZone() : tz.trim();
		if (!isTimeZone(zone)) return { kind: "missing", line: t("makeMissingTz") };
		const timing: ScheduleTiming = { kind: "cron", cron: expression, tz: zone };
		return { kind: "ready", input: { prompt: prompt.trim(), timing } };
	}, [prompt, mode, minutes, cron, tz, t]);
	return (
		<div data-schedule-make="">
			<TextArea
				aria-label={t("makePrompt")}
				onValueChange={setPrompt}
				placeholder={t("makePromptPlaceholder")}
				value={prompt}
			/>
			<RowList>
				<PickRow
					data={{ "data-schedule-mode": "" }}
					label={t("makeWhen")}
					onPick={(next) => setMode(next)}
					options={options}
					presentation="dropdown"
					value={mode}
				/>
				{mode === "once" ? (
					<InputRow
						data={{ "data-schedule-minutes": "" }}
						label={t("makeInMinutes")}
						onChange={setMinutes}
						value={minutes}
					/>
				) : (
					<>
						<InputRow
							data={{ "data-schedule-cron": "" }}
							label={t("makeCron")}
							onChange={setCron}
							placeholder={t("makeCronPlaceholder")}
							value={cron}
						/>
						<InputRow
							data={{ "data-schedule-tz": "" }}
							label={t("makeTimezone")}
							onChange={setTz}
							placeholder={t("makeTimezonePlaceholder")}
							value={tz}
						/>
						<RowNote>{t("makeCronNote")}</RowNote>
					</>
				)}
			</RowList>
		</div>
	);
}

/** A schedule: its status, its prompt, its last run, and for those who may manage it Pause/Resume and Run now. */
function ScheduleScreen({ held }: ThingViewProps<typeof ScheduleKind, typeof READ>) {
	const { prompt, timing, nextAt, enabled, lastRunAt, lastSession, lastError } = held.data;
	const write = held.can.write;
	const action = useAction(held);
	const links = useLinks();
	const { t } = useMessages(messages);
	const zone = timing.kind === "cron" ? timing.tz : localTimeZone();
	const when = (at: number) => formatWhen(at, zone);
	const status =
		nextAt <= 0
			? t("statusDone")
			: !enabled
				? t("statusPaused", when(nextAt))
				: timing.kind === "once"
					? t("statusOnce", when(nextAt))
					: t("statusCron", timing.cron, when(nextAt));
	return (
		<Stack gap="small" data-schedule="">
			<Text data-schedule-status={nextAt <= 0 ? "done" : enabled ? "on" : "paused"}>{status}</Text>
			<Text data-schedule-prompt="">{prompt}</Text>
			<Text data-schedule-last-run="">
				{t("lastRun")}: {lastRunAt > 0 ? when(lastRunAt) : t("never")}
			</Text>
			{lastSession !== null ? (
				<Link data-schedule-session="" href={links.href({ kind: "workspace", workspace: lastSession })}>
					{t("openSession")}
				</Link>
			) : null}
			{lastError !== "" ? (
				<Text data-schedule-last-error="">
					{t("lastError")}: {lastError}
				</Text>
			) : null}
			{write === undefined ? (
				<Text>{t("readOnly")}</Text>
			) : (
				<Stack gap="small">
					{enabled ? (
						<Button
							data-schedule-pause=""
							pending={action.pending}
							onClick={() => action.run((ctx) => write.setEnabled({ enabled: false }, ctx))}
						>
							{t("pause")}
						</Button>
					) : timing.kind === "cron" || nextAt > 0 ? (
						<Button
							data-schedule-resume=""
							pending={action.pending}
							onClick={() => action.run((ctx) => write.setEnabled({ enabled: true }, ctx))}
						>
							{t("resume")}
						</Button>
					) : null}
					<Button
						data-schedule-run=""
						pending={action.pending}
						onClick={() => action.run((ctx) => write.runNow({}, ctx))}
					>
						{t("runNow")}
					</Button>
				</Stack>
			)}
			<ErrorLine text={action.error} />
		</Stack>
	);
}

/** `at` as a date and time in `tz`, as the page's language writes it. */
function formatWhen(at: number, tz: string): string {
	try {
		return new Intl.DateTimeFormat(undefined, { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(at);
	} catch {
		return new Date(at).toLocaleString();
	}
}
