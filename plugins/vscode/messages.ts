// The plugin's texts people read: the app, the preview kind and view, and the errors shown in them.

import { vscodePlugin } from "./plugin.ts";

export const messages = vscodePlugin.messages({
	en: {
		app: "VS Code",
		appTitle: "VS Code",
		previewTitle: "VS Code view",
		tickReadPreview: "Read",
		// The app's start screen.
		openFolder: "Open folder",
		folderLabel: "Folder on This device",
		folderPlaceholder: "~/code/my-project",
		browse: "Browse…",
		open: "Open",
		recents: "Recent folders",
		noRecents: "No recent folders.",
		missingFolder: "Give a folder to open.",
		notInstalledTitle: "VS Code is not installed yet",
		notInstalledBody:
			"Install code-server on This device to use VS Code in the browser. It is installed for your user account, outside this Pi, and updates are left to you.",
		install: "Install code-server",
		installing: (received: string, total: string) =>
			total === "" ? `Downloading code-server… ${received}` : `Downloading code-server… ${received} of ${total}`,
		installed: "Installed",
		installFailed: "Installing code-server failed",
		retry: "Try again",
		// The mark floating over the editor frame.
		home: "Home",
		account: (name: string) => `${name}, your settings`,
		// The editor frame.
		stopServer: "Stop server",
		startServer: "Start server",
		restartServer: "Restart server",
		// The side bar's server box.
		railTitle: "VS Code server",
		railRunning: "Running",
		railUsage: (cpu: string, memory: string) => `${cpu} · ${memory}`,
		loading: "Opening VS Code…",
		openFailed: "VS Code could not be opened",
		openInNewTab: "Open in a new tab",
		openInVsCode: "Open in VS Code",
		cardShowing: "Preparing VS Code",
		cardShowed: "VS Code ready",
		// The preview view.
		previewEmpty: "Nothing to show in VS Code.",
		noAccess: "VS Code needs hands-on access to This device here: an Editor role at this place.",
		// Errors from the server.
		folderMissing: (path: string) => `“${path}” is not a folder on This device.`,
		fileMissing: (path: string) => `“${path}” is not a file on This device.`,
		notInstalledError: "code-server is not installed yet. Open VS Code and press Install code-server.",
		pathInvalid: "Give a full path or a path starting with ~/.",
		noFolder:
			"Say which folder on This device to show: this conversation works on no machine so it has no working folder.",
		needBothFiles: "Give both primary and secondary: the two files to compare.",
		needFile: "Give file, or both primary and secondary for a diff.",
	},
	de: {
		app: "VS Code",
		appTitle: "VS Code",
		previewTitle: "VS Code-Ansicht",
		tickReadPreview: "Lesen",
		openFolder: "Ordner öffnen",
		folderLabel: "Ordner auf diesem Gerät",
		folderPlaceholder: "~/code/mein-projekt",
		browse: "Durchsuchen…",
		open: "Öffnen",
		recents: "Zuletzt verwendete Ordner",
		noRecents: "Keine zuletzt verwendeten Ordner.",
		missingFolder: "Gib einen Ordner zum Öffnen an.",
		notInstalledTitle: "VS Code ist noch nicht installiert",
		notInstalledBody:
			"Installiere code-server auf diesem Gerät, um VS Code im Browser zu verwenden. Es wird für dein Benutzerkonto außerhalb dieses Pi installiert; Aktualisierungen liegen bei dir.",
		install: "code-server installieren",
		installing: (received: string, total: string) =>
			total === ""
				? `code-server wird heruntergeladen… ${received}`
				: `code-server wird heruntergeladen… ${received} von ${total}`,
		installed: "Installiert",
		installFailed: "Installieren von code-server fehlgeschlagen",
		retry: "Erneut versuchen",
		home: "Startseite",
		account: (name: string) => `${name}, deine Einstellungen`,
		stopServer: "Server stoppen",
		startServer: "Server starten",
		restartServer: "Server neu starten",
		railTitle: "VS-Code-Server",
		railRunning: "Läuft",
		railUsage: (cpu: string, memory: string) => `${cpu} · ${memory}`,
		loading: "VS Code wird geöffnet…",
		openFailed: "VS Code konnte nicht geöffnet werden",
		openInNewTab: "In neuem Tab öffnen",
		openInVsCode: "In VS Code öffnen",
		cardShowing: "VS Code wird vorbereitet",
		cardShowed: "VS Code bereit",
		previewEmpty: "Nichts in VS Code anzuzeigen.",
		noAccess: "VS Code braucht hier direkten Zugriff auf dieses Gerät: eine Editor-Rolle an diesem Ort.",
		folderMissing: (path: string) => `„${path}“ ist kein Ordner auf diesem Gerät.`,
		fileMissing: (path: string) => `„${path}“ ist keine Datei auf diesem Gerät.`,
		notInstalledError: "code-server ist noch nicht installiert. Öffne VS Code und drücke code-server installieren.",
		pathInvalid: "Gib einen vollständigen Pfad oder einen Pfad mit ~/ an.",
		noFolder:
			"Sag, welcher Ordner auf diesem Gerät angezeigt werden soll: diese Unterhaltung arbeitet auf keiner Maschine und hat daher keinen Arbeitsordner.",
		needBothFiles: "Gib sowohl primary als auch secondary an: die beiden zu vergleichenden Dateien.",
		needFile: "Gib file an, oder primary und secondary für einen Vergleich.",
	},
});
