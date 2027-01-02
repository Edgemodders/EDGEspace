---
title: Design
---

# Design

**Draft, started 2026-12-13, brought up to date 2026-12-26.** The editor (E1 and E2) is built; the bake is started (its first two steps: the points, and the floor, sky and sun); the in-game half is not. It records how the game makes its cyberspace, what a mod can reuse, and what the owner has decided, so the design proper can start from it.

## What EDGEspace is for

Building cyberspace levels for Cyberpunk 2077: places in the look of the game's cyberspace scenes (the Voodoo Boys' dive, Alt Cunningham, Mikoshi) that V can walk.

The owner's idea of the tool (2026-12-13): start with a plane, add meshes to it, turn them into point clouds, set the sky dome and the sun, preview the level in the editor, add it to the game and visit it.

## How the game makes cyberspace

From CD Projekt RED's SIGGRAPH 2021 talk, "The Tech and Art of Cyberspaces in Cyberpunk 2077" (Świerad, Ankermann, Krzyścin), and from reading the game's files (2.5) through REDbridge.

| Part | How |
|---|---|
| Environments | Point clouds, not a shader over normal spaces. A real location was filmed in the engine, turned into points by photogrammetry software, cleaned and split into chunks in Houdini |
| Storage | Two textures per chunk, one pixel per point: positions (512 x 512, 32-bit float, no compression) and colours. 262,144 points a chunk |
| Drawing | One shared mesh of quads and one material; each chunk is a material instance naming its two textures. The vertex shader moves each quad to its point |
| Placement | A plain entity with one mesh component per chunk |
| Characters | Normal skinned meshes and animations, with a hologram material: 1-bit alpha softened by dithering, an edge fade, animated noise |
| Solid parts | Mikoshi mixes in conventional meshes on the game's standard materials |
| Backdrops | Glowing cubes (emissive, on the standard metal material) and flat gradient cards. The game has no sky image: its sky is computed from weather settings |
| Post effects | Pixel sorting and datamoshing over the whole screen, with a weather of its own |
| Where it lives | Inside the Night City world: Mikoshi's cyberspace is filed under Corpo Plaza's sectors. A hidden pocket, entered by teleport |

## What a mod can do

| Finding | State |
|---|---|
| A position texture is plain X, Y, Z per pixel in metres, local to the entity, Z up, alpha 1 | Read from the game's file, 2026-12-13 |
| A float texture of our own points can be written through REDbridge with no texture importer | Written and read back, 2026-12-13 |
| Our points draw in the game with the game's material | **Seen in the game, 2026-12-13** (game 2.51): the spike's 262,144 points, in their colours, in place, with the material's shimmer |
| What a cloud needs | An entity file whose mesh component has `numInstances` set (the cloud mesh is 64 quads; 4,096 instances draw 262,144 points). A bare mesh spawn with no instance count draws nothing. The game's own cloud entity draws outside its quest the same way |
| A cloud needs its reveal effect | No: it draws as soon as the entity is spawned |
| Colours | A plain float colour texture works; the game's compressed format is not needed |
| Points are walkable | No: points carry no collision. Walkable objects need colliders of their own |
| A solid metal object beside the points | Works with the game's standard metal material (`engine\materials\metal_base.remt`) once its values are set: full metalness and low roughness give polished metal. With no values it is matte grey, as Mikoshi's floor mesh is by itself |
| Reflections in polished metal | **The sun reflects; the points do not.** Likely because the material places points in the shader, where the game's reflections cannot see them (unverified). A shiny object mirrors the sky, the sun and other solids, never the clouds |
| A solid hides points behind it | Yes: a cactus of the game's world hid the cloud's points behind it (2026-12-13) |
| A glowing mesh as a sun | The game's glowing cube showed 400 m away, spawned with `alwaysSpawned`, with a halo and a reflection in metal. The halo is square because the mesh is a cube: a sun of our own is a disc or a sphere with a glowing material |
| Far objects | A spawn 300 m or more from V times out unless it is `alwaysSpawned` |
| The game's Blackwall entity | **Did not show** outside its scene, with its reveal started, and as a copy on the Default render layer. Its sound plays. Its material is not the clouds': it has a blended pass, and a texture named `VideoRT` (likely fed by a video the scene plays; unverified). Parked: the boundary is drawn as a cloud of our own |
| How far away a mesh still draws (for a dome and a sun) | 400 m seen; further unverified |
| The reveal and dissolve animations, V's cyberspace body, the post effects | Not researched |

## The direction

Agreed with the owner in chat on 2026-12-13, to be confirmed by the spike.

| Point | Direction |
|---|---|
| Points and solids | A level mixes them: each model is shown as points, as a solid object, or both |
| Sky and sun | The author's own: a sky dome mesh with an image, and a glowing sun, so their look is under the author's control |
| A level is a session, not a place | It is spawned in a reserved spot when V enters and removed when V leaves; V returns to where they were. An opaque dome hides Night City |
| The way in | Not the hub's map list. A netrunner chair (the lighter route) or an ice bath (a deep dive, as the Voodoo Boys' scene) placed in the world, with a "Jack in" choice on it; a plain list of levels as the fallback and for testing |
| Placing the chair | A cloned chair entity that EDGEbuilder can place, such as in V's apartment |
| What the jack-in spike showed (2026-12-13) | The game's player poses play on V and V is given back. The ice tub pose carries its own climbing in and looked good with no tub at all. The chair poses face the right way on the game's netrunner chair but V floats above the seat, and V clips into the Voodoo Boys chair: a pose plays at V's feet, so each chair and pose pair needs its own height and place. V's first person view cannot look down at the seat |
| Collision | Unseen box colliders from the plane and the solid models. The point cloud itself has none |

## From level to game

| Stage | What happens |
|---|---|
| Author | A level file: the plane, the placed models and how each is shown, the dome's image, the sun, where V arrives |
| Convert | Each model's surface is sampled into coloured points, split into chunks |
| Preview | The points drawn in the editor's 3D view, close to the game's material |
| Bake | Through REDbridge: the textures, the meshes, the collision entity, and a small REDnode app |
| Visit | The app spawns the level, holds the weather, takes V in, and puts V back on leaving |

## The parts

| Part | Where | What |
|---|---|---|
| The VS Code extension | `src/` | The editor, the preview and the bake |
| The in-game half | `packs/edgespace` | A REDnode app pack: entering and leaving levels, the jack-in chair |
| REDnode | Its own repo | What must run in the game's runtime |
| REDbridge | Its own repo | Reading and writing game files |

## Many levels, not one space

Decided with the owner on 2026-12-13: cyberspace is **many separate levels**, each designed on its own, not one big space.

| Why | |
|---|---|
| A level is a session | It is spawned on entry and removed on leaving, so only one exists at a time anyway |
| The budget is per level | Points, colliders and the dome are sized for one level; one big space would have to stream |
| Mods do not collide | Two authors' levels never need to agree on coordinates |
| The editor follows | One file per level, one editor tab per file; a project holds as many as the author likes |

A sense of one connected cyberspace comes from **links**: a marker in one level that takes V to an arrival in another.

## Levels are large

The owner's picture (2026-12-13): a level is a wide exterior landscape, not an indoor space. Structures stand what looks like miles apart; V moves between them mostly by fast **zip lines**, walking only a little. A facility can be entered from the landscape, as buildings are in Night City.

| Consequence | Direction |
|---|---|
| Size | A level is kilometres across. The game's world reaches about 16 km from its centre, which bounds a level |
| The ground | Not a field of points per metre: over kilometres that is millions of points. The ground is drawn sparsely (lines, or a material that draws its own pattern); the points are spent on structures |
| Far structures | Each structure needs a cheap far look (few points, or a glowing outline) and its full points only when V is near |
| Streaming | Night City streams its content by sectors as V moves. A level spawned at run time has no sectors, so the in-game half streams it itself: each structure is brought in and taken out by V's distance. Baking a level into real sectors is the other route; it gives the engine's own streaming but fixes the level to one place in the world. Not decided; not tried |
| A facility's inside | **A level swap** (decided with the owner on 2026-12-13): the inside is its own level, reached by a link at the door, and a link inside leads back out. Nothing has to stream. A seamless inside, streamed in near the door, is not planned |
| The edge | A Blackwall bounds the landscape (the owner, 2026-12-13), reusing the game's own. Read from the game's files: the Voodoo Boys scene's Blackwall is one entity, `base\fx\meshes\cyberparticles\q110_blackwall.ent`, with 11 mesh parts: three wall layers, a floor strip, and close, far and distant extensions to each side, out to 1.3 km either way. It is drawn by a material of its own (`cyberparticles_blackwall.mt`) that makes its points from a size and a count, with no baked points, so it costs no point budget. One wall is straight and about 2.6 km wide; a level's four edges take four of them, or copies with the size changed. **Not tried** outside its quest |
| The edge, per side | The owner (2026-12-14): an open exterior with a horizon is wanted, and the visible Blackwall may stand on one side only; the other sides are not decided. So the boundary becomes a choice per side: a visible wall, or an unseen limit with the open view kept (the ground's lines and the sky go on past it; V is stopped or turned back). Format 1 has one `kind` for all four edges; per-side kinds come with the next format change. The game's own Blackwall did not show outside its scene (the table above), so a visible wall is drawn as a cloud of our own |
| The horizon | What makes an exterior read as open: the ground's lines running on past where V can walk, a sky dome with a bright band at the horizon, the sun low over it, and far structures in their cheap far look. **Not tried in the game:** how far away points still draw (the scene's own Blackwall has parts 1.3 km out, which suggests far), and what hides Night City around the level (the sky dome as a solid shell, since a solid hides what is behind it, or a place for the level far from the city) |
| Zip lines | Part of the level file: a line from one point to another that carries V fast. How V is moved along it in the game is not researched |

