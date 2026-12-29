// The plugin's texts people read: the sidebar widget, the agent tools settings and its switches.

import { progressPlugin } from "./plugin.ts";

export const messages = progressPlugin.messages({
	en: {
		kindTitle: "Progress",
		toolsNote: "Your session's agent keeps a numbered progress list of its work beside the chat.",
		toolsHidden: "Disabled here: no progress widget or progress updates for agents here and below.",
		toolUpdate: "Update progress",
		toolUpdateLine: "The agent updates the sidebar list as it plans and works.",
		widgetLabel: "Agent progress",
		title: "Progress",
		empty: "No actions yet. The agent's progress will show here as it works.",
		disabled: "Progress is switched off here.",
		statusConsidering: "Considering",
		statusPlanned: "Planned",
		statusInProgress: "In progress",
		statusDone: "Done",
		statusFailed: "Failed",
	},
	de: {
		kindTitle: "Fortschritt",
		toolsNote: "Der Agent deiner Sitzung führt neben dem Chat eine nummerierte Fortschrittsliste seiner Arbeit.",
		toolsHidden:
			"Hier deaktiviert: kein Fortschritts-Widget und keine Fortschritts-Updates für Agenten hier und darunter.",
		toolUpdate: "Fortschritt aktualisieren",
		toolUpdateLine: "Der Agent aktualisiert die Liste in der Seitenleiste, während er plant und arbeitet.",
		widgetLabel: "Fortschritt des Agenten",
		title: "Fortschritt",
		empty: "Noch keine Aktionen. Der Fortschritt des Agenten erscheint hier, während er arbeitet.",
		disabled: "Fortschritt ist hier deaktiviert.",
		statusConsidering: "Wird erwogen",
		statusPlanned: "Geplant",
		statusInProgress: "In Arbeit",
		statusDone: "Erledigt",
		statusFailed: "Fehlgeschlagen",
	},
});
