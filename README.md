<p align="center">
  <img src="docs/assets/brand/banner.png" alt="EDGEspace: the EDGE platform's cyberspace world building for Cyberpunk 2077. Turn models into point clouds, set a sky and a sun, and jack in." width="100%">
</p>

<p align="center">
  <a href="https://edgemodders.github.io/EDGEspace/"><img src="docs/assets/brand/badges/docs.svg" alt="docs: read the docs"></a>
  <img src="docs/assets/brand/badges/status.svg" alt="status: S0 repo set up">
  <img src="docs/assets/brand/badges/game.svg" alt="game: Cyberpunk 2077">
  <img src="docs/assets/brand/badges/vscode.svg" alt="runs in: VS Code + REDnode">
  <a href="LICENSE"><img src="docs/assets/brand/badges/license.svg" alt="license: MIT"></a>
</p>

A cyberspace world building tool for Cyberpunk 2077: levels in the look of the game's cyberspace scenes, that V can walk.

- **A VS Code extension**: start with a plane, add models, turn them into point clouds, set a sky dome and a sun, preview the level, and bake it into a mod.
- **An app pack** for [REDnode](https://github.com/Edgemodders/REDnode): the in-game half, which takes V into a level and back.

**[Docs](https://edgemodders.github.io/EDGEspace/)** &middot; [Design](docs/design.md) &middot; [Changelog](CHANGELOG.md) &middot; [Tests](docs/testing.md)

> [!NOTE]
> **Status: S0, the repo set up on 2026-12-13. Nothing is released and there is nothing to install yet.** The research and the direction are in [docs/design.md](docs/design.md): the game draws its cyberspace environments as point clouds kept in textures, a mod can write the same textures, and a level is entered as a session, not as a place on the map. A spike is testing the first of that in the game.

## Repo layout

| Folder | What |
|---|---|
| `src/` | The VS Code extension (`edgemodders.edgespace`). At S0: the side bar view and a link to the docs |
| `packs/` | App packs for REDnode, each with its own version, changelog and Nexus page. `edgespace` is planned |
| `test/` | Unit tests, `npm test` |
| `docs/` | The docs site, published at https://edgemodders.github.io/EDGEspace/ |
| `nexus/` | The extension's Nexus Mods page source and upload settings (no page yet) |
| `tools/` | `brand/` renders the banner, icon and badges; `release-notes.mjs` and `nexus-zip.mjs` serve the Release workflow; `release/readme-check.mjs` is shared with the other EDGE repos |

## Build

```powershell
npm install
npm run typecheck
npm run build
npm test
```

Press F5 in VS Code to run it. More in [Dev setup](docs/dev-setup.md).

Not affiliated with CD Projekt RED.
