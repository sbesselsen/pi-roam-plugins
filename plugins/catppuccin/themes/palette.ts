// The shape of a Catppuccin flavour: the palette's 26 named colours, in Catppuccin's own order and spelling, and the
// light or dark scheme the flavour is. The stylesheet (catppuccin.module.css) carries the same colours as `--ctp-*`
// custom properties under `:root[data-catppuccin="<flavour>"]`; a test keeps the two in step.

import type { FlavourName } from "../contract.ts";

/** Every colour of a Catppuccin palette, in Catppuccin's order: the accents, the text greys, the surfaces, the bases. */
export const PALETTE_ROLES = [
	"rosewater",
	"flamingo",
	"pink",
	"mauve",
	"red",
	"maroon",
	"peach",
	"yellow",
	"green",
	"teal",
	"sky",
	"sapphire",
	"blue",
	"lavender",
	"text",
	"subtext1",
	"subtext0",
	"overlay2",
	"overlay1",
	"overlay0",
	"surface2",
	"surface1",
	"surface0",
	"base",
	"mantle",
	"crust",
] as const;

/** One named colour of a palette. */
export type PaletteRole = (typeof PALETTE_ROLES)[number];

/** A flavour's palette: each of its roles to a `#rrggbb` colour. */
export type Palette = Readonly<Record<PaletteRole, string>>;

/** One Catppuccin flavour: its id, the scheme it is drawn in and its palette. */
export type CatppuccinTheme = {
	readonly id: FlavourName;
	readonly scheme: "dark" | "light";
	readonly palette: Palette;
};
