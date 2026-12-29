// The plugin's page-side tokens: the box in the coding rail's foot that shows code-server's state, CPU and memory, with
// Start, Stop and Restart. The usage plugin's rail foot draws it through `VscodeRailBox` so both boxes share one foot.

import { plugin } from "@earendil-works/pi-roam/v1/web";

// The maker of the plugin's web names (the same plugin name as `plugin.ts`).
export const vscodeWeb = plugin("sbesselsen.vscode");

/** The rail's VS Code box; no props: it reads `Vscode` at Pi and draws nothing without access. */
export const VscodeRailBox = vscodeWeb.component<Record<string, never>>("rail-box");
