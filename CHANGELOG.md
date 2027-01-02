# Changelog

What changed in each EDGEspace release, for players and modders. Each release takes its notes from its section here: the GitHub release, the Marketplace's changelog tab and the version's changelog on the Nexus Mods page. App packs keep their own changelogs (`packs/<id>/changelog.md`).

How to keep it (the Edgemodders convention):

- With each change a player would notice, add a line under **Unreleased**, in its group: **New**, **Changed**, **Fixed** or **Other**. One change per line. Leave out test-only changes.
- Before a release, rename **Unreleased** to `## <version> (<date>)` and start a new empty **Unreleased** above it.
- Links are full URLs, since the same text goes to GitHub and Nexus.

## Unreleased

**New**

- The level file, `<name>.edgespace.json` (format 1): a ground up to 16 km a side, a boundary, a sky, a sun, objects, markers (arrival, exit, waypoint, link) and zip lines.
- The level editor: a 3D view of a level, one tab per level. It draws the ground as a sparse grid, each object as points, as a solid or both, the sky and the sun, the Blackwall at the ground's edges, the markers and the zip lines.
- Points are made from each model's surface in the editor, by a density in points per square metre. The status strip counts the level's points against the game's chunks of 262,144, and one object is held to 4 chunks.
- A level opens with what stands in it and its arrival in view. **Frame all** shows the whole ground.
- A click selects an object, a marker or a zip line; Move, Rotate and Scale handles change it, with a snap to the ground. Delete removes, Ctrl+D duplicates, F frames the selection, Q, W, E and R switch the tool. Every change can be undone.
- A Cyberspace look switch (dark, glowing points) and a Motion switch for the objects' spin, bob and pulse.
- The side bar's Level view (the level's parts), Models view (the GLB files beside the level, to place) and Properties view (the selected part's values).
- The Desk, for levels worked on outside a project: New Level, Open, Duplicate, Remove.
- A Filter in the Desk, Project, Library and Level views: the funnel in a view's header narrows what it shows to the rows whose name or path has every word typed, until Clear the Filter. The funnel is filled while a filter is on, and a row folded by hand stays folded.
- The buttons answer as in every EDGE tool: yellow when pointed at, a brief flash on each click, yellow while switched on.
- The sun can be set below the horizon, and the part of it under the horizon is hidden.
- A book in EDGEspace's top side bar header opens its front page (the docs, until it has a wiki section). It shows in EDGEkit only, from EDGEkit's next release.
- The books open their page in a tab of the editor's own browser, or in the system browser where the editor has none.
- The Project view: the open WolvenKit project's levels. Add to Project copies a level and its models folder into the project's `source/raw/edgespace`.
- Bake Level, on a level in the Project view: makes the level's game files in the project, with the ground, the floor's lines, the sky, the sun, the darkness and every object, as points, as a solid or both. A solid has the light the editor draws on it. The objects share the game's chunks of points, so many small ones cost no more than a large one. It says what it leaves out. It needs REDcode, and the mod needs ArchiveXL. The way in is an app pack, EDGEspace for REDnode.
- An object with Walkable on holds V up and stops V in the game, by the model's own surface: ramps, stairs, platforms and walls, shown as points, as a solid or both.
- The Blackwall stands at a level's edges in the game, as a red wall 45 m tall that stops V. It has three looks to pick in Properties: points in columns of uneven height, points in rows of dots, or columns of small glyphs that scramble and settle. The editor draws the same wall, and counts its points.
- Show What to Know, on a baked level's right-click menu in the Project view: what the last bake said, at any time after its message has closed.
- The view goes to a model just added when it would be too small to see, or out of view.
- A model added where something already stands goes beside it, to the right as you see it when there is room.
- The Library view: levels kept in the shared EDGE Library, with Add to Library, Add to Project and Copy to the Desk.
