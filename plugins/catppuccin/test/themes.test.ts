// Pure rules of the Catppuccin plugin: each flavour's palette is the 26 Catppuccin roles of that flavour as lowercase
// `#rrggbb` colours, the stylesheet's `--ctp-*` blocks carry exactly those colours, every root colour token of
// Pi Roam's tokens stylesheet is re-valued by the mapping (and no token it does not know), and the flavour preference
// takes only its choices.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { it } from "node:test";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { FLAVOUR_CHOICES, Flavour, type FlavourName } from "../contract.ts";
import { THEMES } from "../themes/index.ts";
import { PALETTE_ROLES } from "../themes/palette.ts";

const CSS = new URL("../catppuccin.module.css", import.meta.url);
const TOKENS = createRequire(import.meta.url).resolve("@earendil-works/design-tokens/pi.css");

/** The declarations of a CSS block: every `--name: value;` in its text. */
function declarations(block: string): Map<string, string> {
	const found = new Map<string, string>();
	for (const match of block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) found.set(match[1]!, match[2]!.trim());
	return found;
}

/** The body of the first rule in `css` whose selector text is `selector` (its braces, balanced: a value may hold
 * parentheses, never a brace). */
function rule(css: string, selector: string): string {
	const start = css.indexOf(`${selector} {`);
	assert.notEqual(start, -1, `the stylesheet has a rule for ${selector}`);
	const open = css.indexOf("{", start);
	const close = css.indexOf("}", open);
	return css.slice(open + 1, close);
}

/** Every colour token of a tokens stylesheet: each `--semantic-color-*`, and whether it is a root (its value is
 * not another token's: the tokens the theme must re-value) or derived. */
function colourTokens(css: string): { readonly all: Set<string>; readonly roots: Set<string> } {
	const all = new Set<string>();
	const roots = new Set<string>();
	for (const match of css.matchAll(/(--semantic-color-[a-z0-9-]+):\s*([^;]+);/g)) {
		all.add(match[1]!);
		if (!match[2]!.trim().startsWith("var(--semantic-color-")) roots.add(match[1]!);
	}
	return { all, roots };
}

/** The `--ctp-*` colours of one flavour's block, keyed by palette role. */
function cssPalette(css: string, flavour: FlavourName): Map<string, string> {
	const found = new Map<string, string>();
	for (const [name, value] of declarations(rule(css, `:root[data-catppuccin="${flavour}"]`))) {
		if (name.startsWith("--ctp-")) found.set(name.slice("--ctp-".length), value);
	}
	return found;
}

