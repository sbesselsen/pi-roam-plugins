# Catppuccin theme

Draw Pi Roam in a [Catppuccin](https://catppuccin.com) flavour: Mocha, Macchiato, Frappé or Latte, from darkest to
lightest.

The whole page follows the flavour — Elanor's components, every plugin's own styles and the code in the transcript:
the plugin re-values Pi Roam's semantic colour tokens from the flavour's palette, and takes the light or dark
`color-scheme` with it (so native controls, images and open terminals follow too).

A few accents go beyond Pi Roam's own greys: lavender for hovers, selected rows, active tabs, switches and your own
message bubbles; sapphire for secondary icons; an accent-tinted secondary fill and hairlines; a mauve-to-blue dawn
under the window's title bar (on the pages that draw one); a lavender edge on the current session in the coding rail;
and text selection and scrollbars in the palette.

## Pick a flavour

Your settings → Preferences → **Appearance** → **Catppuccin theme**: Off, Mocha, Macchiato, Frappé or Latte. It saves at
once and every open page repaints. Mocha is the default; **Off** leaves the page to Pi Roam's own theme (Light or Dark,
under **Theme** beside it).

The choice follows you to every browser you sign in on, and the page draws it from the first frame: a head script
reads the flavour this browser saw last from `localStorage` before the page paints.

## How it works

- `themes/` — the four palettes (Catppuccin's 26 named colours each) and their scheme, as data.
- `catppuccin.module.css` — the palettes as `--ctp-*` custom properties under `:root[data-catppuccin="<flavour>"]`,
  Elanor's semantic colour tokens (`--semantic-color-…`) re-valued from them, and the accent rules that hang off
  stable data attributes (`[data-transcript-user="own"]`, `[data-coding-rail]`, `header[data-title-bar]`). A test
  keeps the stylesheet's colours in step with the data and checks that every root colour token Pi Roam's tokens
  stylesheet declares is re-valued.
- `theme-hold.tsx` — the page hold: puts the chosen flavour on `<html>` (`data-catppuccin`), keeps `data-color-scheme`
  and `color-scheme` on the flavour's scheme, and sets the browser's bar colour (`theme-color`).
- `theme-head.ts` — the head script, before the first paint.
- `contract.ts` — the personal preference `sbesselsen.catppuccin.flavour`.
