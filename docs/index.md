# EDGE<span class="y">space</span> docs

EDGEspace is for building cyberspace levels for Cyberpunk 2077: places in the look of the game's cyberspace scenes that V can walk. It is in early development. There is nothing to install yet.

It has two parts: a **VS Code extension** for building a level and baking it into a mod, and an **app pack** for REDnode that takes V into a level and back.

| Document | What it covers |
|---|---|
| [Design](design.html) | How the game makes its cyberspace, what a mod can reuse, the direction so far, and what comes next |
| [Tests](testing.html) | Every test, with its steps for running again |
| [Dev setup](dev-setup.html) | Building, packaging and releasing EDGEspace |
| [Changelog](changelog.html) | What changed in each release |

## Roadmap status

As of 2026-12-31. Each phase ends with a test, run by the owner or by EDGEweb's session.

| Phase | Status |
|---|---|
| S0 Repo | Done 2026-12-13: the scaffold, the workflows, the brand, the folder for the app packs, and the research and direction in the design |
| E1 The level editor | Done 2026-12-28 (EDGEspace 0.1.0; built 2026-12-13, its test passed by EDGEweb's run): the level file, the editor with one tab per level, and the Level, Models and Properties views |
| E2 Desk, Project, Library | Done 2026-12-28 (built 2026-12-13, its test passed by EDGEweb's run) |
| The spike | Run in the game on 2026-12-13: a point cloud of our own shows, beside polished metal and a glowing sun; the game's Blackwall does not; V sits with the game's poses. Since then: a way in through a tub and back out, a landscape with a floor, sky, sun, stars and horizon band of our own over total darkness. Its files and notes are in [the repo](https://github.com/Edgemodders/EDGEspace/tree/main/spike) |
| The bake and the in-game half | Started: the plan for the first piece is [agreed](design.html), and all four of its steps are built: an object's points, the floor, sky and sun, **Bake Level**, which makes a level's game files in its project, and the app that takes V into a level and back. V visited a first level on 2026-12-29, and its test passed: the way in and out, the sky, the sun, the ground and an object made of points. The rest of a level comes next: many objects passed on 2026-12-30, seen up to 2 km away. Solid objects passed on 2026-12-31, in their own colours and the editor's light. So did walkable ones, the same day: V walks on ramps, stairs and platforms, solid or made of points. The Blackwall showed too faint from afar in its first test, so it has larger points now: it shows as a wall from 400 m, and stops V. The owner picked two looks for it on 2027-01-01, columns and rows of dots; a third, of glyphs that scramble, worked in a test level the same day. The app holds saves back while V is in a level, which passed the same day. In all: entering and leaving a level, markers setting quest facts, the map |

EDGEspace is not affiliated with CD Projekt RED. Source code and issues: [github.com/Edgemodders/EDGEspace](https://github.com/Edgemodders/EDGEspace)