## A level file

One file per level, `<name>.edgespace.json`, format 1. Models sit beside it in `models/` and are named by relative path. Positions are metres, Z up, as the game's; `yaw` is degrees about Z, 0 facing +Y.

| Part | Fields |
|---|---|
| The level | `format`, `id` (stable, used by doors, links and quests), `name`, `notes`, and `spot` (where its middle stands in the game's world, metres: the bake sets it, none before the first bake) |
| `ground` | `size` [x, y] in metres, `show` (`points`, `none`), `spacing` of its grid lines, `color`. Always walkable. Minimal by intent: a grid of sparse lines (the owner, 2026-12-13) |
| `boundary` | `kind` (`blackwall`, `none`): what stands at the ground's four edges. `style` (`columns`, `dots`, `glyphs`; columns when the file has none): the Blackwall's look |
| `look` | `tint`, `pointSize`, `density` (points per square metre, the level's default) |
| `sky` | `top` and `horizon` colours, an optional `image`, `radius` |
| `sun` | `shown`, `azimuth`, `elevation` (degrees), `size`, `color`, `strength` |
| `objects[]` | `id`, `name`, `model`, `position`, `yaw`, `scale`, `show` (`points`, `solid`, `both`), `density` and `color` (each optional, over the level's), `walkable` (gets colliders), `motion` (optional: `kind` `spin`, `bob` or `pulse`, with `speed` and `amount`) |
| `markers[]` | `id`, `kind`, `name`, `position`, `yaw`, and for a link `to` { `level`, `marker` } |
| `zips[]` | `id`, `name`, `from` and `to` (positions), `speed` in metres a second, `twoWay` |

### Markers

| Kind | What it is |
|---|---|
| `arrival` | Where V appears. A level has at least one; the first is the default |
| `exit` | A spot where V may jack out. With none, V may leave anywhere |
| `waypoint` | A named spot other tools can point at, such as a quest's destination |
| `link` | Takes V to an arrival in another level |

**Quest pathing** (the owner, 2026-12-13; not designed): a quest destination in cyberspace is a level id and a marker id. In Night City the path leads to a chair or bath that opens that level (the quest's author picks which); inside, it resumes to the marker. So marker ids are stable and never reused.

### What happens at a marker: quest facts

Decided with the owner on 2026-12-13. In Night City a quest's trigger area and marker are tied to a NodeRef, a named place baked into the world's sectors. A level spawned at run time has none. So the in-game half watches V's distance to each marker and, when V arrives, **sets a quest fact**; a quest waits on that fact, which is a condition the game's quests already have.

| Point | Direction |
|---|---|
| The fact's name | Made from the level's id and the marker's id, such as `edgespace_<level>_<marker>`. Exact form not settled |
| Who uses it | EDGEquest waits on it (a place in a cyberspace level becomes a wait on the fact); an EDGEdirector scene starts at it and is placed from the marker's position; links and exits use the same watcher |
| How near is "at" | A radius per marker. Not in format 1 yet |
| The marker V follows | A pin registered at the marker's world position at run time, as the Hong Kong map's script does. No road path applies inside a level |
| Entering and leaving | Facts for V being inside a level at all, so a quest can tell |

Not built and not tried. A `request` issue goes to EDGEquest once a level runs in the game.

### A map of the level

The owner's wish (2026-12-13): a map while inside a level, looking as the game's maps do (Night City's, Hong Kong's), with no special material. Not designed; what is known:

| Point | State |
|---|---|
| A second map screen works | Proven by the Hong Kong map: its own model on the game's map screen, pins, V's marker, and the right map opening by where V stands |
| The map's model | Can be made by the bake from the level itself: its structures as simple meshes in the game's map materials, the ground's outline, the Blackwall as its edge, zip lines as thin strips. EDGEmap's bake already turns models into map meshes |
| Markers | Arrivals, exits, links and waypoints become map pins |
| Lining up | A map and its place must share coordinates for V's marker and the pins to sit right. On 2026-12-13 that meant one fixed spot in the world for every level; since 2026-12-26 each level has a spot of its own and a map lines up by the level's own middle ("The bake" below) |
| Several maps installed | Each map mod replaces the game's menu list today (EDGEmap's open item). Levels' maps should go through EDGEmap's framework, not a second scheme |
| Travel on the map | A click on an arrival's pin could take V there, as Hong Kong's does. Optional |
| The map is an EDGEmap map | The owner's idea (2026-12-13): a level names an EDGEmap map as its map, and that map opens from the hub while V is inside the level. So the map is made and edited in EDGEmap, with its markers, districts and look, and EDGEspace only points at it. EDGEspace can write a first map from the level (its structures, edge and markers) for the author to refine. The level file gets a `map` field for the map's id; not in format 1 yet |

### Motion

The owner's picture: sparse levels with prominent structures V moves between, and animated geometric objects standing for hacking defence systems. `motion` is the simple looping kind (a spin, a bob, a pulse), previewed in the editor. A prop with an animation of its own would come from EDGEfab; not designed.

For the bake (from EDGEfab's reading of the game's files, 2026-12-23; the transform animator has been in the game since, see below): the game moves objects forever with no skeleton and no clip in two ways. On an entity, `gameTransformAnimatorComponent`: `animations[]` with `autoStart`, `looping`, `timeScale` and a timeline of `gameTransformAnimation_RotateOnAxis` (axis, `numberOfFullRotations`, `startAngle`, `reverseDirection`) and `gameTransformAnimation_Move` (start and target, an easing or a curve); the mesh component is bound to it by name with an `entHardTransformBinding`, and an animator can be bound to another, so an object can turn while it floats (examples: `base\gameplay\devices\holograms\casino_chip_a.ent`, the bobbing `base\fx\environment\holograms\japanese_lanterns\japanese_lanterns_hologram.ent`). In a sector, `worldRotatingMeshNode`: a mesh node with `rotationAxis`, `fullRotationTime` (seconds) and `reverseDirection`, needing no entity, likely lighter for a level of spinning shapes. `spin` maps onto either and `bob` onto a looping Move; `pulse` (a change of size) has no match found yet (a material or a clip, perhaps). EDGEfab's core `motion.ts` takes the same words and units for spin and bob (plus swing and slide) and writes these components; EDGEspace's bake can use it.

**Seen in the game (EDGEfab's props, by EDGEweb on 2026-12-28, game 2.51; passed on by EDGEfab):** the transform animator plays a spin, a bob, both together, a slide and a swing, looping, and still does after V went away and came back. A pulse was not among them. One catch: the game puts an entity's **first** component where the entity is, and drops that component's own `localTransform`. So an entity must not begin with a moving part that has a height or an offset. The game's own holograms begin with an empty `entPlaceholderComponent` (no place, no parent) and bind the animators to it by name with `entHardTransformBinding`. EDGEfab does the same since its 4fbaad1 (`addToProject.ts`, `movingEntityJson`; `motion.ts`); that mend has not been seen in the game yet. Today's bake is not touched by it: its cloud and ground parts all sit at the entity's own place.

### How a level plays out (the owner's idea, 2026-12-23; not designed)

The owner, coming into focus, not thought through: a cyberspace level plays out. Things are placed; some spin or animate endlessly; others move between points or round a path between structures, at set times or in answer to events (V coming near, for one). Among them are abstract "vehicles": digital manifestations of things like space ships, smaller moving objects that resemble vehicles, not cars. So EDGEbuilder's scenes and EDGEdirector's direction have a part in a level.

Three layers, as it reads today:

| Layer | What | Whose |
|---|---|---|
| Placed, looping | Structures, objects, the look; endless spin, bob and the like | EDGEspace (`motion`; baked through the game's transform animator or a rotating mesh node, see Motion above) |
| Paths | Routes between structures, open or looped | EDGEbuilder's paths ([its docs/paths.md](https://edgemodders.github.io/EDGEbuilder/paths.html), built 2026-12-22): a `path` object in a scene file (format 3, a draft), smooth or corner points, one curve rule every tool draws the same (centripetal Catmull-Rom handles on cubic Béziers), and a place at any distance along it for an even speed |
| When and why things move | A mover travels a path at a time, or when V comes near, or on another event | EDGEdirector: a scene is a timeline of tracks; pins are named places a timeline uses, with "start when V is near" already designed; EDGEbuilder's scenes are its Sets, the stage |

Questions for when it is designed:

- Is a level a Set for EDGEdirector (as EDGEbuilder's scenes are), with the level's movers and paths its cast and routes?
- Where a level's paths are made and kept: in the level file in EDGEbuilder's path format (EDGEspace's editor drawing and editing them with EDGEbuilder's curve module), or in an EDGEbuilder scene the level names.
- How a mover moves in a player's game: a fixed loop baked into the game's own transform animator (its Move items take a curve or easing, so a path becomes a chain of moves), or driven at run time by EDGEdirector's player through REDnode (any timing and any trigger, but the movement is placed by calls, not by the engine each frame), or both: baked loops for the endless kind, the director for the event-driven kind.
- The abstract vehicles: made in EDGEfab (props), perhaps as points or glowing lines as the spike's cyberspace vehicle did; whether they need physics at all, or only to be seen.

### The authoring flow (the owner, 2026-12-23; proposed, not agreed)

Simpler than the three layers above, in the owner's words: the cyberspace editor opens EDGEbuilder and EDGEdirector scenes and everything in them spawns into the level, paths included. A level can hold many scenes; baked ones spawn by the game's own streaming; an EDGEdirector scene may have other conditions, deferred.

| Step | Who | What |
|---|---|---|
| 1 | EDGEspace (the editor and the in-game app) | The core level: its size and look (floor, grid, sky, sun, stars, the horizon band, the time and the darkness), as the spike app's controls do now |
| 2 | EDGEbuilder, in the game inside the level | One or more scenes: buildings, props, objects, paths |
| 3 | EDGEdirector | Some of those scenes scripted: motion along paths, timing, people doing things and talking |
| 4 | EDGEquest | Missions and conversations with those people, and the player's events: approaching a structure starts music, a line, a quest step |

Joins to work out between the tools (Claude's reading, 2026-12-23):

1. **The level's place in the world.** A level occupies real coordinates (the spike's sites are high over the western sea); EDGEbuilder scenes are in world coordinates too, so they land inside a level only if it reserves its place. Many levels from many modders need a site each, and a check for overlap.
2. **What streams by itself and what does not.** Baked content (EDGEbuilder's sectors, paths kept with them) streams by the game's own logic. EDGEdirector scenes are played at run time by its player through REDnode, so they need a start (entering the level, V near a pin), and a player needs REDnode for them; baked parts need only ArchiveXL.
3. **The level's look baked.** The spike spawns floor, sky, sun and stars live; a shipped level has them as sector content (the darkness area already is). The in-game app becomes the editing tool.
4. **The way in and out.** The tub, the fade, the warp and V's way back; likely EDGEquest's (a quest step sends V in and brings V back), the level giving its arrival point.
5. **Moving through a large level.** The floating camera and the zip lines: the level format has markers and zip lines; something must run them in the game, and no tool owns that yet.
6. **Props in the cyberspace look.** EDGEbuilder places the game's props as they are; in a cyberspace level they may be wanted as points or glowing lines (as the spike's vehicles), so EDGEspace's bake turns a scene's meshes into either, chosen per object.
7. **Editing inside the level.** Building in EDGEbuilder inside a level needs the level's look loaded while editing: the spike app grows into that.
8. **Leaving gives the world back.** A level on the game's own sky gives back the hour and the weather on the way out; a save made inside a level loads right.
9. **One package.** The level, its scenes and its quest ship as one mod (EDGEspace's Add to Project is the start).

The owner's first answers (2026-12-23; to address fully later):

| # | The owner |
|---|---|
| 1 | Somewhere the sky is visible, as the spike's sites are; specifics after more testing |
| 2 | Scenes run by EDGEquest spawn on mission state or when V approaches the mission area; that can spawn an EDGEdirector scene, which can spawn its EDGEbuilder scene. Other EDGEbuilder scenes are permanent sets in the level |
| 3 | Baked and packed into a mod by the EDGEspace extension and/or the EDGEspace in-game app, which the spike app becomes |
| 4 | Ways in at places in the real game: a fixed tub prop V climbs into, or one EDGEquest spawns for a mission, entered at the mission's stage |
| 5 | Modes of travel: V's own body (perhaps another mesh with glowing lines), a detached camera alone, or an object avatar such as a point of light |
| 6 | EDGEfab likely makes new props in the cyberspace look, the author choosing what to place; better still, any prop given the cyberspace shader or the looks made for cyberspace (wireframe and the like): research needed. **Found for vehicles, 2026-12-23 (the spike's cyberspace vehicle):** spawned by its record with an appearance name that does not exist, a vehicle comes with no visible surfaces of its own and still drives; our point cloud and glowing wireframe, added as components, are all that shows ("It looks amazing!!"). Likely the same for props, untried |
| 7 | The tools for editing inside a level: EDGEbuilder and the new EDGEspace app |
| 8 | Yes |
| 9 | The EDGEspace extension bakes and bundles everything into one package, pulling in scenes that live in the Library on their own without moving them, since they may belong to other mods too. Copying an asset or scene into more than one project and shipping them all is the author's call: the tools do not prevent it, and point it out where practical without getting in the way of the work |

## The editor

Phases that do not wait on the spike:

| Phase | What |
|---|---|
| E1 | The level file, the level editor (one tab per level), and the side bar's Level, Models and Properties views |
| E2 | The Desk, the Project view and the Library, as the other EDGE tools have them |
| Later | Game Assets (the game's own meshes, through REDbridge), Add to Project (the bake), Play |

The side bar:

| View | Shows |
|---|---|
| Desk | Levels being worked on outside any project |
| Project | The open WolvenKit project's levels |
| Library | Levels kept for reuse, in the shared EDGE Library |
| Level | The active level's parts: ground, sky, sun, its objects and its markers |
| Models | The models beside the active level, to place |
| Properties | The selected part's values |

The level editor draws the ground, each object as points, as a solid, or both (the points sampled from the model's surface in the editor, with a count against the game's 262,144 a chunk), the sky dome and the sun, and the markers. An object is picked by a click, and moved, turned and sized with a handle or by its numbers. A switch shows the level close to the game's look (dark, glowing points) or plainly.

## E1 and E2: built

Built on 2026-12-13 in EDGEspace 0.1.0. The hand tests are in [Tests](testing.html): **passed by EDGEweb's run on 2026-12-28**, by script inside EDGEkit; nobody has run them by hand. Also checked by the unit tests and by `tools/preview` (the editor's page in a headless browser).

Nothing here writes game files or calls REDbridge or REDnode. Add to Project is a copy of the level's file and its models folder.

### What the build settled

Choices the design above left open. Each is small and can change.

| Point | Choice |
|---|---|
| Ids | An object's is `obj_` and six random letters and digits, a marker's `mk_`, a zip line's `zip_`. Random and not counted, so a removed id does not come back (to 1 in 2 thousand million) and the file keeps no counter. A file written by hand may use any ids that are not repeated |
| Arrivals | The file may have none while it is worked on (the editor says so); the editor does not remove the last one, or make it another kind |
| Reach | "Within 8000 m of the origin horizontally" is read as X and Y each from -8000 to 8000, the ground's own limit |
| `yaw` | Counter-clockwise seen from above; 0 faces +Y |
| The sun | `azimuth` is a compass bearing (0 at +Y, 90 at +X); `size` is degrees across the sky |
| `motion` | `spin`: `speed` degrees a second about Z, `amount` not used. `bob`: `amount` metres up and down, `speed` times a second. `pulse`: grows and shrinks by the share `amount`, `speed` times a second |
| `scale` | One number, the same along all three axes |
| An object's point colour | The model's vertex colours; else its texture, times its base colour; else its base colour when that is not plain white; else the object's `color`; else the level's tint |
| An object's points | Its surface in the level (its model's area times its scale squared) times the density, at most 4 chunks (1,048,576). Seeded by its id, so they are the same each time |
| The ground | Drawn as lines by its material, not as points, and not counted. `show` keeps the file's words: `points` shows the grid, `none` hides it |
| The sky's `radius` | Kept in the file for the game. The editor draws the sky and the sun round the camera |
| The boundary | The editor's Blackwall is 45 m tall and ours, not the game's entity. Since 2027-01-01 it is drawn from the points the bake puts in the game |
| On disk | A level has a folder of its own: `<name>/<name>.edgespace.json` with `models/` beside it. In a project that is `source/raw/edgespace/<name>/`; on the Desk and in the Library the same path inside an item folder `<name>.edgespace.asset` with an `asset.json` of kind `edgespace` |
| The Desk | `%LOCALAPPDATA%\EDGEspace\desk` |
| The project | REDcode's open project when REDcode is installed and has one; else the project round the level in front; else the open folder's. REDcode is not needed |
| A link's target | Looked up among the levels kept beside the level, and the Desk's |

### Code map

Pure modules have no `vscode` import and are unit tested.

| File | What |
|---|---|
| `src/model.ts` | Pure. The level file: its types, defaults, `newLevel`, `parseLevel` (faults name their field), `levelProblems`, ids, and the edits (`addObject`, `addMarker`, `addZip`, `duplicateItem`, `patchItem`, `removeItem`) |
| `src/points.ts` | Pure. Point counts and chunks, the cap for one object, how many points a far object is drawn with, the sun's direction and size, a seeded source of numbers |
| `src/viewState.ts` | Pure. The camera's view of each level, kept on this PC, never in the level file |
| `src/levelFiles.ts` | Pure. A level on disk with its `models` folder: `copyLevel`, `keepModel`, `modelFiles`, the levels beside a level, a link's target in words |
| `src/desk.ts` | Pure. The Desk's items: `asset.json`, new, duplicate, copy to the Desk, the version raised at a save |
| `src/library.ts` | Pure. The EDGE Library: its root (`%APPDATA%\EDGE\library.json`), folders, items, Add to Library, the came-from note (`source/library.json`) |
| `src/projectFiles.ts` | Pure. A project's levels: finding the project, listing, Add to Project (a copy) |
| `src/editor.ts` | The custom editor `edgespace.editor` over `*.edgespace.json`, and the page's HTML with its content policy |
| `src/session.ts` | One open level: its document, selection, the models and sky picture sent to the page, the page's messages. Every change is a document edit, so undo, redo and save are VS Code's. The hub knows the level in front |
| `src/views.ts` | The Level view and the Models view |
| `src/properties.ts` | The Properties view's host side |
| `src/storeViews.ts` | The Desk, Project and Library views |
| `src/storeCommands.ts` | Their commands: New Level, Open, Duplicate, Remove, Add to Project, Add to Library, Copy to the Desk, Reveal, Copy Path, Refresh |
| `src/extension.ts` | Registers the views, the editor and the level's commands (Add a Model, Add a Marker, Add a Zip Line, Rename, Duplicate, Remove, Frame All) |
| `src/webview/level.ts` | The editor's page (three.js): the scene, the camera, picking, the handles, the tool bar, the status strip, the messages |
| `src/webview/shaders.ts` | Its materials: the ground's grid, the Blackwall, the sky, the sun, the points |
| `src/glb.ts` | Pure. A GLB's surface: triangles, vertex colours, base colours and pictures, Z up |
| `src/surface.ts` | Pure. That surface turned into coloured points. The editor and the bake share it |
| `src/webview/sampling.ts` | The page's side of it: pictures decoded by the browser, points made a round at a time |
| `src/sky.ts` | Pure. The sky's colour by height, the same sum as the editor's shader |
| `src/bake/cloud.ts`, `src/bake/pictures.ts` | An object's points as the game's textures, meshes and entity; PNG and JPEG without a browser |
| `src/bake/look.ts` | A level's surroundings from its own values: the files, and where each piece stands. It uses `floor.ts` (the lines), `dome.ts` (the sky and the sun's ball), `environment.ts` (the darkness), `materials.ts` and `shape.ts` (a shape of ours as a GLB) |
| `src/bake/ground.ts`, `src/bake/spot.ts`, `src/bake/sector.ts` | The ground V stands on; the level's spot in the world; the sector, its block, the darkness's area and ArchiveXL's file |
| `src/bake/bake.ts` | The whole bake, into a folder of its own, and what it leaves out |
| `src/bake/install.ts` | Those files into the project and out again, by the record beside the level |
| `src/bake/write.ts`, `src/bake/files.ts` | Writing the files through REDbridge; what a file and a piece are |
| `src/bakeCommand.ts` | Bake Level: its questions, REDcode's REDbridge, and what it says; Show What to Know, from the bake's record |
| `src/placing.ts` | Where a new model goes: the middle of the view, or beside what stands there |
| `src/webview/props.ts` | The Properties form |
| `src/webview/style.ts` | Both pages' styles |
| `tools/preview/preview.mjs` | Draws the editor's page in headless Chrome or Edge: `cyber.png`, `plain.png`, `high.png` in `tools/preview/out/`; `--check` makes a few clicks and keys, in real time over the browser's debugging port, and says what the page sent |
| `tools/bake/check-cloud.mjs`, `tools/bake/check-look.mjs` | Bake two objects, and a level's surroundings, with the real game's files through REDbridge, and read them back |
| `tools/bake/check-level.mjs`, `tools/bake/check-command.mjs` | Bake a whole level, pack it and follow every file it names; and the command inside a real VS Code |
| `tools/preview/make-models.mjs` | Makes the three GLB models in `test/fixtures/models/` |
| `test/fixtures/sample.edgespace.json` | The sample level: 3 km across, five structures, two zip lines |

### Not built

| What | State |
|---|---|
| The rest of a level in the bake, the app pack, Play, Game Assets, an MCP server | Later phases; no button stands in for them |
| Refresh from Library | EDGEhack has it for a project's quickhacks; left out here. The came-from note is written, so it can be added |
| A far look for a structure | The editor draws fewer points from afar; the game's far look is not designed |
| A marker's radius, quest facts, the level's map | In the design above; not in format 1 |

## The way in and an open exterior: what the spikes found (2026-12-14)

Run in the game (2.51) from the spike project `Projects\CyberspaceSpike`; its README has each run. These are findings and the owner's wishes for the build plan, not a design yet.

**The way in.** The owner wants the whole sequence built into EDGEspace; to talk through once the editor's tests start.

| Step | Found |
|---|---|
| The tub | The pose's own tub is a chest freezer, `poor_refrigerator_c.mesh`. With the pose `player__sit_ice_tub__sit_around__01.workspot` (it climbs in and loops) V starts 0.80 m along the tub from its origin end, on its centre line, 0.05 m above its origin, facing along it. The owner uses this tub for now and would alter it for a new one |
| The chairs | Both fit V with the pose "Netrunner chair, leaning back" (2026-12-28): the Voodoo Boys chair 1.20 m behind V's start spot at the same height, the game's netrunner chair 1.34 m behind and 0.19 m up. That pose ends by itself within about 7 s, so a door on a chair needs a looping pose of our own. A solid seat spawned at V's feet lifts V onto it, so the seat has to be there before V steps to the start spot (numbers in `spike/NOTES.md`) |
| The ice | The game's own piece, `npc_adds_ice_cubes__sim_bathtub.ent`, 1.08 m along the tub and 0.14 m up, turned 90°; its effect `enter_bathtub_effect`; the sound is the event `q110_sc_13_V_goes_in_bathtube_ice` |
| The choice | A dialog choice near the tub, written into the game's dialog list by a script and taken with the game's own key. REDnode has no call for it yet |
| The jumps | V snaps to the start spot, then to where the pose's entry begins. A fade to black around both hides them (1 s held after the pose starts) |
| The transition | V carries the game's own effects, `warp_into_cyberspace` (the one the owner knows, a short screen swipe with sound) and `cyberspace_teleport`. The warp covers the screen for well under a second, about 0.5 to 1 s after it is asked for, so it cannot hide a swap by itself (seen 2026-12-28): a black sheet has to close behind it and stay until the swap is done (spike 0.10.18, not run). The cloud's own `reveal_effect` after it looks good |
| The trip | In and out ran: the tub, a wait, the cover, V in the level, "Jack out", V back in the tub and out of it |

**An open exterior.** The owner's aim: a large landscape with a horizon, a round sun and a sky dome, Night City hidden.

| Piece | Found |
|---|---|
| A place to stand | An unseen solid ground of our own (one box collider, 4 km square) holds V 1.5 km and 3 km above the city |
| Hiding Night City | Height alone does not: the city shows in the distance. A dome around the level does |
| The sun | Phantom Liberty's glowing sphere, `ep1\lighting\emissive_sphere.mesh`, reads as a round sun |
| The dome | The game's sky hemisphere and its inward-facing sphere both work as a dome up to 1.9 km. At 5 km the owner saw an opening below the dome creeping above the horizon, perhaps the dome tilted; not explained yet |
| The game's own look | Cyberspace in the game is environment settings (fog, atmosphere, clouds, light, colour grading): `24h_cyberspace.env` and `.envparam` files. How one is applied to a place is not read |
| Weather | REDnode's weather call does not work on game 2.51 |
| Fine detail on a large mesh (2026-12-21) | Lost. The game stores a mesh's corners as 16-bit numbers scaled to its half size, so a mesh 12 km across places corners in 18 cm steps: thin grid lines snapped to nothing or to fat lines at uneven gaps. A floor grid is built from 1 km tiles (1.5 cm steps); anything with fine detail stays a small mesh, placed many times |
| The game's light on our floor (2026-12-21) | With the game's sun up and our darkness off, the black floor glares toward a low sun (any surface reflects at a grazing angle) and a dark dome makes the game's exposure rise. The level's own environment (the game's sun and moon off, a fixed camera) is needed under a dome of ours |

**For the build plan (the owner, 2026-12-14):**

| Wish | Detail |
|---|---|
| A companion app in the game | A REDnode app beside the VS Code editor, where a level's look is designed live: the sun's size, style and colour; the floor's size, material and features (grid lines on or off, their colour and spacing); the sky's type, texture and features (stars, clouds). The owner's first list for it (2026-12-21): grid line spacing, colour and glow strength; sky type (sunset, dusk, midnight with stars); sun size, type, colour, place, brightness and haze. The Jack-in spike 0.8.0 tries these as its "The look" section |
| Size | Exterior levels need 5 km and more |
| The horizon | A perceptible horizon, likely from a glow at the sky's foot meeting the floor |
| A set sun | A sky whose sun has set below the horizon. Baked into the dome: cyberspace has no passing of time |
| The game's own sky as a choice | The owner, 2026-12-21: no dome (the game's own sky over the black floor) looks good and stays an option. A level that uses it sets the hour and the weather as V enters and gives the game's own back as V leaves. REDnode already holds and gives back weather; the hour was set in a test with `SetGameTimeByHMS` and set back by hand |
| Sky brightness from dark to light | The owner, 2026-12-21: every sky dome tried was far too bright, and its brightness choice changed nothing (the game's `skybox.mt`). A level's sky needs a control from dark to light; the spike now draws its skies on a glowing material at a range of strengths |
| The horizon band (found 2026-12-21) | The game's glowing material (`metal_base`) takes its colour only from its colour setting (EmissiveColor); a picture on it gives brightness only, so a gradient painted in a texture shows as a warm white. A coloured gradient is built as thin stacked strips, each its own colour: 48 strips read as smooth, and the owner liked the result. The level's horizon band (its colours, the height of each, how they blend) is written into those strip colours; a gradient of the modder's own needs the strips made again (a bake, or a REDbridge call from the companion app) |
| Fine lines and the anti-aliasing (2026-12-21) | Far grid lines shimmer and look dim: they are thinner than a pixel and the game's anti-aliasing (DLSS or TAA) moves them between pixels. Wider lines farther out and coarser spacing farther out help; the owner is checking with DLSS off |
| Hiding the dome's foot | The floor is drawn past the dome in every direction, so the dome's open underside is never seen |
| Floors | A choice of floors is useful |
| Moving through a large exterior | V does not run around on her body there: a floating camera avatar, and zip lines between points of interest placed in the level designer (in the game or in the editor). So a large exterior needs no walkable ground of its size |

**No sun or atmosphere of the game's (the owner, 2026-12-15):** a cyberspace level should have none of the normal game environment's sun and atmosphere, or have it in total darkness, so the level brings its own sun and light. Seen the same day: by day the game's exposure makes a sky dome blinding, so a dome alone is not enough. Read from the game's types (not tried): an environment is a `worldEnvironmentAreaParameters` file (`.envparam`) whose settings include the sun's and moon's colour and size (`LightAreaSettings`), the sky's colour, skylight and stars (`AtmosphereAreaSettings`), the exposure's limits (`ExposureAreaSettings`), fog and clouds. The game applies one to a place in three ways: a `worldEnvAreaNotifier` on a trigger area node in a sector (the file, a priority, fade distances, blend times), a quest node (`questPlayEnv_NodeType`: enable, the file, a blend time), and as a weather state of the world. Only `worldTriggerAreaNode` carries notifiers, so there is no entity to spawn for it: a level would bring a sector with one trigger area around it and an environment file of its own, which fits a baked level at a fixed place. The game's own cyberspace files (`24h_cyberspace_v002.envparam` and the rest) are the starting point.

**The darkness spike ran on 2026-12-18 and works** (game 2.51; the spike's README has the five tries). A trigger area with an environment notifier in a sector of our own applies its environment: at noon the sky is black and only the level's own pieces give light, 300 m from the area's middle too. What a level's bake must get right: the notifier's priority has to be in the game's range (the game's pattern has 6, 7 works, 20 was ignored without a word), and the area can be the game's own outline made large by the node entry's scale. The game's own cyberspace file gives a black sky at noon as well, since its far plane of 600 m leaves no sky to draw. So a level carries its own darkness through its sector, and REDnode #71 is not needed for EDGEspace. Still to settle: a shape of our own for the area, whether the file alone is enough without the settings in the notifier, and how far the area can reach.

**A designed horizon (the owner, 2026-12-17):** the game's natural light will not give the artificial look wanted, so the sky gets a band of colours at the horizon that the author designs: the band's height, the number of colours, each colour's own height, and how it blends into the next (how abruptly). A reasonable default: dark midnight blue or black overhead, and a sunset band from deep purple through reds and orange to yellow at the horizon. Other combinations must be possible, such as black to deep blue to purple only, for a lower sunset.

Proposed shape, not agreed, for the next level format (format 1's sky has `top`, `horizon`, `radius` and `image`):

| Field | Meaning |
|---|---|
| `sky.top` | The colour overhead, above the band |
| `sky.band` | A list of stops, from the horizon upward. Each has `color`, `height` (how far up this colour reaches, in degrees above the horizon) and `soft` (0 a hard edge into the next colour, 1 a blend over the whole of its height) |
| `sky.brightness` | One number for the whole sky, apart from its colours |
| Presets | Sunset (yellow, orange, red, deep purple, then the top), Low sunset (purple, deep blue, then black), and the author's own, kept with the level |
| `sun.direction`, `sun.height` | The sun prop is placed where the author wants it in the sky: its compass direction and its height, which may be below zero, so it can sit halfway under the horizon (the floor hides the lower part) |
| `sky.sunBloom` | Optional (the owner, 2026-12-17): the band is brighter where the sun is. Off, the band is the same all the way round. On, it has a `strength`, a `width` (how far round the horizon it reaches) and a `height`, and it follows the sun's direction |

The editor draws the band live on its sky; the bake writes it into the dome's texture, which is what the spike's `tools/make_sky.py` already does for one fixed sky; the in-game companion would change it in place. The two colours of format 1 (`top`, `horizon`) read as a band of one stop.

The sky: the game's sky hemisphere carries `base\materials\skybox.mt`, whose textures are `DiffuseDayTime` and `DiffuseNightTime`, so a baked sky is one texture of ours on the game's own dome. A glowing piece is `metal_base` with `EmissiveColor`, `EmissiveEV` and an `Emissive` texture (the game's round sun; our grid floor).

## The in-game app (draft 0, 2026-12-23)

The owner, 2026-12-23: what is known to work in the spike app belongs in the final EDGEspace app, until everything is there; still experimenting, not urgent. The app is a REDnode app, the Jack-in spike (`spike/apps/jackin-spike`) grown up: where a level's look is set live in the game (the owner's companion app of 2026-12-14), where the author stands inside the level while building with EDGEbuilder, and, with the extension, where a level is baked and packed (the owner's answer 3 above). Its files: the spike's `tools/` (the grid tiles, the strip band, the stars, the sun, the skies), moved into EDGEspace once agreed.

### What goes in: proven in the game

Each row worked in the game on game 2.51 (the spike's README has every run). The control is the spike's; "live" means it applies at once while V is in the level.

| Panel | Controls | Found |
|---|---|---|
| Level | Where: our darkness (the game's sun, moon and sky off, a fixed camera) or the game's own sun and sky; go in, come back | The darkness is an environment area in a sector of our own, priority in the game's range (7, not 20). A solid ground holds V kilometres up |
| Time | With the game's sky: the hour (half hours), held still, given back when V leaves | `TimeSystem.SetGameTimeByHMS`; held by setting it again every 20 s |
| Floor | A black floor to the horizon; a grid of glowing lines: spacing (2 to 50 m), colour (8), glow (EV 0 to 7), reach (2 to 12 km); far lines wider and farther apart | Lines are geometry in 1 km tiles (a 12 km mesh stores corners in 18 cm steps). The far lines' flicker was the game's frame generation: with it off they hold still (the owner, 2026-12-23) |
| Sky | A dome: sunset, dusk or midnight, brightness EV 0 to 12, radius, a turn; or no dome (the game's own sky) | On the glowing material; the game's own sky material takes no brightness. The dome's own colours are likely lost on that material (see the band); its brightness works |
| Horizon band | A gradient from the horizon up: preset (sunset, low sunset, dusk, lower still, synth), brightness (EV 1 to 8), height | 48 stacked strips, each its colour in EmissiveColor: the glow material takes colour only from there, its texture for brightness only. The owner: "looks great" |
| Sun | Ours or the game's glowing sphere; colour (8), brightness, size in degrees, height (0 is half below the horizon), distance, direction | A sphere placed by height and direction; seen half set |
| Stars | Sparse or dense, tint, brightness | Geometry (small squares facing the middle); stars baked into a sky texture streaked |
| Kept | Every setting kept between starts | The package's data folder, never its own folder |
| The way in | A tub at a place: a dialog choice, a fade over the jumps, the game's warp, the trip in and out | The door and trip spikes (ES6, ES7) |

### What does not go in (tried and dropped)

| Tried | Why not |
|---|---|
| A haze round the sun; soft rings for the band | `hud_markers_transparent.mt` is not see-through here: dark edges, a jagged pattern |
| Baked skies on the game's sky material | Takes no brightness: blinding at 2% |
| A gradient in a texture on the glow material | Brightness only: a warm white |
| A stretched grid texture; a grid repeated by LayerTile | Lines 23 m wide; nothing drawn |
| An inward-facing sphere as a dome | All black, no horizon |

### Open (experimenting)

- The band's colours of the author's own: the strips are made ahead; a gradient of one's own means making them again (a bake, or the app asking REDbridge and swapping the archive in, seconds a change).
- Light on V and props in our darkness. A lamp of our own lights at 2 m with a 12 m reach, and nothing at 20 to 80 m with a long reach; the limit is being looked for. The game's own directional light, in our sun's colour with no disc, is built and **not run** (2026-12-25).
- The sky as the author's picture (a PNG); the game's own star map and galaxy (`base\textures\stars\`); stars as shimmering cyberspace points.
- The point cloud room and props in the cyberspace look (points, glowing lines), and light vehicles (their own surfaces not yet switched off; they sink into our floor).
- The modes of travel (answer 5): V's body, a detached camera, an object avatar.

### The level file it writes

The app reads and writes the same `<name>.edgespace.json` as the editor, so a look set in the game is the level's. Format 1 has `ground`, `sky` and `sun` but not the proven controls; a format 2 (a draft, to agree) would add:

| Part | Fields |
|---|---|
| `world` | `site` (where the level sits), `darkness` (true: our environment; false: the game's own sun and sky), `time` (hour and minute, with the game's sky) |
| `ground.grid` | `spacing`, `color`, `glow`, `reach`, `farWider`, `farCoarser` |
| `sky` | `kind` (`sunset`, `dusk`, `midnight`, `none`), `brightness`, `radius`, `turn` |
| `band` | `preset`, `brightness`, `height` (later its own colour stops) |
| `sun` | as now, plus `kind` (`ours`, `game`), `distance` |
| `stars` | `density` (`none`, `sparse`, `dense`), `tint`, `brightness` |

The spike app keeps its settings in its own file today; the move to the level file comes with the app.

## Open questions

1. Does V look different inside (the game swaps V for a cyberspace body)?
2. Is anything beyond walking in scope, such as combat?
3. One level per mod, or packs of levels?
4. Does a level say whether it needs an ice bath or accepts a chair?
5. VR in a level (the owner's direction, 2026-12-23; research only, nothing designed or built): a headset with head tracking, a true 3D floating HUD touched with a wireframe hand, and controllers. REDnode's research is its [docs/vr.md](https://edgemodders.github.io/REDnode/vr.html) (spikes VR0 to VR5). The split, the owner's word on 2026-12-24: REDnode's session builds the runtime in native code (OpenXR in the plugin, head tracking, the stereo view, the HUD layer, hands and controllers) and writes that design, saying what it needs from a level; EDGEspace does the tooling (the editor, and what a level holds for VR: whether it is a VR level, its movement and comfort settings, its HUD's content). Anything EDGEspace needs from the runtime goes to REDnode as a `request` issue. EDGEspace's side waits for REDnode's design.

## The bake: the first piece (agreed with the owner, 2026-12-26; B1.1 to B1.3 built)

The aim: one level made in the editor, turned into a mod by a button, and visited in the game. The smallest level that proves the whole way: its floor, its sky, its sun and one object shown as points.

### What V finds in the game

| In the level file | In the game | Known from |
|---|---|---|
| `ground` | A black floor and lines in the level's spacing and colour, on a solid V stands on | The spike: seen |
| `sky` | Total darkness, and a band from the `horizon` colour to the `top` colour | The spike: seen with fixed presets. Two colours of the author's own: the same strips, not tried |
| `sun` | The glowing sphere at its bearing, height, size and colour | The spike: seen |
| The sun's light on V | The game's sunlight in the sun's colour | Works in the spike since 2026-12-28 (ES9-SUN), with two things to mend first; not in the bake yet |
| One object, `show` `points` | Its points, the same ones the editor draws, up to 4 chunks | The spike: one cloud of 1 chunk seen |
| The first `arrival` | Where V stands, and faces | The spike: seen |

Left out of the first piece, and named in a message when a level has them: more objects, `solid` and `both`, `walkable`, motion, the boundary, zip lines, links, exits, waypoints, the dome's picture. Also later: the tub and the way in, quest facts, the map.

### How it works

1. **Bake Level** on a level in the Project view. It needs REDbridge, and asks before it replaces an earlier bake.
2. The extension reads the few game files it starts from (the cloud mesh, a texture, the sphere, the cyberspace environment, an area) from the author's own game. None is kept in this repo.
3. It writes the level's files into the project's `source/archive`, under `mod\edgespace\<level id>\`, and one piece of world (a sector) that places them all.
4. The project is packed and installed as any WolvenKit project is. The mod needs ArchiveXL.
5. **EDGEspace for REDnode**, a first small app pack: a list of the levels installed, **Enter** and **Leave**. Enter takes V to the arrival; Leave puts V back.

### The steps, each checked before the next

| Step | What | Done when | State |
|---|---|---|---|
| B1.1 | The points: the editor's sampling becomes a shared module, written as the game's textures, mesh and entity | Unit tests; a baked cloud reads back point for point | **Done 2026-12-26** |
| B1.2 | The floor, sky and sun: the spike's makers rebuilt as tested code that takes the level's own values | Unit tests; the files read back | **Done 2026-12-26** |
| B1.3 | The sector and the environment area, and **Bake Level** | A test level bakes into a scratch project with no error; every path in the sector is in the archive | **Done 2026-12-26** |
| B1.4 | The app pack: the list, Enter, Leave | In the game: the owner's hand test | **Built 2026-12-28.** **Passed in the game on 2026-12-29**, in two runs |

**Seen on the first visit (2026-12-29): everything draws when the world places it**, the points, the sun, the sky's strips and the ground's lines. So the app need not spawn any of them.

### B1.1, the points: built

| Part | How it is |
|---|---|
| One source | The page and the bake read a model with the same reader (`src/glb.ts`) and make its points with the same code (`src/surface.ts`). three.js still draws the solid look. The reader is tested against three's own loader |
| Not the same to the last bit | A picture's colours: the browser and the bake decode a JPEG each with their own code, so a colour may differ by a step or two. The places are the same |
| Pictures | PNG and JPEG. Another kind (WebP) bakes in the material's base colour, and the bake says so |
| Files | A chunk is two textures and a mesh, and one entity draws up to 4 chunks. **All the level's objects share the chunks** (since 2026-12-29): a chunk costs the game 8 MB of textures however few points are in it, so a hundred small props in files of their own would cost a hundred. Each point is written where it is in the level, with its object's size, turn and place in it, and the entities stand at the level's middle. The count is the one the editor's status strip shows |
| An object's size | The material multiplies every place by its `WorldSize` (0.3316 in the game's own). The bake reads that number and divides each place by it. Without that, the first visit's ring of 30 m was drawn 10 m across (2026-12-29). The game's own clouds are placed about 3 times larger to make up for it |
| A chunk that is not full | Drawn for as many points as it has: the cloud mesh is 64 quads, all alike, so the material counts through them, and the entity's `numInstances` is the points divided by 64. The game's own rock cloud goes the same way: 103,942 points, then nothing, and 1,500 instances (read on 2026-12-29). The rest of the texture repeats the chunk's points. **Seen in the game on 2026-12-30** (test B2): small objects stand whole. Before, a chunk was always drawn whole, and its few points lay on each other |
| Points far from V | **A fault, seen on 2026-12-30** (test B2) **and mended the same day**: past about 130 m from V points rose and stretched into columns, and past about 200 m they all hung in a glare about 50 m up. It is the game's own reveal of a cloud, which its material does by distance: the reveal takes `UnRevealTime` from 1 to 0, and at 0 it still acts far away. The game's own clouds are 45 m wide at most, so it never shows there. The bake sets it to -10. Boxes at -1 and at -10 stood whole up to 450 m off (test B2-FAR). A box 2 km away stood whole at -10, faint and small (B2's second run) |
| Brightness | Right on First Visit's ring (2026-12-29), 200 points a square metre, most of them drawn twice. **Since then each point is drawn once**, so the same ring may be dimmer. In test B2 (2026-12-30) nothing within 130 m was too faint or glared, and more points a square metre showed plainly brighter: 200 against 40. No control yet; the material's `Opacity` (0.377) and `Tint` are the numbers to try first |
| A point's size | Left as the game's material has it. The level's `pointSize` is **not used yet**. The number is the material's `ParticleSize`, which the Blackwall's points have larger (test B6) |
| Another game version | The game's files are checked for what the bake relies on, and it stops with a message when they are not as expected |

Checked on 2026-12-26 with the real game files (`tools/bake/check-cloud.mjs`, about 16 s): one object of 17,493 points and one of 1,048,576 in 4 chunks, every point back bit for bit. The entity is the same as the spike's, which drew in the game, but for its file names. An entity with two chunks drew in the game on 2026-12-29.

The licences of three.js, pngjs and jpeg-js go in the package, as `dist/third-party-licenses.txt` (the build writes it).

### B1.2, the floor, the sky and the sun: built

| Part | How it is | In the game so far |
|---|---|---|
| Lines | The ground's own spacing, colour and size, at the places the editor draws them, as thin glowing strips in tiles about 1 km across. Tiles that look the same share a mesh. Past 1, 2 and 4 km from the first arrival the lines are 2, 4 and 8 times as wide, and of close lines only every fifth is kept | The spike's tiles were seen; these are cut to the ground's edges, which is new |
| Black floor | The game's 1 m plane in black, stretched to run out past the sky's foot | Seen, 12 km across |
| Sky | A dome of 48 strips, each one colour, from 1 degree under the horizon to overhead, by the same sum as the editor's sky. The strips are closest where the colour changes fastest | The same kind of strips on an upright ring were seen ("looks great"); a whole dome of them was not |
| Sun | A ball of our own in the sun's colour, as many degrees across as the level says, inside the dome. The spike's was a file of Phantom Liberty's; this one needs only the base game | The spike's ball was seen; ours was not |
| Darkness | The game's cyberspace environment with its sun, moon, sky and stars black | Seen. Its settings must also be written into the area that applies it (B1.3 does) |
| The ground V stands on | A solid of its own, made in B1.3 (below). The plan here was the game's plain collision node; it was dropped, since one did nothing in EDGEbuilder's test in the game | |
| No ground (`show` is none) | No floor and no lines; the dome closes underneath; the unseen ground stays | Not tried |

- **Brightness:** the lines and the sky glow at EV 3 and a sun of strength 1 at EV 8, the spike's start values; twice the strength is one step more. Format 1 has no control for the lines and the sky. The owner's own settings in the spike app were brighter lines (EV 5) and a dimmer band (EV 1), so these numbers are for the owner's eye in B1.4.
- **The dome's size** is the level's `sky.radius`, made larger when the ground would not fit in it, and 18 km at the most. The bake says when it changes it.
- **Lights of our own on V** work too (ES9, 2026-12-28): a spot light 10 m off on the sun's side at EV 10, and a soft light 5 m over V at EV 8. They must follow V, so the app in the game would carry them, not the world. They need an `autoHideDistance` of their own: without one they go dark past about 15 m, and with 5,000 m our sun's light is even from 80 m off (2026-12-29). They need nothing changed in the sky, so they are the simpler way to light V in a level.
- **The game's sunlight on V** works: seen in the spike on 2026-12-28 (ES9-SUN). It lights V's hands, V's gun and props in the level's darkness, in our colour. The bake can write it (a colour and a strength) and does not yet. What it needs first, each not tried:
  - **The sky dome must cast no shadow.** The spike's dome shaded everything inside it, and the light was gone.
  - **The sky's strips must take no light.** The spike's horizon band showed the light in moving patches.
  - **The light must come from the level's sun.** The environment's `sunRotationOffset` turns it: 0 came from behind a V who faces our sun in the north, 90 from the left. The clock sets its height and strength, so a level has to hold the time of day, or carry one strength for every hour.
- **Not baked, and said so:** the sky's picture.

Checked on 2026-12-26 with the real game files (`tools/bake/check-look.mjs`, 5 to 25 s): a level of 2.6 by 1.7 km, 10 files and 11 pieces; every corner within 0.1 mm of where it was made, each strip in its own colour, the environment dark.

### B1.3, the piece of world and Bake Level: built

**Bake Level** is on a level's row in the Project view (a button and a menu entry). It needs REDcode, whose REDbridge reads and writes the game's files.

| Part | How it is | In the game so far |
|---|---|---|
| What it writes | The level's files in the project's `source/archive/mod/edgespace/<level id>/`, with one sector and its block, and `edgespace_<level id>.archive.xl` in `source/resources/archive/pc/mod`, which names the block for ArchiveXL | The spike's sector and block were loaded this way |
| Safe to repeat | Everything is made in a folder of its own first, so a bake that fails changes nothing in the project. A record beside the level, `<name>.bake.json`, lists the files it wrote. The next bake replaces only those, after a question, and a file it did not write stops it. **Remove from Project** takes the baked files along | |
| The level's spot | Chosen at the first bake and kept in the level's file as `spot`: over the sea west of the city, 3,000 m up or higher. No two levels of a project are in reach of each other, and none is in reach of V in the city. A level keeps its spot while it still fits | V has stood at 3,000 m, not higher |
| Loading | Every piece loads and unloads together, by V's distance to the spot: anywhere on the level's ground, and 150 m more | Seen with the spike's ground |
| The ground V stands on | An unseen mesh with a solid box in it, 100 m past the ground on each side, in several boxes when it is over 4 km. Written as the spike's ground was. Past its edge V falls | The spike's held V, one box of 4 km |
| The floor, the sky, the sun | Placed by the world, and drawn from anywhere on the ground | Seen (B1) |
| The points | Every object with a model, as points, placed by the world | One object seen (B1). **Many, seen up to 2 km off** (B2, 2026-12-30) |
| The darkness | A copy of one of the game's own weather areas (base game, read from the author's own game), over the ground, from 100 m under it to 3 km above. The darkness is named as a file and written into the area too | Seen with the spike's area. Its size and shape are new |
| What is left out | Named after each bake, under **Show What to Know** | |

Two things stop a bake: a level with no arrival, and an arrival off the ground or under it. Two levels with the same id in one project are refused too.

Known limits:

- Two authors' levels may have the same id, since ids come from names, and then one mod's files hide the other's. They may also have the same spot, and would load together. A bake sees only its own project.
- Two of the largest levels (16 km) do not both find a spot in one project.
- The Cyberspace spike's own landscapes are in the same part of the sky. The test level of B1.4 stands 5.5 km from the nearest.

Checked on 2026-12-26 with the real game files. `tools/bake/check-level.mjs` bakes a level into a scratch project, packs it, and follows it as the game would, from ArchiveXL's file down to the textures: 18 files, every one of ours in the packed archive and every one of the game's in the game. `tools/bake/check-command.mjs` presses the command inside a real VS Code: 17 files in 9.7 s the first time, and 16 in 2.4 s the second. A bake was in the game for the first time on 2026-12-29 ([Tests](testing.html), B1).

### B1.4, the app in the game: built

The pack is `packs/edgespace`, with one app, EDGEspace: a window with the levels, **Enter** and **Leave**. **It passed its first run in the game on 2026-12-29:** Enter in about 7 s, Leave to the exact spot and facing, the fall, and a save loaded inside the level.

| Part | How it is |
|---|---|
| Which levels | Bake Level writes a note about the level into its `.archive.xl`, as a comment that ArchiveXL passes over: the name, the spot, the loading distance, the ground and the arrival. The app reads these files in the game's mod folder. One file holds both, so they never part. The app spawns nothing from a note but a ground of EDGEspace's own |
| Enter | The world loads a level only when V is near, so there is nothing to stand on before. The app spawns the level's own ground first, waits until it is there, and only then moves V, under a black screen. V stands near that floor's edge. A line down past the edge can only meet the ground the world loaded. When it does, the spawned floor goes and the black lifts |
| Not loaded | After 15 s the black lifts anyway and V keeps the spawned floor. The window says so, the floor goes when the world comes, and Leave works. A level put in while the game runs has no ground to spawn: V does not move, and the window says to start the game again |
| Leave | V goes back to the place and facing kept at Enter. It is kept in the app's own folder, so it works after a restart. Should V drop before the city is there again, V is put up again, for up to 8 s |
| Where V is | By place alone, so it is right after a load. V 3 m or more under a level's ground has fallen off its edge, and comes back to the arrival |
| Refused | No save loaded, in a vehicle, in a scene, in photo mode |
| The arrival's height | V comes in on the ground under the arrival, since nothing else is solid in this version. The bake says so when the marker is higher |

**A save made in a level keeps V there**, and **the game makes its own**: an autosave was made on 2026-12-30 with V inside Many Objects, with nobody pressing anything (EDGEweb's find). If the level is then taken out, that save has V in the air 3 km up (not tried). So the window's line, to leave before saving, is not enough. **Since pack 0.1.1 the app holds saves back while V is in a level** (agreed by the owner on 2026-12-31), with the game's own `SaveLocksManager`: a lock is asked for, and given back, by name.

| Part | How it is |
|---|---|
| On | At Enter, before V is moved |
| Off | At Leave, once V stands on the city's ground; and whenever V is found outside every level, so one left behind by an app that was stopped goes too |
| A load | The game does not keep its locks in a save, so a load takes them off. The app looks several times a second while V is in a level, and asks for the lock again when saving is open |
| If the call fails | The visit goes on, the log says why, and the window warns as it did before |

**Right in the game on 2027-01-01** (test B6): no quick save, no save by the menu and no autosave in 15 minutes in a level; and saving works again after Leave, after a load, and after the game was ended in a level and started again. Saves made in a level before this stay as they are: look at where the newest saves were made before a level is taken out of the game.

Checked outside the game on 2026-12-28: unit tests with a made-up game (the order of floor, V and world, a level that does not load, a fall, a load elsewhere, the window itself), the window on REDnode's own package, the app's calls against REDnode's types, and `check-level.mjs`, where the app reads the note of a real bake and its floor is the size of the real ground's box.

### Decided with the owner, 2026-12-26

The owner agreed to all three as recommended.

| # | Question | Decided |
|---|---|---|
| 1 | **Where a level sits.** On 2026-12-13: every level uses one fixed spot. But the darkness works only as part of the world, and the world loads by place: two levels on one spot would both load, one inside the other | Each level gets a spot of its own, chosen at the bake and kept in the level's file. A map then lines up by the level's own middle |
| 2 | **Placed by the world, or by the app?** The app could spawn everything but the darkness | By the world: a level then needs only ArchiveXL to exist, loads by itself, and EDGEbuilder's scenes can stand in it. If something does not draw that way, the app spawns that piece |
| 3 | **The level file.** The in-game controls (grid glow, stars, band height) are not in format 1 | Keep format 1 for the first piece. Format 2 comes next, once the way through works |

## Next

The first piece is done: a level made in the editor was baked, put in the game and visited (2026-12-29).

The rest of a level, in the order the owner agreed to on 2026-12-29, each step tested in the game before the next:

| Step | What | State |
|---|---|---|
| B2 | Many objects: every one with a model, as points | **Passed on 2026-12-30** ([Tests](testing.html)), in its second run: in the first, points past about 130 m from V were drawn wrong |
| B3 | Solid objects: `solid` and `both` | **Passed on 2026-12-31** ([Tests](testing.html)), in its third run: in the first two the solids were black, by their material and then by its brightness |
| B4 | Walkable objects | **Passed on 2026-12-31** ([Tests](testing.html)), in its first run |
| B5 | The Blackwall, as a cloud of our own at the edges | Built on 2026-12-31, **passed on 2027-01-01** ([Tests](testing.html), B6), in its second form: solid, with larger points. **The owner picked two looks on 2027-01-01**, and a level names the one it has. A third, of glyphs that scramble, was seen to work in the game the same day (B7); its second build is for test B8 |

### B3, solid objects: built

**Nothing lights an object in a level's darkness**, so a solid made of plain material would be black. The bake paints the light the editor shows into the solid's picture, and the picture glows by itself. So the game's solid is the editor's.

| Part | How it is |
|---|---|
| The light | An even light from the sky, stronger from above, and the sun's from its own side (`src/light.ts`). The editor gives the same numbers to three.js. The even light now comes from above in the editor too; before, it came from the north |
| A model with a picture | Keeps it, up to 1,024 pixels a side, with the light put over it. Where several surfaces show one place of the picture, they share its light |
| A model without one | Gets a picture made of small cells, one for each triangle, that holds its colour and light at each corner. The game's blending between pixels gives every place in between, so vertex colours stay smooth |
| The material | `base\fx\shaders\television_ad.mt`, the game's television adverts', with its lines and motion off: a colour picture and how bright it glows. In the game it showed every side in its own colour, dark ones too (test B3, run 1). The first choice, `proxy_ad`, stays black there; `parallaxscreen` darkens dark sides; `metal_base` takes no even colour from a picture |
| Brightness | EV 0.5: close to the editor's colours on bright sides and dark ones (test B3, run 3). At 0 and below this material is black; from 1 on the bright side burns out |
| Points and solid | The solid is 2 cm smaller all round, so it does not cut the points on it. The editor draws its points 2 cm nearer for the same reason |
| Copies | Objects of one model share a mesh when they have the same light, by their turn to the nearest 15 degrees. With points on it, they need the same size too |
| Shape | Every triangle once, seen from its front, twice when the model's material is two-sided. Up to about 2 million triangles; past that the bake stops and says so |
| Not in it | A model's own glow, shine and see-through parts; shadows of one object on another; a light on V |

Checked on 2026-12-30 with the real game files (`check-solid.mjs`, `check-level.mjs`): every triangle within 0.02 mm of its place and facing the right way, every picture as it was made.

### B4, walkable objects: built

An object with **Walkable** on holds V up and stops V, whatever it is shown as: a ramp of points holds V as a solid one does. What V meets is the model's own surface, triangle by triangle, so slopes, stairs and openings are as they look.

| Part | How it is |
|---|---|
| How it is placed | As the level's ground is, which has held V since the first test: an unseen entity with a mesh whose physics has one shape. The ground's shape is a box; an object's is its surface |
| The shape | The kind the game gives its own ramps and stairs, `physicsColliderMesh`: triangles made ready for PhysX, the game's physics engine, with a tree of boxes over them. The layout was worked out from 79 of the game's own shapes. The maker (`src/bake/collider.ts`) and the reader that checks it are our own |
| Its size | One shape for each model and size. Whether the physics follows an entity's own scale was not tried |
| Edges | Edges that stick out by more than 5 degrees are marked, as in the game's own, so V does not catch on those inside a flat face |
| One side or both | A surface holds V from its front; from both sides when the model's material is two-sided |
| A detailed model | Up to 65,535 corners, all that the shape's numbers can name. A model with more gets a simpler shape, and the bake says how far that is from what V sees |
| How steep | Not set by the level: V's own limits are the game's |
| The arrival | V still comes in at the ground's height. A bake says so when that is inside something solid, or when the arrival is higher |
| Not in it | People walking about: nothing tells the game's characters where they can go. An object that moves |

Checked on 2026-12-31, outside the game:

- The reader follows all 79 of the game's shapes to the last byte: every triangle inside every box over it, and in the tree once.
- PhysX itself (its open version, 5.12, in a scratch folder) loads our shapes and three of the game's. Of 14,300 rays sent at ours, each hit or missed as a plain count over all triangles says.
- PhysX's own walking figure, sent through the test level's baked files, goes up the ramps and stairs, stands on the platforms, is stopped by a crate and passes through one that is not walkable.
- `check-walkable.mjs` and `check-level.mjs`: the shapes come back through REDbridge byte for byte, each at its object's place and turn.

The game's V does the same (test B4, 2026-12-31), and also slides, crouches, jumps and climbs on them.

### B5, the Blackwall: built, in three styles

A level whose boundary is the Blackwall gets a wall of points, 45 m tall, along all four edges of its ground (`src/wall.ts`).

| Part | How it is |
|---|---|
| How many points | By their size: larger ones stand farther apart. For a ground of 800 m a side, 60,000 in columns and 120,000 in dots. Never more than one object may have (4 chunks, about a million): a very wide ground gets a thinner wall |
| How large they are | The material's `ParticleSize`. The clouds the bake copies have 0.009, and a wall of those cannot be seen from 400 m (test B5); the game's own Blackwall has 0.2. Columns have 0.2 and dots 0.1. The game draws a point about twice that wide, 0.4 m for the columns' (B6's pictures). A chunk has one size, so the wall has chunks of its own |
| Its look | The owner's pick of 2027-01-01, sides 3 and 4 of test B6 (`WALLS` in `src/wall.ts`): **columns** of uneven height, 3 m apart, or **rows of dots**, each with a line along the foot and the top. The author picks one in Properties, on the Boundary; columns without a pick |
| In the editor | The same points, as squares as wide as the game draws them, and counted with the level's. They are not added up as the objects' points are: from afar they would be white |
| The third look, **glyphs** | Built on 2027-01-01 (`src/glyphs.ts`): columns of uneven height made of small panes, each with a glyph that scrambles and settles. Side 2 of test B7, the best there: 1.5 m apart, 5 frames a second, EV 3, on dark panes. Without the panes it works too (`cut` 0.1, test B8's side 1, EDGEweb's pick); the owner's pick decides these numbers (`GLYPH_STYLE`). The sides share one picture and have no points. A wall has about 100,000 panes at most: on a ground more than about 1 km a side they grow and stand farther apart instead (1.3 m wide on 2 km, 3.7 m on 16 km). **Not seen in the game:** the larger panes, and a level baked with this style. The editor plays the same picture, and from outside the level leaves the panes out, so the wall does not hide the level |
| What it stops | V (the owner's word, 2026-12-31): four unseen boxes, 4 m thick and as tall as the wall, stand right behind its points. They are made as the level's ground is. The first test level was baked before this, so V walks through its walls. A bake refuses a level whose arrival is behind the wall or within 1 m of it. V stops at the points on every side, in a corner and jumping off a crate (test B6, 2026-12-31) |

Open:

- The owner's wish (2027-01-01): the small glyphs of the wall change, as if they scramble and unscramble. The clouds' points do not: plain squares that stand still. Read from the game's files that day, not tried: the material a level's solids have, `television_ad.mt`, plays a picture as up to 32 frames (`TilesWidth`, `TilesHeight`, `PlaySpeed`). So a third kind of wall is built for a test level (`src/glyphs.ts`, test B7): small panes with a picture of our own glyphs, each whole for a while and another one in each of the other frames. It was right in the game, so it is a style since that day.
- **Seen in the game on 2027-01-01** (test B7, EDGEweb's run): the glyphs scramble and settle, each on its own clock, and read as a wall from 400 m. `PlaySpeed` is frames a second, or near it: at 5 and at 10 the glyphs stood still about as long as the picture says. A material is see-through only with `enableMask` 1 (the game's own cut-out materials have it beside their `AlphaThreshold`); the first build had it off. The threshold has to be low: from afar the small copies of the picture average a glyph with what is around it. Both were right in the second build (test B8, 2027-01-02): see-through at 0.1, as bright from 400 m as with the panes; 0.35 is fainter there. The clouds' `Mask` does not show on a point
- A choice for each side (the owner, 2026-12-14) needs format 2 of the level file. The maker takes a look for each side already.

After that: zip lines, links, the sunlight on V, format 2, motion, and the way in through a tub. A moving object needs an entity of its own, so motion takes it out of the shared chunks.
