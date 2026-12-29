// The schedule's view in a page of a real browser on a real Pi (`componentPage`): shows the prompt and status; Pause
// and Resume switch; with Read alone the buttons are gone.
import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { waitFor } from "@testing-library/dom";
import { ScheduleKind, ScheduleView } from "../contract.ts";

it("shows a schedule, pauses and resumes it, and is read-only for a Viewer", async () => {
	const page = await componentPage({ as: "participant" });
	const schedule = await page.make(ScheduleKind, {
		name: "Lights",
		input: { prompt: "Turn off the lights.", timing: { kind: "once", at: Date.now() + 15 * 60_000 } },
	});
	page.show(schedule, ScheduleView);
	await page.screen.findByText("Turn off the lights.");
	await page.user.click(await page.screen.findByRole("button", { name: "Pause" }));
	await page.screen.findByText(/Paused/);
	await page.user.click(await page.screen.findByRole("button", { name: "Resume" }));
	await waitFor(() => assert.ok(page.screen.queryByText(/Runs once/) !== null));
	await page.setRole("viewer");
	await waitFor(() => assert.ok(page.screen.queryByRole("button", { name: "Pause" }) === null));
	await page.screen.findByText("Turn off the lights.");
});
