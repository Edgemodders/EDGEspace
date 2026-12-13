---
title: Design
---

# Design

**Draft 0, 2026-12-13: the research and the direction, not yet a design.** It records how the game makes its cyberspace, what a mod can reuse, and what the owner has decided, so the design proper can start from it. Nothing here is built in this repo.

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
| Our points draw in the game with the game's material | **Not run**: the spike's in-game half |
| Solid objects hide points; points reflect in metal; a glowing mesh works as a sun | **Not run**: the same spike |
| How far away a mesh still draws (for a dome and a sun) | Unverified |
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

## Open questions

1. Does V look different inside (the game swaps V for a cyberspace body)?
2. Is anything beyond walking in scope, such as combat?
3. One level per mod, or packs of levels?
4. Does a level say whether it needs an ice bath or accepts a chair?

## Next

1. The spike's in-game half, and its results written here.
2. The level file: what a level is made of on disk.
3. The phases: a bake from one model, entering and leaving, the editor with its preview, the dome and the sun, the look.
