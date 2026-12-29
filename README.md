# Pi Roam plugins

Sebastiaan's personal Pi Roam plugins, kept together in one repository: a Pi Roam plugin source whose
`plugins/` folder holds one plugin per folder (listed in `package.json`'s `chord.plugins`).

| Plugin | What it does |
| --- | --- |
| [`plugins/catppuccin/`](plugins/catppuccin/) | Draw Pi Roam in a Catppuccin flavour: Mocha, Macchiato, Frappé or Latte. |
| [`plugins/home-tiles/`](plugins/home-tiles/) | Put any Pi app on the Home screen as a tile. |
| [`plugins/namer/`](plugins/namer/) | Name a session automatically from its first message with a short, model-written title. |
| [`plugins/progress/`](plugins/progress/) | A live numbered progress widget beside the chat for the session's agent. |
| [`plugins/quick-archive/`](plugins/quick-archive/) | Archive a session in one click from its sidebar row. |
| [`plugins/schedule/`](plugins/schedule/) | On a schedule, start a fresh session that does something. |
| [`plugins/usage/`](plugins/usage/) | A live counter of today's model spend in the sidebar. |
| [`plugins/vscode/`](plugins/vscode/) | A browser-based VS Code server on This device behind Pi Roam's sign-in and roles. |

Each plugin's folder has its `plugin.json` manifest, its facets and tests, and its own README with what it does
and how to use it.

## Develop

This repository is the clone that this Pi loads as a plugin source (the Plugins page shows it as
`~/pi-roam-plugins`): edits take effect after **Apply** (the Plugins page, or
`pi__control__plugins__apply({})`). All plugins share the repository's one `package.json`, `tsconfig.json`,
Biome config and `node_modules`.

```sh
npm install --ignore-scripts   # after changing package.json
npm run format
npm run check                  # tsc, Biome and pi-roam plugin check
npm test                       # server tests; browser tests skip unless PI_ROAM_BROWSER_TESTS=1
npm run test:page              # every test, browser tests included (needs Chrome or Chromium)
```

The scripts need Node 26.15.1 or newer (the Node Pi Roam runs on).

Commit and push from here as usual: `git add -A && git commit && git push`.

## Add a plugin

Make `plugins/<name>/` with its `plugin.json`, `plugin.ts`, facets and `test/` (start from a plugin made with
`pi__control__plugins__new` or copy one of these folders). `chord.plugins` already lists `plugins/*`, and
`package.json`'s `exports` already publishes every plugin's `contract.ts`. Run the checks and tests, commit, and
Apply.
