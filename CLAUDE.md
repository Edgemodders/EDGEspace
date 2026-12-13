# EDGEspace: notes for Claude sessions

EDGEspace is a cyberspace world building tool for Cyberpunk 2077 (PC): levels in the look of the game's cyberspace scenes (point clouds, with solid objects, a sky dome and a sun of the author's own), built in VS Code and visited in the game. The repo holds two things: a VS Code extension (`edgemodders.edgespace`, `src/`) and app packs for REDnode (`packs/`, each released on its own; `edgespace`, the in-game half that takes V into a level, is the first, planned). Read [docs/design.md](docs/design.md) before any feature work: it has the owner's direction and what the research found.

It is one of the Edgemodders repos, checked out side by side in `E:\Modding\Cyberpunk 2077\`. REDnode's `CLAUDE.md` and `docs/dev-setup.md` (`../REDnode`) set the shared conventions. The closest siblings: REDnode (`../REDnode`: the runtime the in-game half stands on), REDbridge (`../REDbridge`: reads and writes game files), EDGEmap (`../EDGEmap`: the scaffold this repo was copied from on 2026-12-13, and the travel code a level's way in may borrow), EDGEfab (`../EDGEfab`: props, a level's solid objects), EDGEbuilder (`../EDGEbuilder`: scenes, placing a jack-in chair in the world).

## Current status and next step

- **Asked for by the owner on 2026-12-13:** the repo cloned and set up with the scaffolding every EDGE extension gets. The tool's idea, the owner's: start with a plane, add meshes, turn them into point clouds, set the sky dome and the sun, preview in the editor, add the level to the game and visit it.
- **S0 done (2026-12-13), EDGEspace 0.0.1, not released:** the extension skeleton (the side bar's empty Levels view and **Open the Docs**), 2 unit tests, the Check, Release, Docs site and Verify publish tokens workflows, the brand (`tools/brand/`), the Nexus page source (`nexus/`, no page yet), `packs/` with its README and `packs/edgespace/pack.json` (`"unreleased": true`, no app), the docs site and the design (draft 0: the research and the direction).
- **Where the work is now:** a spike, run from REDnode's session, in `E:\Modding\Cyberpunk 2077\Projects\CyberspaceSpike` (outside every repo; its README has the steps): a test point cloud in the game's own format, packed as `zzz_cyberspace_spike.archive` and copied into the dev PC's game, and the **Jack-in spike** REDnode app (a netrunner chair and V's sitting poses), copied into the game's apps folder. **Its in-game half is not run** (the owner runs it). The offline half passed: the game's position texture decodes to plain XYZ, and a texture of our own points writes through REDbridge.
- **Next:** the spike's in-game results, written into docs/design.md; then the level file and the phases, agreed with the owner before building.
- **Open on GitHub, for the owner:** the repo's social preview (upload `docs/assets/brand/social.png` in Settings > General); whether the organisation secrets `VSCE_PAT`, `OVSX_PAT` and `NEXUS_KEY` reach this repo (a session cannot list them); the Nexus pages (the extension's, and one per pack) when a first release is near.

## Safety

- **Never commit game files** or data taken from them: archives, meshes, textures, entity files, JSON exported from the game, names read through REDbridge. `.gitignore` covers the common cases. A tool may read the game's files on the player's own PC; the repo holds only our own code and data.
- A deploy into the game folder needs the owner's OK; never copy over files EDGEdeck deployed (they are hardlinks into its library).

## Conventions

The same as REDnode's:

- **Writing files on this PC:** follow the section of that name in REDnode's `CLAUDE.md` (Windows, Git Bash, PowerShell 5.1): Write and Edit for file content, never a heredoc, `node -e`, `python -c` or `sed`; read the diff after a scripted change; files are LF (`.gitattributes`).
- **Commits:** commit straight to `main` and push, in small logical commits. Agree the plan in chat first. Use a PR only for large or risky changes, and ask before opening one. End commit messages with the attribution line the session's instructions give.
- **Git identity:** set per repo to `CyberbuildsAI` with the GitHub no-reply email (docs/dev-setup.md). The global identity on the dev PC is another one: never change it.
- **Versions:** the extension has one version, in `package.json`. Raise it with each hand test build, and refer to it as "EDGEspace <version>". Each app pack has its own version in its `pack.json`.
- **Release gate (the owner's rule):** no release (the Release workflow with Make a release, a Marketplace, Open VSX or Nexus upload) until every hand test of the changes since the last release has passed (docs/testing.md). Check this and say what is still open before a release run, even when asked to release.
- **Releases:** start a release run (`gh workflow run release.yml -f release=true`, with `-f nexus=true` for Nexus) only when the owner asks in chat. The workflow is described at the top of `.github/workflows/release.yml`; it stops before building on a missing CHANGELOG section, a README that does not name the version, or a Nexus page that is missing or was edited since the last pull. It releases the extension only: the packs' zip script and steps come with the first pack that has an app (from REDnode's `tools/release/pack-zip.mjs` and its workflow's pack steps).
- **README at each release (the owner's rule, the same in every Edgemodders repo):** before a release run, update README.md's status line (`**Status: <version> released on <date>** ...`) and draw the status badge again (the `status` entry in `tools/brand/badges.py`, then `python -I tools/brand/badges.py docs/assets/brand/badges`; the README's `<img alt>` too). `tools/release/readme-check.mjs` checks it. Between releases, keep the status line and the badge current with the phase.
- **Changelog (the owner's rule, the same in every Edgemodders repo):** `CHANGELOG.md` at the root, a section per release, newest first, with **Unreleased** on top. With each change a player would notice, add a line under **Unreleased** in the same commit, grouped **New**, **Changed**, **Fixed**, **Other**; leave out test-only changes. Before a release, rename **Unreleased** to `## <version> (<date>)`, with a short Nexus summary under the heading as REDnode's changelog has (EDGErepo's README, "Nexus changelogs"), and start a new empty one. A pack's changes go in its own `packs/<id>/changelog.md`.
- **The wiki at each release:** right after a release, bring the EDGEweb pages about EDGEspace up to that version (`../EDGEweb`, its `CLAUDE.md` under Wiki). The wiki describes what modders can install, so nothing goes there before a first release.
- **Shared files:** the Nexus tool is in EDGErepo (`../EDGErepo/tools/nexus/`; the release workflow clones it at the tag `v1`). Change it in EDGErepo. `tools/release/readme-check.mjs` is REDnode's, copied as it is: change it in REDnode, then copy it again.
- **Nexus:** the extension's page source is `nexus/` (`nexus/README.md`); a pack's is `packs/<id>/nexus/`. Packs are named "<Name> for REDnode" on Nexus. Tags cannot be set through Nexus's v3 API: the owner sets them by hand. Never list the owner's own account (Cyberbuilds) in Nexus credits.
- **Writing style:** plain, short sentences. Tables for comparisons and lists of facts. Mark anything unverified as unverified. Never "exposes" for a port or endpoint; always say how access is locked in the same place.
- **Names:** REDnode already calls its sets of windows "spaces" (the launcher's Space row). A REDnode call for levels must not be named `spaces`.
- **Requests to other repos** (REDnode for runtime calls, REDbridge for file reading and writing) go to that repo as a `request` issue with the shape that would work. Requests from other repos come here the same way: read open `request` issues at the start of a session.

## Tests

- Automated: `npm run typecheck`, `npm run build`, `npm test` (also the Check workflow on every push).
- Hand tests: numbered steps the owner runs in VS Code (F5, **Run EDGEspace**) or in the game, written in docs/testing.md with what each step should show. Record every test's first run and later runs' results there, and keep the roadmap table in docs/index.md current.
- A test in the game: give the owner a fixed order of numbered steps, naming every permission switch an app needs. A step where the owner judges by eye says "Look:" with one yes or no question. The game needs about 12 to 16 GB of RAM.

## Docs site

- `docs/` is published by GitHub Pages at https://edgemodders.github.io/EDGEspace/ through `.github/workflows/pages.yml` (Settings > Pages > Source: GitHub Actions). Jekyll renders it with the HUD layout (`docs/_layouts/default.html`, `docs/assets/css/hud.css`, copied from the other EDGE repos).
- Add every new page to `nav` in `docs/_config.yml`. `docs/changelog.md` is made from `CHANGELOG.md` by the workflow: never commit it.
- The banner, social image, Nexus picture, icon and badges come from `tools/brand/` (`render.ps1`). Update the status badge in `badges.py` when the phase changes, then render again.

## Dashboard (EDGEweb)

The platform dashboard at https://edgemodders.ai/dashboard.html draws one file in the EDGEweb repo, `docs/assets/dashboard/status.js` (plain JSON after the equals sign, one object per tool under `tools`). **EDGEspace has no entry yet** (2026-12-13). Once it has one, the session that works on EDGEspace keeps it current, as EDGEweb's `CLAUDE.md` (Dashboard) and REDnode's describe: edit only EDGEspace's object, in the same piece of work as any change to its status, and never mark a test passed or a phase done that this repo's own docs do not.
