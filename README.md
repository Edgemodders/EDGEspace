<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEspace: the EDGE platform's cyberspace world building for Cyberpunk 2077. Turn models into point clouds, set a sky and a sun, and jack in." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEspace/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: levels run in the game">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <img src="docs/assets/brand/badges/vscode.svg" alt="runs in: VS Code + REDnode">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

A cyberspace world building tool for Cyberpunk 2077: levels in the look of the game's cyberspace scenes, that V can walk.

- **A VS Code extension**: start with a plane, add models, turn them into point clouds, set a sky dome and a sun, preview the level, and bake it into a mod.
- **An app pack** for [REDnode](https://github.com/Edgemodders/REDnode): the in-game half, which takes V into a level and back.

**[Docs](https://edgemodders.github.io/EDGEspace/)** &middot; [Design](docs/design.md) &middot; [Changelog](CHANGELOG.md) &middot; [Tests](docs/testing.md)

> [!NOTE]
> **Status: EDGEspace 0.1.0, the level editor and the side bar built on 2026-12-13, their tests passed on 2026-12-28 (run by script). Nothing is released and there is nothing to install yet. Bake Level makes a level's game files since 2026-12-26, and the app that takes V into a level is built since 2026-12-28; V visited a first level in the game on 2026-12-29, and its test passed. A level of many objects passed on 2026-12-30; so did solid objects, and objects V can walk on, on 2026-12-31. The Blackwall at a level's edges shows and stops V since the same day; its look is still to be picked, and the app's hold on saves inside a level is not tested in the game.** The research and the direction are in [docs/design.md](docs/design.md): the game draws its cyberspace environments as point clouds kept in textures, a mod can write the same textures, and a level is entered as a session, not as a place on the map. A [spike](spike/README.md) has shown the main pieces in the game.

## Repo layout

| Folder | What |
|---|---|
| `src/` | The VS Code extension (`edgemodders.edgespace`): the level file, the level editor and the side bar's views (Desk, Project, Library, Level, Models, Properties). `src/webview/` is the editor's page, drawn with three.js. `src/bake/` turns a level into game files (Bake Level). Built, its tests in the editor passed |
| `spike/` | The Cyberspace spike: the tries in the game that the design rests on, our own files only |
| `packs/` | App packs for REDnode, each with its own version, changelog and Nexus page. `edgespace`, which takes V into a level and back, is built and not released |
| `test/` | Unit tests, `npm test`. `test/fixtures/` holds a sample level and three small models of our own |
| `docs/` | The docs site, published at https://edgemodders.github.io/EDGEspace/ |
| `nexus/` | The extension's Nexus Mods page source and upload settings (no page yet) |
| `tools/` | `brand/` renders the banner, icon and badges; `preview/` draws the level editor's page in headless Chrome, for a look without VS Code; `bake/` checks the bake on the real game's files; `release-notes.mjs` and `nexus-zip.mjs` serve the Release workflow; `release/readme-check.mjs` is shared with the other EDGE repos |

## Build

```powershell
npm install
npm run typecheck
npm run build
npm test
```

Press F5 in VS Code to run it. More in [Dev setup](docs/dev-setup.md).

Not affiliated with CD Projekt RED.