it("gives each flavour the 26 Catppuccin colours of that flavour", () => {
	assert.equal(PALETTE_ROLES.length, 26);
	for (const [flavour, theme] of Object.entries(THEMES)) {
		assert.equal(theme.id, flavour);
		assert.equal(theme.scheme, flavour === "latte" ? "light" : "dark", `${flavour} is drawn in its scheme`);
		assert.deepEqual([...Object.keys(theme.palette)].sort(), [...PALETTE_ROLES].sort(), `${flavour}: every role`);
		for (const role of PALETTE_ROLES) {
			const colour = theme.palette[role];
			assert.match(colour, /^#[0-9a-f]{6}$/, `${flavour}.${role}: a lowercase #rrggbb colour (${colour})`);
		}
	}
	// Darkest to lightest: Mocha's canvas is darker than Macchiato's, Macchiato's than Frappé's, Frappé's than Latte's.
	const canvas = (flavour: FlavourName) => lightness(THEMES[flavour].palette.base);
	assert.ok(canvas("mocha") < canvas("macchiato"));
	assert.ok(canvas("macchiato") < canvas("frappe"));
	assert.ok(canvas("frappe") < canvas("latte"));
});

it("keeps the stylesheet's palette blocks in step with the flavours", async () => {
	const css = await readFile(CSS, "utf8");
	for (const flavour of FLAVOUR_CHOICES) {
		if (flavour === "off") continue;
		const block = cssPalette(css, flavour);
		assert.deepEqual(
			[...block.keys()].sort(),
			[...PALETTE_ROLES].sort(),
			`${flavour}: the stylesheet declares every --ctp-* role, and none more`,
		);
		for (const role of PALETTE_ROLES) {
			assert.equal(block.get(role), THEMES[flavour].palette[role], `${flavour}.${role}: stylesheet and data agree`);
		}
		assert.match(
			rule(css, `:root[data-catppuccin="${flavour}"]`),
			new RegExp(`color-scheme:\\s*${THEMES[flavour].scheme};`),
			`${flavour}: the block sets its color-scheme`,
		);
	}
});

it("re-values every root colour token of Pi Roam's tokens, and only tokens it knows", async () => {
	const css = await readFile(CSS, "utf8");
	const mapping = declarations(rule(css, ":root:root[data-catppuccin]"));
	const { all, roots } = colourTokens(await readFile(TOKENS, "utf8"));
	assert.ok(roots.size > 100, "the tokens stylesheet was read");
	const mapped = [...mapping.keys()].filter((name) => name.startsWith("--semantic-color-"));
	const missing = [...roots].filter((name) => !mapping.has(name));
	const unknown = mapped.filter((name) => !all.has(name));
	assert.deepEqual(missing, [], "every root colour token is re-valued");
	assert.deepEqual(unknown, [], "the mapping names only tokens Pi Roam has");
	// Every value is a palette colour, a mix of one, `transparent` or the fixed white of text over media.
	for (const [name, value] of mapping) {
		if (!name.startsWith("--semantic-color-")) continue;
		assert.match(
			value,
			/^(var\(--ctp-[a-z0-9]+\)|color-mix\(|transparent$|#ffffff$|light-dark\(var\(--ctp-)/,
			`${name}: its value comes from the palette (${value})`,
		);
	}
	// The palette roles the mapping reads all exist.
	const roles = new Set<string>(PALETTE_ROLES);
	for (const match of [...mapping.values()].join(" ").matchAll(/--ctp-([a-z0-9]+)/g)) {
		assert.ok(roles.has(match[1]!), `--ctp-${match[1]} is a palette role`);
	}
});

it("carries the flavour's accents: lavender selection and hovers, sapphire secondary icons", async () => {
	const css = await readFile(CSS, "utf8");
	const mapping = declarations(rule(css, ":root:root[data-catppuccin]"));
	assert.equal(mapping.get("--semantic-color-background-fill-selected"), "var(--ctp-lavender)");
	assert.match(mapping.get("--semantic-color-background-fill-ghost-neutral-hover") ?? "", /var\(--ctp-lavender\)/);
	assert.match(mapping.get("--semantic-color-background-fill-ghost-neutral-active") ?? "", /var\(--ctp-lavender\)/);
	assert.match(mapping.get("--semantic-color-background-fill-secondary") ?? "", /var\(--ctp-lavender\)/);
	assert.match(mapping.get("--semantic-color-border-secondary") ?? "", /var\(--ctp-lavender\)/);
	assert.equal(mapping.get("--semantic-color-icon-secondary"), "var(--ctp-sapphire)");
	// The accent rules outside the tokens: the reader's own bubble, the current rail row, the dawn under the top bar.
	assert.match(css, /:root\[data-catppuccin\] \[data-transcript-user="own"\]/);
	assert.match(
		css,
		/:root\[data-catppuccin\] \[data-coding-rail\] :has\(> \[data-coding-row\]\[aria-current="page"\]\)/,
	);
	assert.match(css, /:root\[data-catppuccin\] header\[data-title-bar\] \{\s*border-image: linear-gradient\(/);
});

it("offers Off and the four flavours, darkest to lightest, with Mocha the default", () => {
	assert.deepEqual([...FLAVOUR_CHOICES], ["off", "mocha", "macchiato", "frappe", "latte"]);
	assert.equal(Flavour.default, "mocha");
	for (const value of FLAVOUR_CHOICES) assert.equal(checkValue(Flavour.schema, value), undefined, `${value} is taken`);
	for (const value of ["espresso", "dark", "", 1]) {
		assert.notEqual(checkValue(Flavour.schema, value), undefined, `${String(value)} is refused`);
	}
});

/** A `#rrggbb` colour's relative luminance (0 is black, 1 is white). */
function lightness(hex: string): number {
	const channel = (at: number) => {
		const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
