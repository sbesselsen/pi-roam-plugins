# Home tiles

Put any Pi app on the Home screen as a tile. Open your settings (the account at the end of the title bar → **Home
tiles**, under *Your preferences*), and switch on the apps you want. Each switched-on app gets a tile after Coding
that opens the app in one click. The order you turn them on is the order the tiles show.

The preferences are per person: everyone picks their own tiles. Turning off a plugin whose app is on Home leaves no
broken tile (its app id is ignored). Up to 12 apps can be on Home at once.

The plugin itself knows no app: any listed app (one registered with `appView`) can be put on Home, including apps
from plugins installed later. Home draws each tile's icon on its pixel grid; Schuren has a hand-drawn barn glyph, and
every other app gets a stable pattern seeded by its app id.

## Develop

Run these from the repository root:

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
npm run test:page
```

`npm run test:page` runs the page in a real browser: it needs Chrome or Chromium (`CHROMIUM_BIN` names one it
doesn't find by itself).
