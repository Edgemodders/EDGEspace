# The Cyberspace spike

The tries that showed what the game allows, before EDGEspace's own bake and in-game half are built. Not part of the extension, and not a mod to install.

| Path | What |
|---|---|
| [NOTES.md](NOTES.md) | Every try, what was seen and what it means (the working folder's `README.md`) |
| `apps/jackin-spike` | The **Jack-in spike** REDnode app: the tub, the choice, the trip, and the landscape with its floor, sky, sun and lights |
| `scripts/JackInSpike` | The app's script: one choice in the game's dialog list |
| `tools/` | What made the archive's files |
| `source/scenes` | The scene REDbridge bakes the sector from |

## What is left out

Nothing here comes from the game's files. The working folder, `E:\Modding\Cyberpunk 2077\Projects\CyberspaceSpike` on the dev PC, holds the rest:

| Left out | Why |
|---|---|
| `tools/game-json`, `out/` | Read from the game's files |
| `source/archive`, `packed/` | Game files changed for the spike, and the archive |
| `source/raw` | Models and pictures the tools make again. The car's and the bike's lines are traced from the game's own meshes |

The tools read those folders, so they run in the working folder, not here. Change a file there, then copy:

`node tools/spike/copy.mjs` (`--check` says what differs and changes nothing)
