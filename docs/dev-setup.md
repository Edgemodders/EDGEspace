---
title: Dev setup
---

# Dev setup

EDGEspace follows the EDGE platform's shared setup: [REDnode's dev setup](https://edgemodders.github.io/REDnode/dev-setup.html) installs Git, Node and VS Code, and sets the per-repository Git identity. This page lists what EDGEspace adds. Whenever a tool is installed or the setup changes, update this page in the same change, with exact versions and commands.

| Tool | Version | Why |
|---|---|---|
| Node | 24 (24.11.1 tested), npm 11 | Builds the extension |
| VS Code | 1.90 or later | Runs it |
| Python | 3.13.9 tested | `tools/brand/badges.py` (the README badges) |
| Chrome or Edge | Any recent | `tools/brand/render.ps1` renders the banner, social image, Nexus picture and icon headless |

## Build

```powershell
git clone https://github.com/Edgemodders/EDGEspace.git
cd EDGEspace
npm install
npm run typecheck
npm run build       # bundles src/ to dist/extension.js
npm test            # unit tests (test/*.test.ts)
```

Press **F5** with the repository open in VS Code to run the extension in an Extension Development Host: **Run EDGEspace** in `.vscode/launch.json` builds first. The **Check** workflow typechecks, builds and tests every push to `main`.

## Package and release

```powershell
npm run package     # edgespace-<version>.vsix in the repo root (git-ignored)
npm run package:edgekit   # dist/open-vsx/edgespace-<version>.vsix: the copy for EDGEkit and Open VSX
npm run nexus-zip   # dist/EDGEspace-<version>-nexus.zip from that .vsix
```

There are two copies. The book in EDGEkit's side bar header needs a menu (`viewContainer/title`) that only EDGEkit offers and VS Code reports as an error, so it is never in `package.json`: `tools/package-edgekit.mjs` puts it in for the packaging and puts the file back. Open VSX, where EDGEkit gets its extensions, takes that copy; the Marketplace, GitHub and Nexus take the plain one. If a run of it is killed, look at `git status`.

Releases are made by the **Release** workflow on GitHub (Actions > Release > Run workflow), never from a terminal, and only after every hand test of the release has passed ([Tests](testing.html)). Before a release run:

1. Rename **Unreleased** in `CHANGELOG.md` to `## <version> (<date>)` and start a new empty one, with a short Nexus summary under the heading.
2. Update README.md's status line (`**Status: <version> released on <date>** ...`) and the `status` entry in `tools/brand/badges.py`, then `python -I tools/brand/badges.py docs/assets/brand/badges`, and the README's `<img alt>` for the badge.
3. For Nexus: the page must exist and be in `nexus/nexus.json` ([nexus/README.md](https://github.com/Edgemodders/EDGEspace/blob/main/nexus/README.md)). To run the Nexus commands on a PC, check out [EDGErepo](https://github.com/Edgemodders/EDGErepo) beside this repo; the release workflow clones it by itself.

The workflow needs the Edgemodders organisation secrets `VSCE_PAT` (Marketplace), `OVSX_PAT` (Open VSX) and `NEXUS_KEY` (Nexus). If they are limited to selected repositories, EDGEspace must be added to them. **Verify publish tokens** (Actions) checks the two store tokens without publishing.

App packs (`packs/`) are released apart from the extension. `node tools/pack-zip.mjs --draft` makes a pack's zip for a test, in `dist/packs/`. The release workflow has no pack steps yet: they come before the first pack's release. To run the app from the repo, add `packs/edgespace/apps` as a development folder in REDnode's launcher.

## Brand

```powershell
.\tools\brand\render.ps1    # banner, social, nexus and icon PNGs, then the badges
```

The sources are `tools/brand/brand.html` (banner `?banner`, social `?social`, Nexus `?nexus`) and `tools/brand/icon.html`. After a render, upload `docs/assets/brand/social.png` in the repo's Settings > General > Social preview (by hand: GitHub has no API for it).

## Git identity

Set per repository, never globally, as on every EDGE repository:

```powershell
git config user.name CyberbuildsAI
git config user.email 340969962+CyberbuildsAI@users.noreply.github.com
git config credential.https://github.com.username CyberbuildsAI
```
