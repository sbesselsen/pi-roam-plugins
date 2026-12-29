// The progress widget's look in a real browser page: numbered actions, their five status icons, and status notes.

import assert from "node:assert/strict";
import { it } from "node:test";
import { componentPage } from "@earendil-works/pi-roam/v1/testing/component";
import { ProgressView } from "../progress-widget.tsx";

it("draws numbered actions with status icons and notes", async () => {
	const page = await componentPage({ as: "owner" });
	page.render(
		<ProgressView
			actions={[
				{ number: 1, text: "Weigh the options", status: "considering", note: "" },
				{ number: 2, text: "Write the code", status: "planned", note: "" },
				{ number: 3, text: "Run the tests", status: "in_progress", note: "" },
				{ number: 4, text: "Check the page", status: "done", note: "All green." },
				{ number: 5, text: "Try the network", status: "failed", note: "Timed out." },
			]}
		/>,
	);
	await page.screen.findByText("Weigh the options");
	const rows = [...document.querySelectorAll("[data-progress-action]")];
	assert.deepEqual(
		rows.map((row) => row.getAttribute("data-progress-action")),
		["1", "2", "3", "4", "5"],
	);
	assert.equal(rows[0]?.querySelector("[data-progress-number]")?.textContent, "1");
	assert.equal(rows[3]?.querySelector("[data-progress-note]")?.textContent, "All green.");
	assert.equal(rows[4]?.querySelector("[data-progress-note]")?.textContent, "Timed out.");
	const icons = [...document.querySelectorAll("[data-progress-widget] [role=img]")].map((node) =>
		node.getAttribute("aria-label"),
	);
	assert.deepEqual(icons, ["Considering", "Planned", "In progress", "Done", "Failed"]);
});
