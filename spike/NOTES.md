# Cyberspace spike

Can a mod draw its own point cloud with the game's cyberspace material? Started 2026-12-13 from the REDnode session.

## What is here

| Path | What |
|---|---|
| `source/archive/mod/cyberspike/cloud_position.xbm` | 262,144 points, 512 x 512, 32-bit float RGBA: X, Y, Z in metres local to the mesh, Z up, alpha 1 |
| `source/archive/mod/cyberspike/cloud_color.xbm` | The points' colours, same order, linear float RGBA |
| `source/archive/mod/cyberspike/cloud.mesh` | A copy of the game's `base\fx\meshes\cyberparticles\cyberparticles_triangle_soup.mesh` whose `default` appearance names the two textures above |
| `packed/archive/pc/mod/zzz_cyberspace_spike.archive` | The three files, packed |
| `tools/decode.py` | Decodes a float `.xbm`'s buffer with the game's own `oo2ext_7_win64.dll` (read only) and prints the ranges |
| `tools/make.py` | Writes the test cloud and the mesh as WolvenKit JSON from the two files in `tools/game-json`; REDbridge's `cr2w_from_json` turns them into game files |

## Found so far (offline)

- The game's position texture `cache_q110512_0_position.xbm` holds plain XYZ per pixel, alpha 1: X 9.6 to 44.6, Y -40 to 47.5, Z 0 to 11.8. Neighbouring pixels are neighbouring points.
- WolvenKit JSON carries a texture's raw bytes, so a float texture needs no importer: replace `textureData.Bytes` and write the file.
- The game's colour textures are block compressed with mips; the spike's colour texture uses the position texture's float format instead (unverified that the material accepts it).

## The test cloud

Around the spawn point: a cyan floor grid 25 m in radius with lines every metre, 8 pillars at 10 m (north red, east green, the rest white, 6 m tall), an orange ball 15 m north and 3 m up, a violet doorway 10 m south, an orange helix 5 m round the centre, and a faint dome at 30 m.

## The door: Jack-in spike

`apps/jackin-spike` is a REDnode app (no REDnode change; not in the REDnode repo). Copy the folder into the game's `red4ext\plugins\REDnode\apps`, or name `apps` here as a development folder in the launcher's Settings. It needs no permission switch.

1. Switch on **Jack-in spike** in the launcher. Stand on flat, open ground.
2. **Chair here** with the game's netrunner chair, then **Sit** with the first pose without walking away. Look: does V sit in the chair, and facing the right way? If not, try the other turns (remove, choose 90, 180 or 270, Chair here again).
3. **Stand up**. Look: does V walk again?
4. The same with the Voodoo Boys chair, and with the ripperdoc chair poses.
5. The ice tub poses (no tub is spawned): does V sit low, as in a tub?

Run on 2026-12-13 (game 2.51, app 0.1.0):

| What | Seen |
|---|---|
| The game's netrunner chair with the netrunner chair pose, turn 0 | V faces the right way, but seems to float above the seat |
| The ripperdoc chair poses, turn 0 | The same direction, also floating above the seat |
| The Voodoo Boys chair | V clips into it (the owner thinks) |
| Ice tub pose 1, no tub | V climbs in and sits; looks good even with no tub |
| The view | First person; V cannot look down, so the chair is hard to see |

Not every combination was tried. What it says: the poses play and V is given back; a pose plays at V's feet, which is not where a chair's seat is, so a chair needs a height (and perhaps a place) worked out per chair and pose; the ice tub pose carries its own climbing in.

**The freezer's fit under Ice tub 1** (found by hand in the game on 2026-12-14, read from the mod log): with the freezer spawned at V's feet at V's facing, it lines up at forward -0.80 m, right 0, up -0.05 m, turned 90°, size 1. App 0.2.4 starts with that fit; a fresh Seat here and Sit lined up with no nudging in the game the same day (the owner: a good fit, the back rest at V's head). **The door's numbers** (Note this fit, the same day): in the freezer's own axes V starts at (0.80, 0, 0.05) m, so 0.80 m along its length from the origin end, on its centre line, 0.05 m above its origin, facing along its +X (V's facing = the freezer's yaw - 90°). In the world that run: V at -1937.78, -2763.32, 79.62 facing -85.6°; the freezer at -1938.58, -2763.38, 79.57, yaw 4.4°. V faces the far end, so the head lies at the origin end, the reverse of what the lights' names at the chapel suggested. The owner will use this tub for now, and alter it if a new one is needed.

### The door spike (app 0.3.0, 2026-12-14): walk up and choose Jack in

Built, not run. REDnode has no call for a dialog choice, so the spike brings a script of its own, `scripts\JackInSpike\JackInSpike.reds` (it goes in the game's `r6\scripts\JackInSpike`; the game reads scripts at its start). `tools\check-scripts.ps1` compiles it alone, beside Codeware and with the game's own compiler: 0 errors in it on game 2.51. The script writes one choice into the game's dialog list (`UIInteractions.DialogChoiceHubs`) and listens for the game's `ChoiceApply` input, raising the fact `jackin_spike_used`; the app watches V's place and that fact.

1. Jack-in spike on. **Seat here** (the freezer, with its built-in fit). Do not sit.
2. Switch **The door is on**. Walk a few metres away: the log says the choice is hidden.
3. Walk back to the tub. Look: does a dialog choice "Jack in" show, as the game's own dialog choices do?
4. Take it (F, or the pad's interact button). Look: is V put at the start spot and does V climb into the tub, lined up as before?
5. **Stand up**, walk away and back. Look: does the choice show again?
6. Without the script (or to compare): the **Jack in** button in the window does the same from wherever V stands.

**Run in the game on 2026-12-14 (app 0.3.0, game 2.51): it works.** The choice shows near the tub and hides on walking away, the game's key takes it, and V ends in the tub lined up; it shows again after Stand up. Seen by the owner: V jumps twice before the pose plays, first to the start spot inside the tub, then to where the pose's own entry begins. App 0.3.1 fades to black around both (a black sheet on the HUD layer drawn with `ink`, held 1 s after the pose starts; a switch and the hold time are in the window). **Run the same day: the fade works and hides both jumps** at the 1 s hold (the owner). So the door's recipe holds: a choice near the tub, fade out, V to the start spot, the pose, fade in.

### The trip spike (app 0.4.0, 2026-12-14): the tub, the curtain, the room, and back

Built, not run. After V has lain in the tub for a moment (7 s by default), a curtain falls (a black sheet dropping from the top of the screen behind a cyan edge, two `ink` rectangles), and behind it V is taken out of the pose, the tub is removed, and the first spike's cloud (`mod\cyberspike\cloud.ent`) and polished floor (`mod\cyberspike\mirror.mesh`) are spawned around the tub's place; the curtain thins away and V stands in the room. In the room the choice is "Jack out": the curtain falls, the room goes, the tub comes back, V is put in the pose (its climbing in plays behind the curtain), the curtain thins, and V is let out with the pose's own exit. The room stands on the real ground where the tub was, so the world around still shows: hiding it is its own spike.

**The ice bath (app 0.4.1, built, not run):** the freezer also gets the game's own ice and water, the quest's simulation entity `base\fx\quest\q110\simulation\npc_adds_ice_cubes__sim_bathtub.ent` (an ice mesh, a fluid mesh and the effect `enter_bathtub_effect`), which Dakota's camp places 1.08 m along the freezer and 0.15 m above its origin (sector `exterior_28_34_2_0` #905; #904 is `q114\simulation\leave_cyberspace_bathtub_sim.ent`, for getting out). Its turn against the freezer was not read (the simulation's long side lies across its own forward, so it is 90° one way or the other: a button turns it), nor whether it shows anything before its effect is started; the app starts the effect as the pose starts.

**Run on 2026-12-14 (app 0.4.1, game 2.51):** the whole trip ran, in and out (the mod log: 15.6 s in, 14.9 s out, the choices showing as planned). The owner: the ice is there and looks right (turned 90° as first guessed); no ice sound; the curtain does not look like the game's own transition.

**The game's own transition (app 0.4.2, built, not run):** V's own entity (`player_wa_fpp.ent`) carries two cyberspace effects by name, `warp_into_cyberspace` (`base\fx\player\p_cyberspace_warp\p_cyberspace_warp.effect`) and `cyberspace_teleport` (`base\fx\player\p_cyberspace_teleport\p_cyberspace_teleport_fullscreen_effect.effect`), so they are V's, not a place's. The app starts one with `GameObjectEffectHelper.StartEffectEvent` on V as the cover over the swap (the black sheet stays as a third choice), with buttons to play each by itself and stop them. Not known yet: how long each runs, whether it covers the screen, whether it ends by itself. The sound of getting into the ice is the quest's event `q110_sc_13_V_goes_in_bathtube_ice`, posted on V as the pose starts; other finds are `amb_int_clinic_bathtub_ice_mv` (ice moving, likely a loop), `q110_cyberspace_enter`, `global_cyberspace_transition_whoosh`, `vfx_fullscreen_cyberspace_warp` and `vfx_fullscreen_cyberspace_teleport`.

**The warp, seen (the owner, 2026-12-14, app 0.4.2):** `warp_into_cyberspace` is the transition the owner knows, a short screen swipe with its own sound; shorter than what was seen on 2026-12-13, which seemed to morph into the room's geometry (likely the cloud entity's own `reveal_effect`, started by hand in that day's second run; unverified). App 0.4.3 (built, not run) starts `reveal_effect` on our cloud as it is spawned and `unreveal` 1.2 s before leaving, and the swap now comes 0.5 s into the warp by default.

**The trip with the game's warp (run 2026-12-28, 0.10.16, by EDGEweb's session, REDnode 0.105.3; its pictures looked at here too):** four whole trips, in and out, all the same. The reveal looks good, and Jack out shows in the middle and near the edge of the room. **The warp does not hide the swap.** It covers the screen for well under a second, from about 0.5 to 1 s after it is asked for. The swap takes about 3 s going in, so the picture is clear with V still in the tub, then V stands on the bare street, then the reveal runs. Coming out, V is seen climbing into the tub again. Two smaller things: no polished floor is seen, only the grid lines on the street (why is not known); and in daylight the city shows through the room, as expected with no darkness around it (the levels bring their own). Whether the ice is heard is for the owner.

**The ice sound plays (passed by EDGEweb's run on 2026-12-29, 0.10.16):** about 1 s after Jack in, REDnode's sound trace shows `q110_sc_13_V_goes_in_bathtube_ice` posted and accepted, and the game loading recording 84507576 in the same millisecond, which REDbridge lists as that event's only sound. Read from the trace and the log; no person has listened for it yet.

**The mend (0.10.18, app only; passed by EDGEweb's run on 2026-12-29, REDnode 0.106.3, game 2.51):** the warp plays, a black sheet closes at its thickest (0.5 s after it is asked for, in 0.15 s) and stays until the swap is done, then thins in 0.5 s. The reveal is asked for as the black lifts, no longer behind it. The steps of ES7's second run (the step numbers are the Current Tests page's), after **Seat here**, **The door is on** and **Jack in**:

- Step 3: Wait about 7 s. The game's warp plays on V, the screen goes black at its thickest, and the black lifts. Look: does nothing of the swap show (V still in the tub, or V on the bare street), and do the room's points move into place as the black lifts?
- Step 4: Look around the room. Look: does V stand in the point cloud room with the tub gone, and is there a polished floor under the grid lines?
- Step 6: Take **Jack out**. The points move out of their places, the warp plays, and the screen stays black for about 8 s. Look: when it lifts, is V lying in the tub and the room gone, with nothing of the swap seen?

Result: three trips, all three steps as expected (the pictures of one Jack out looked at here too). Going in, the screen is black for about 3.5 s; coming out, from about 1.7 s after the press, for about 8 s. Nothing of the swap shows. Two things to better, neither built:

- **The polished floor** is there, a dark mirror, but the street's paving is a few centimetres higher in places and covers about half of it. It should stand a few centimetres higher.
- **Jack out** shows neither the points moving out nor the warp before the black (pictures 0.4 s apart). The black should wait longer if they are to be seen.

1. **Seat here**, **The door is on**, walk away and back, take "Jack in". V climbs in behind the fade, as before. Look: is there ice and water in the tub, lying along it? (**Ice: turn 180°** if it looks the wrong way round.)
2. Wait. Look: after about 7 s, does a curtain fall from the top of the screen?
3. Look: when it thins, does V stand in the point cloud room, on the polished floor, with the tub gone?
4. Walk around. Look: does the choice "Jack out" show wherever V stands?
5. Take it. Look: does the curtain fall, and when it thins is V lying in the tub, the room gone?
6. Look: does V then climb out of the tub and walk?
7. Walk away and back. Look: does "Jack in" show again, and does a second trip work?

V is moved to the start spot with a teleport, a snap. A real dialog near the tub would replace the choice (the script writes the game's own blackboard).

### The second spike (app 0.2.0, 2026-12-14): a tub, a fit, an outside view

Built, not run. The app now spawns a seat (the two chairs, a bathtub as a bare mesh, `poor_bathtub_corpse.mesh`, or the same tub as the solid prop `sq021_farm_bathtub.ent`), has more tub poses (the Voodoo Boys' other tub, Dakota's bathtub, a side quest's), moves the seat under the seated V in steps of 1, 5 or 20 cm and 1, 5 or 15 degrees with the values shown, and shows V from outside (a spawned camera with V's third-person body, as REDnode's V acting test does). The pose plays at V's feet, so it is the seat that moves.

1. Switch on **Jack-in spike** (its title bar says 0.2.0). Stand on flat, open ground.
2. Seat **A bathtub (a mesh only)**, **Seat here**, pose **Ice tub 1**, **Sit** without walking away.
3. **Outside view**. Look: does the screen show V from outside, with a head and a whole body?
4. **Around V** and **Closer** to see the tub. Move the tub with **Up**, **Down**, **Forward**, **Back**, **Left**, **Right** and the turns until V sits in it. Look: can the tub be made to fit V?
5. **Note this fit** (three FIT lines go to the log), then **Stand up**. Look: does V's own view come back, and does V walk?
6. The same for the other tub poses that look worth it, each with **Note this fit**.
7. Seat **The game's netrunner chair**, pose **Netrunner chair, leaning back**: fit it the same way and note it. Then the Voodoo Boys chair.
8. Seat **A bathtub (the same tub as a solid prop)** with Ice tub 1 and the fit from step 5. Look: does V still sit in the same place, or does the solid tub push V out?

First report (the owner, 2026-12-14): with some poses V snaps out of the seat into a crouch after a few seconds; one tub pose loops, V rubbing her hands now and then. Read from the files: Ice tub 1 is an entry clip, a middle part marked to loop for ever (a pause clip and a random list, the hand rubbing) and an exit clip; the Voodoo Boys' ice tub is one clip with no loop, so it ends when the clip does (the quest's scene holds V there, a plain play does not). The other poses' inner parts were not read. A door needs a pose that holds: a looping one, or a workspot of our own written around the clip (`world.writeWorkspot` makes each clip a looping sequence).

The outside view (app 0.2.1, the owner, 2026-12-14): with V's third-person body asked for (`gameActivateTPPRepresentationEvent`), V shows crouched from outside while `world.workspotState` still says in the workspot and active, before, after the camera, after the body request and two minutes on. With the body request left off, V is not crouched. So the game's first-person tub pose is not followed by the third-person body; fit the seat with the switch "Show V's third-person body" off. Ice tub 2 is a pause clip and one clip with no loop: V stands after a few seconds.

The tub is the wrong one (the owner, 2026-12-14: too wide, V's arms do not reach its edges; Ice tub 1 is the pose to use, for its entry clip). `poor_bathtub_corpse.mesh` is the scavengers' tub from the prologue (`q001_00c_bath_tub_sim0.ent` names it): 2.5 m long, 1.23 m wide, 0.56 m tall, its origin at a corner. The Voodoo Boys' tub itself was not found by name; its water simulation (`npc_adds_ice_cubes__05_sim_fluid_bath.mesh`) is 0.94 m wide and 2.32 m long, so that tub is about three quarters as wide. App 0.2.2 resizes the mesh-only tub (length, width, height, 5% a press; the seat is spawned again, since a mesh's size is set at its spawn).

**The chairs and the solid tub (run and passed 2026-12-28, 0.10.16, by EDGEweb's session, REDnode 0.105.3, game 2.51; its pictures looked at here too).** Where the seat's origin goes, from V's feet as the pose starts:

| Seat | Pose | Behind V | To the right | Up | Turn |
|---|---|---|---|---|---|
| The Voodoo Boys chair | Netrunner chair, leaning back | 1.20 m | 0 | 0 | 0 |
| The game's netrunner chair | The same | 1.34 m | 0 | 0.19 m | 0 |
| The solid tub (`sq021_farm_bathtub.ent`) | Ice tub 1 | 1.20 m | 0.80 m | 0 | 90° |

- V's back is a little off the back rest in both chairs.
- **The chair pose does not hold:** it ends by itself within about 7 s and V stands up. A door on a chair needs a looping pose, such as a workspot of our own around the clip (`world.writeWorkspot`).
- The game's netrunner chair at this fit looks raised off the ground in the picture. On flat ground V would have to start 0.19 m under it, or the chair stand on something; not tried.
- **A solid seat spawned at V's feet lifts V onto it** (0.8 m for a chair). From 1.2 m behind it does not. The solid tub, spawned at a standing V with its fit, lifts V 0.11 m and turns V about 8° before the pose; the seat still looks right.
- The app's FIT line counts from where V stood as the seat was placed, so it is wrong when V was lifted (it said 1.20 m and 0.60 m for the netrunner chair). The DOOR line is right.
- A seated V stays put when the solid tub is moved under V: it does not push V out.

**The Voodoo Boys' tub is a chest freezer** (found 2026-12-14 by reading the sectors): `base\environment\decoration\electronics\appliances\poor_refrigerator\poor_refrigerator_c.mesh`, 2.25 m long (X), 0.88 m wide, 0.90 m tall, its origin on the floor at the middle of one short end, one appearance `default`, no electronics in the mesh, no entity file (a static mesh in the sector, so its collision is the sector's). The same mesh is Dakota's tub. Placed at (-1663.023, -1874.361, 54.970), yaw about -48, in `interior_-26_-30_0_1.streamingsector` #112 under the chapel, and at (1812.226, 2238.337, 180.184) in `exterior_28_34_2_0` #184. The ice effect sits 1.08 m along its +X and 0.134 m up; lights named for head and feet put V's feet at the origin end (inferred). The gear around it is separate meshes: braindance cable sets, cable connectors, loose parts of the Voodoo Boys chair, monitor arms, a military laptop, medical devices, a surgery lamp. The only real bathtub among the bathroom meshes is `poor_bathroom_furniture_c.mesh` (2.5 x 1.3 x 0.56 m). App 0.2.3 has the freezer as its first seat.

Found offline: the game's netrunner chair (`netrunner_chair.ent`) is a device (`NetrunnerChair`) with an interaction component, used by NPC netrunners and for the Overload quickhack; it offers V no action of its own. A "Jack in" choice on it would come from a script that adds a device action, as REDnode's quickhack functions do.

## The landscape (started 2026-12-14)

The owner's aim: a large open landscape with a horizon, a round sun and a sky dome, with Night City hidden; in pieces.

Read from the game's files: the game makes its cyberspace look with environment settings, not with a place of its own kind: `base\weather\24h_basic\24h_cyberspace.env` (35 area settings, no weather states) and area parameter files such as `24h_cyberspace_v002.envparam` (14 settings: volumetric fog, atmosphere, global illumination, bloom, camera, film grain, colour grading, tone mapping, flares, chromatic aberration, lights, clouds), `24h_cyberspace_mikoshi_v001/v002`, `24h_cyberspace_elders_lair_v002` and `q101_cyberspace_area_env.envparam`. How one is applied to a place (an area node in a sector, or a quest node) is not read yet. Other finds: a material `base\fx\_shaders\cyberspace_gradient.mt` and a mesh `base\fx\environment\lights_env\fx_light_gradient_cyberspace.mesh` (candidates for a sky), not read.

**Piece 1 (app 0.5.0 and the archive with `mod\cyberspike\ground.ent`; built, not run):** an unseen solid ground 4 km square, one box collider 4 m thick with its top at the entity's origin (`tools/make_ground.mjs`, after the Hong Kong map project's ground; the collision setup copied from an EDGEfab solid prop). The app puts it 0, 500, 1,500, 3,000 or 6,000 m straight above V with the test cloud and the polished floor on it, sends V up, and brings V back; three buttons step through the world's weather states and give the weather back. The archive needs a game restart.

1. **To the landscape** at 1.5 km. Look: does V stand, or fall? (The log says V's height against the ground's.)
2. Look down and around: does Night City show below, around, or not at all? Does the real horizon show?
3. Walk 100 m from the cloud. Look: does the ground hold everywhere, and what is under V's feet to see (nothing is drawn)?
4. **Next weather** through the list. Look: which weather gives the emptiest sky, and does any hide the city?
5. The same at 3 km and 6 km, if 1.5 km holds.
6. **Back**, **Give the weather back**.

**Piece 1, run on 2026-12-14 (game 2.51): V stands.** At 1.5 km and at 3 km V stands on the ground (the log: V at height 3080.2, the ground's top 3079.6) and walks on it as on the floor. Night City shows in the distance from both heights, further off at 3 km, so height alone does not hide it. The weather buttons did nothing: REDnode's weather call answers "not available on this game version" on 2.51 (its reading of the game's weather code was made for 2.5; a REDnode item).

**Piece 2 (app 0.5.1, built, not run; no archive change, no restart):** a round sun and a dome from the game's own files. The sun is Phantom Liberty's glowing sphere `ep1\lighting\emissive_sphere.mesh` (1 m across; looks `sts_06_yellow`, `q305_on`, `sts_06_blue_green`, `q307_cosmic_body`, `default`), 60 m across, 400 m north. The dome is the game's sky hemisphere `base\fx\meshes\sky\hemisphere.mesh` (263 m in radius, 244 m tall) or `base\fx\_meshes\primitives\fx_base_sphere_invert_normals.mesh` (0.05 m in radius, faces inward), scaled to 300 m, 1 km, 1.9 km or 5 km. Both carry a plain material named `lambert1`, not read: what they look like from inside, and whether they hide the city, is the test.

1. **To the landscape**, then **Sun: next look** through the five. Look: is the sun round, does it glow, which look suits?
2. **Dome: next kind** (the hemisphere first). Look: is there a dome around V, what colour, and is Night City gone behind it? Is the sun (inside it at 1 km) still there?
3. **Dome: next kind** again (the inward sphere), the same looks. Then other radii.

**Piece 2, run on 2026-12-14 (game 2.51): everything works as written** (the owner): the sun is round, both domes draw around the level and hide the city. At 5 km the owner saw an opening below the dome creeping above the horizon, perhaps the dome tilted; not at the smaller sizes; not explained (the hemisphere ends at the ground's level and nothing is drawn below it; the ground is unseen and 4 km square, so a 5 km dome's foot lies past its edge). The owner's wishes that followed (a companion app in the game, 5 km and more, a horizon from a glow meeting the floor, a set-sun sky baked into the dome) are in EDGEspace's docs/design.md.

**Piece 3 (app 0.5.2, built, not run; no archive change):** the owner's idea for the opening: a drawn floor that reaches past the dome in every direction. The polished floor piece (48.8 by 35.6 m, its middle 20.5 m and 17.8 m from its origin) is stretched flat to 2, 6, 12 or 24 km across and centred on the landscape, chosen before **To the landscape**. Asks: does a floor that large draw, does it hide the dome's foot at 5 km, and does the sun on it at the dome's foot read as a horizon. The floor may not be a plain rectangle (it is Mikoshi's); V can still walk only on the 4 km ground.

**Piece 4 (app 0.6.0 and the archive, 14 files; built, not run; a restart):** a sky and a floor of our own (`tools/make_sky.py`). Read first: the game's sky hemisphere carries `base\materials\skybox.mt` (textures `DiffuseDayTime` and `DiffuseNightTime`, and `AdditiveAlphaBlend` 1 by default); the game's round sun is `metal_base` with `EmissiveColor`, `EmissiveEV` and a white `Emissive` texture; `fx_light_gradient_cyberspace.mesh` is a 4-corner card on `light_gradients.mt` (ground and top positions, bottom and top colours), not used yet. Built: `sky_a.mesh` and `sky_b.mesh`, the hemisphere with one baked sky (512 x 512 float: near black, a magenta glow along the horizon, an orange afterglow where a sun has set, 2,200 stars) on both textures and the blend set to 0; how the texture lies on the dome was not read, so A has the horizon in the texture's last rows and B in its first. `floor_grid.mesh`: the polished floor, darker, with a cyan emissive grid (`grid.xbm`, a line every 16 of 512 pixels). The app starts with the grid floor 12 km across and the dome at 5 km, sky A first in the dome's round.

1. **To the landscape**. Look: is the floor drawn out to the distance, with glowing grid lines? How far apart are the lines, and do they lie straight?
2. **Dome: next kind** (sky A). Look: a dark sky with stars, a glow along the horizon and a brighter patch where the sun set? Or is the glow overhead (then sky B is the right one), or smeared some other way?
3. **Dome: next kind** (sky B), the same look.
4. Look: is the opening under the dome gone, and does the floor meeting the glow read as a horizon?
5. **Sun: next look** to add the round sun, to see it against the sky.

**Piece 4, run on 2026-12-14 (game 2.51, app 0.6.0):** the baked sky shows on the dome with "some nice glow effects" (the owner; which of A and B is the right way up not said). The stretched floor did not show at all, plain ground included: V stood on the unseen ground, Night City showed below, and the only grid was the point cloud's own. So no horizon could be judged. Likely cause, unverified: the Mikoshi floor's origin is at a corner, so centring it at 12 km put its entity 9 km from V (the dome and the inward sphere, whose origins stay at V, draw at any size).

**Piece 5 (app 0.6.1 and the archive, 18 files; built, not run; a restart):** floors from the game's 1 m plane, `base\fx\_meshes\primitives\fx_plane_1x1_vertex_color_1_alpha_1.mesh` (flat, its origin at its middle, its first material `metal_base` with no values; `tools/make_floor.py`): `plane_grid` (polished, a cyan grid of 64 cells across, `grid_fine.xbm`), `plane_mirror` (polished, plain) and `plane_glow` (a faint even glow, to have a floor that shows whatever else fails). The app lays the floor again without leaving (**Floor: lay it again**), with its kind, its size and a switch that turns its face over (the plane has one face; which way it looks was not read).

1. **To the landscape** (plane with fine grid lines, 12 km). Look: is a floor drawn to the distance? If not: **Turn the floor's face over**, **Floor: lay it again**.
2. If still nothing: floor **plane: a faint even glow**, lay it again, with the face each way; then size **small**.
3. With a floor showing: **Dome: next kind** to the better baked sky. Look: does the floor meet the glow as a horizon, and is the opening gone?
4. The grid: how far apart are the lines at 12 km (64 cells: about 190 m), and do they shimmer in the distance?

**The second look at 0.6.0 (the owner, 2026-12-15, and a picture of the screen through REDnode's `game_image`):** the baked skies and the game's own sky hemisphere are blinding overhead. The save was at 2:23 PM: the sky material has no brightness of its own and the game's daytime exposure lights it; the earlier looks were at night. What showed below the dome was a blue surface with a bright halo toward the horizon and clouds in it, with a dark band between it and the sky (not settled whether that is the stretched floor reflecting, or the real world from 1.5 km). The owner: no reflective floor for exteriors, since it is never walked on: flat black, or almost no reflection, with only the grid lines; and a brightness control for the sky or the light.

**Piece 6 (app 0.6.2 and the archive, 32 files; built, not run):** each baked sky at 30%, 8% and 2% as well (`sky_a30`, `sky_a8`, `sky_a2` and the same for B; a choice in the app, 8% first), and two more plane floors, `plane_black_grid` (flat black, `metal_base` with a black base colour and no polish, the cyan grid its only light; the app's first floor now) and `plane_black`. Not built: holding the time of day or the exposure, which is what the game's cyberspace environment files do.

## The darkness spike (2026-12-15)

The owner: a cyberspace level should have no sun or atmosphere of the game's, or have the game's environment in total darkness, so the level brings its own sun and light.

Read from the game's files:

- `24h_cyberspace_v002.envparam` sets the camera by hand (`CameraAreaSettings`: `automated` 0, ISO 6400, f-stop 2, shutter 15), so the exposure does not follow the hour, and sets `cameraFarPlane` to 600 m: the game hides the world in cyberspace by not drawing past 600 m. No fog, no cirrus. Its sun and sky stay lit (white sun colour, white sky dome and sky light).
- The game applies its cyberspace files through quest nodes (`questEnvironmentManagerNodeDefinition` with `questPlayEnv_NodeType`: enable, the file, a blend time), for the whole world, in 15 quest phases and scenes; no sector names them (a scan of the sector archives by a helper; it reads each file's first part only).
- A place can carry an environment through a `worldTriggerAreaNode` with a `worldEnvAreaNotifier` (the file, a priority, fade distances, blend times, settings of its own that overrule the file's, a weight per weather state). 280 sectors have such notifiers; three name a file. The pattern used: `ep1\exterior_-9_-10_0_2` entry 1885 (`q302_reed_oath.envparam`, priority 6). The area's real shape is the outline's cooked `buffer` (a count, four points of x, y, z, 1 in the node's own space, then the height above them); `points` and `height` are a unit square in every one read.

Built (app 0.7.0 and the archive, 36 files with its `.xl`; not run):

- `mod\cyberspike\dark.envparam` (`tools/make_env.py`): the game's cyberspace file with the sun's, moon's, sky's and sky light's colours black at every hour, the sun and moon at size 0, no stars, galaxy or cirrus, and the far plane at 20 km.
- A sector of our own, `edgebuilder\cyberspike_dark\cyberspike_dark.streamingsector`, baked through REDbridge's `sector.build` (`tools/bake_dark.mjs`) with the solid ground at two sites, then given a trigger area at each (`tools/add_env.mjs`): a box 4.4 km square and 3 km tall, priority 20, blends of 1 s, no settings of the notifier's own. Site "game" at (-7000, -5000, 3000) has the game's `24h_cyberspace_v002.envparam` unchanged; site "dark" at (-7000, 1000, 3000) has ours. ArchiveXL's `zzz_cyberspace_spike.archive.xl` names the streaming block.
- The app's **Where** choice sends V to either site (it still spawns its own ground, cloud, floor and dome there).

Not known until it runs: whether a trigger area in a mod's sector applies its environment at all; whether priority 20 wins over the game's weather; whether the outline's buffer was read right (the height's meaning is inferred); what black colours do to the lighting of our own pieces.

1. **Where**: site: our darkness, **To the landscape**. Look: is everything of the game's dark (no sun, no sky, no city), with the grid, the points and the dome's glow the only light?
2. **Back**, **Where**: the game's own cyberspace environment, **To the landscape**. Look: what does the game's cyberspace light make of the room (the dome at 5 km is past its 600 m limit and should not show)?
3. At each site, by day and by night (the save's clock): is the look the same?

**The darkness spike ran on 2026-12-18 (game 2.51, REDnode 0.101.0, app 0.7.0; a test session, looked at with `game_image`, the clock set to noon with `SetGameTimeByHMS`): it works.** At the dark site at 12:35 PM the sky is black, the points and the grid glow, and the game's cyberspace image effects are on; 300 m from the site's middle it is still dark.

What it took, five tries, each swapped into the running game with REDswap after sending V 11 km away so the sector streamed out and in again:

| Try | Change | Result |
|---|---|---|
| 1 | A box of our own (4.4 km) written into the outline's buffer, priority 20, no settings in the notifier | Nothing applied, by day at either site. The node registry listed the areas as streamed |
| 2 | A smaller box, the shape in `points` and `height` too, and a control: the game's own node as it is | **The control applied** (its camera settings blew the sky out the moment V stood in its box); the sites did not |
| 3 | Each site's file's settings also in the notifier's own `params` | The sites still did not |
| 4 | The game's own outline kept, made large by the entry's `scale` (20, 20, 50) | Still not |
| 5 | **Priority 7** (it was 20) | **Applied** |

So: a `worldTriggerAreaNode` with a `worldEnvAreaNotifier` in a mod's sector applies its environment; **the priority must be in the game's range** (the pattern's is 6, 7 works, 20 is ignored without a word); the entry's `scale` enlarges the area. Not separated: whether a shape of our own in the buffer works at priority 7, and whether the file alone would do without the settings in `params` (tries 3 and 4 stayed in).

Also seen: the plane floor draws at 12 km and is flat black between its lines, but one texture stretched over it makes each grid line about 23 m wide and 190 m apart, so near V it reads as a solid teal sheet: the grid needs tiling. With the fixed exposure the floor's glow is strong. A small white block shows in the sky from the dark site, not identified. The game site, with the game's own file, looks the same at noon from the room: a black sky too (its far plane of 600 m leaves no sky to draw), so the two differ only in what lies past 600 m, which was not compared. The clock was set back to 23:55 afterwards.

**The grid, the same session (app 0.7.1 and 0.7.2, the archive at 41 files):**

- Repeating a one-cell texture with `metal_base`'s `LayerTile` (`plane_tile1200`, `plane_tile240`, `plane_tile120`, `tools/make_floor.py`) shows nothing at all: a black floor with no line. Not found out whether `LayerTile` does not reach the Emissive texture or the texture does not repeat. Parked.
- **A grid as geometry works** (`grid_lines.mesh`): `tools/make_grid_glb.mjs` writes thin quads as a GLB (positions, normals, tangents, one UV set, a vertex colour; both windings), REDbridge's `project.import` turns it into a mesh with `plane_black.mesh` as its template, and `tools/glow_material.mjs` gives it the glow. 482 lines 50 m apart and 0.3 m wide over 12 km, lying on the flat black plane. In the game the lines are thin, sharp and cyan on black, and the horizon shows. From V's eye height only the nearest two or three lines read; farther ones are thinner than a pixel and break up. To try: lines at several spacings with wider ones farther apart, and the look from a camera higher up, which is how the owner means large exteriors to be travelled.
- The app now takes commands by quest fact (`jackin_spike_cmd`: 101 and 102 the two sites, 103 back, 200+ a floor kind, 300+ a floor size, 400+ a dome, 500+ a sky brightness, 600+ a dome radius, 700 the sun), so an assistant with a test session can drive it: REDnode's own spawn tool sets no size, and the window's buttons cannot be pressed from outside.

- **The baked sky under the darkness is blown out.** Sky B (the horizon in the texture's first rows) is the right way up: its magenta and orange band sits on the horizon, with the afterglow in one place. But above the band the whole sky is cream white, at 8% and at 2% alike, where the texture is near black. So with the environment's hand-set camera (ISO 6400, f-stop 2, shutter 15, an exposure for a dim scene) `skybox.mt` does not follow the texture's values as a brightness; dimming the texture does not help. To try next: the dome with `metal_base` and an Emissive texture, whose strength (`EmissiveEV`) behaves as known (the grid lines at EV 3 read well), or a camera of our own in the environment file. Sky A could not be reached by command (the dome commands are off by one).

**2026-12-21 (app 0.7.3, the archive of 12-18 3:58 AM, no `.xl` in the game):** the game folder had been cleared on 12-20 and put back without the spike's `.xl` and script; the app was copied in again. At the dark site at 7:44 PM the owner said of step 1: "This looks so much better!" Seen with `game_image`: the game's own dusk sky, dark grey overhead with a warm orange band at the horizon, over the flat black floor with its cyan lines and the cloud dome. **Our darkness was not applied**: without the `.xl` the sector with the trigger areas is not streamed (likely; unverified). So what the owner liked is the game's dusk sky meeting a black floor, close to the sunset band they asked for. Worth keeping: the dusk band as a reference for the editor's `sky.band` defaults, and a check, once the `.xl` is back, of whether our darkness looks better or worse than this.

The owner, the same evening: "The floor is dark and goes to the horizon" (good, keep it) and "The sky looks like a nice sky"; leave out the point cloud dome and objects for now (ground, horizon, sun and sky first); the grid is too sparse, wants a spacing control and emissive lines. Then the controls wanted: grid spacing, colour and glow strength; sky type (sunset, dusk, midnight with stars); sun size, type, colour, place, brightness, and a haze if possible.

**Built (app 0.8.0 and the archive at 75 files; not in the game):**

- `tools/make_grids.mjs`: the grid at 2, 5, 10, 25 and 50 m (lines 0.05 to 0.3 m wide, 12 km across), imported as `grid_<m>.mesh`; `tools/grid_appearances.mjs` gives each 40 looks `<colour>_ev<n>` (8 colours, EmissiveEV 0, 1, 3, 5, 7) through `tools/mesh_looks.mjs` (one local material and one appearance per look; appearance handle ids from 1000, since the render blob already uses small ones and a clash makes the JSON refuse to load).
- `tools/make_look.mjs`: three skies (`sky_sunset`, `sky_dusk`, `sky_midnight`, 512 x 512 float, colour stops from the horizon up with a smooth blend, an afterglow where the sun is, stars) on the game's hemisphere with `metal_base` and the sky as Emissive, at EV -10 to 2 in steps of 2 (`sky_<kind>_<m10|m8|m6|m4|m2|0|2>.mesh`); `sun.mesh`, the game's glowing sphere with 32 looks (8 colours, EV 2, 5, 8, 11); `haze.mesh`, the same sphere with 24 additive see-through looks (`hud_markers_transparent.mt`, faint, medium, strong), unverified as a haze.
- App 0.8.0: the point cloud room is off on the landscape (a switch brings it back); a section "The look" with grid spacing, colour and glow, sky kind, brightness and a 45° turn, sun type (ours or the game's sphere looks), colour, brightness, size in degrees, height (0° is half below the horizon), distance, direction in 15° steps, and haze; each applies at once. The sky dome turns with the sun's direction so its afterglow sits under the sun; which way the texture runs round the dome is not known, so **Sky: turn 45°** sets it. Commands by fact 800 to 941 for each (in the code).

The owner's look at 0.7.3's domes the same evening (the old archive, no `.xl`, the game's own day):

1. "Our sky on the glowing material" (`sky_e*`) changed nothing. Cause: those meshes were built after the archive that is in the game, so nothing drew.
2. Baked sky A and B and the game's hemisphere are far too bright, even at 2%, and the brightness choice changed nothing that could be seen: `skybox.mt` again, as on 12-18 under the darkness. The owner wants a control from dark to light. So 0.8.0's skies are on the glowing material only, at EmissiveEV -10 to 2 in steps of 2 (7 domes per sky, 75 files in the archive).
3. The sphere whose faces look inward was as dark as the floor: no horizon, all black.
4. No dome looks good, and stays an option: but it is the game's own sky, with its day, night and weather. A level that uses it must set the hour and the weather as V enters and give back the game's own as V leaves.

**0.8.0 in the game (swapped in live, 2026-12-21):**

- With the sun up (the clock at 4:36 PM) the black floor glowed cream toward the low sun and the grid lines washed out white: the game's sun still lights the floor (our darkness is off, no `.xl`), the floor reflects it at a grazing angle like any surface, and the dark dome made the game's exposure rise. The darkness (sun and moon off, a fixed camera) is the fix.
- **The 2 m grid showed bunched lines round larger cells, too wide, some missing.** Cause, read from the mesh: the game stores a mesh's corners as 16-bit numbers scaled to its half size (`PT_Short4N`, one `quantizationScale` for the whole mesh): a mesh 12 km across has steps of 18 cm, so 5 cm lines snapped to nothing or 18 cm and their places snapped too. The 50 m grid's 30 cm lines survived. **Any fine detail on a large mesh is lost the same way: keep fine detail on small meshes.**
- 0.8.1 (built): the grid is 1 km tiles (steps of 1.5 cm), every corner put on a step and the mesh's half size the same on both axes (`tools/make_grid_glb.mjs` "tile"; read back: scale 500.05, offset 0); a tile owns its west and south lines; the app lays 2 to 12 km of tiles (**Grid reach**, 36 by default), nearest first, eight at a time; the black plane under them stays 12.6 km.

**0.8.1 in the game after a restart (2026-12-21, darkness on with the `.xl`):** the darkness holds (black sky by day), our sun shows round and half below the horizon at 0°, the grid lines are cyan. The owner: the stars of the baked skies are blurry streaks (each texture pixel spans 0.7° round the sky and 0.18° up it, then filtered, plus the game's chromatic aberration), and **the grid lines should not dim with distance** (they do not dim: a far line thinner than a pixel is blended with the black floor). Ideas from the owner for stars: tiny shimmering point cloud points, the game's own night sky, or a PNG of a night sky with galaxies; for the horizon band: colour controls and a multi-colour gradient with a height per colour, or an image of the owner's. Found in the game's files for later: `base\textures\stars\starmap.cubemap`, `base\textures\stars\galaxy.xbm`, `base\materials\starfield.mt`, `q201_q203_starfield.mesh`.

**0.8.2 (built, the archive at 92 files):** stars are geometry (`tools/make_stars.mjs`: squares 0.05 to 0.14° across, each facing the middle, on a shell 1000 m in radius scaled inside the dome; `stars_sparse` 1,500 above 12°, `stars_dense` 5,000 above 3°; `tools/star_looks.mjs`, looks `<white|blue|warm>_ev<-2..6>`), and the skies no longer bake stars; far grid tiles get wider lines (`grid_<s>_w1` to `_w3`, 2, 4 and 8 times, at most 0.4 of the spacing; by the tile's distance: under 1 km, 2 km, 4 km, past that), with a switch.

The owner, the same session: a toggle for the game's sun is needed (the game's sky under our darkness is pure black), and with the game's sun on the time of day must be set so the sun does not light the floor and the game's sky looks right; and **a jarring shimmer on the far grid lines** (most likely aliasing: lines thinner than a pixel moving between pixels as the game's anti-aliasing shifts the image each frame, worst where lines lie closer together than pixels; unverified).

**0.8.3 (app only, built):** a third site `open` at (-7000, 9000, 3000), 8 km from the dark one, with no environment of ours, and a switch **The game's own sun and sky** that moves the landscape between it and the dark site (V's way back kept); **Time of day** in half hours through `TimeSystem.SetGameTimeByHMS`, **Hold the clock still** (set again every 20 s), the clock read first with `GetGameTime` and `GameTime.Hours`/`Minutes` and given back at **Back** or **Give the time back** (not when the app stops); far tiles with lines farther apart (at least 10 m past 1 km, 25 m past 2 km, 50 m past 4 km), with a switch.

**0.8.4 (app only, built):** the settings are kept between starts (the owner asked): `settings.json` in the package's data folder (`pkg.dataDir`, never the package's own folder, whose change restarts the app), read before the window is built so every control opens as it was left, written within 2 s of a change. Kept: the seat, pose, fit and size, the door and trip choices, the site and the game's sun, the floor, grid, sky, stars, sun and haze, the time of day and its hold. Not kept: anything spawned (the landscape is laid again with To the landscape). The owner is turning DLSS off to see whether the shimmer is the anti-aliasing.

The owner's run of 0.8.3 (2026-12-21): (1) the sunset and dusk skies show a mainly white band at the horizon, and only at EV 2; every lower step is black. Cause: colours over 1 in several channels saturate to white once bright enough to see under the darkness's fixed camera, and steps of 2 EV are too coarse. (2) The baked skies on the game's sky material are still blinding at 2%: that material takes no brightness; a dead end. (3) No dome gives a black sky at the dark site: expected, the darkness turns the game's sky off (the game's own sun and sky switch is the way).

**0.8.5 (app and archive, in the game 2026-12-21):** sky colours at most 1 per channel with purer hues (sunset: yellow, orange, red, deep purple, dark blue, midnight; dusk: red, purple, deep blue), the sun's warmth mixed in without passing 1; sky brightness EV 0 to 6 in steps of 1 (domes `sky_<kind>_0` to `_6`; the EV -10 to -2 domes deleted); the baked skies, their brightness and the old dome round taken out of the window (the commands still reach them); **Sky dome radius** applies at once; picking no dome at the dark site says why the sky is black.

The owner on 0.8.5 (2026-12-21): "Everything is working nicely now with all the new settings. I'm able to get various looks I want." The one thing missing: the colour or gradient of the sunset and dusk band.

**0.9.0 (app and archive, built):** the horizon band as up to four rings (`tools/make_bands.mjs`: `band_ring.mesh`, an open ring 1000 m in radius and 1 m tall, scaled inside the dome and stretched between two heights in degrees; `band_ramp.xbm`, a soft bell from foot to top, the same either way up). `tools/band_looks.mjs`: 72 looks `<add|solid>_<colour>_<faint|medium|strong>`, 12 colours; "add" on `hud_markers_transparent.mt` (see-through, unverified that it adds, as the haze), "solid" on `metal_base` with the ramp as Emissive. The app: **The band is on**, presets (sunset: yellow 0 to 4°, orange 1 to 9°, red 5 to 16°, purple 12 to 30°; low sunset; dusk), the blend mode, and per ring on, colour, from, to and strength, all applied at once and kept with the settings. Rings sit at 0.95 of the dome's radius, behind the stars.

**0.9.0 in the game (swapped in live):** the rings do not blend. `hud_markers_transparent.mt` is not see-through on our ring: the rings hid the stars behind them, each ring's soft bell went dark at its edges (dark seams between bands), and the third ring (red) drew a jagged, pointed pattern along its top that hid the fourth (purple) but for its tips (the owner's reading, matching the picture). So that material is no see-through glow here; the sun's haze shells on it are likely the same.

**0.9.1 (app and archive, swapped in live):** one ring carrying the whole gradient (`tools/make_gradients.mjs`: textures `grad_<preset>_<a|b>.xbm`, the colours blended down the rows and fading to black at the top, "b" turned over in case the importer lays v the other way; `band_grad.mesh`, the band ring with looks `<preset>_<a|b>_ev<1..6>` on `metal_base`). Presets: sunset (yellow 0°, orange 3°, red 8°, deep purple 16°, deep blue 26°, black 34°), low sunset, dusk, lower still (purple, deep blue, black: the owner's example), synth. The ring runs from 1° under the horizon to the preset's top times **Band height**; **Band brightness** EV 1 to 6; **Turn it over** if upside down. The four rings stay a Style choice. Changing the colours live is next: a texture can only be made outside the game, so live colours mean writing the gradient through REDbridge and swapping it in (seconds per change), which also opens the owner's PNG sky.

**0.9.1 in the game:** the gradient band did not show (the log says it was placed), nor the dusk dome at EV 2, at the open site (the game's own sun and sky) at 2:30 AM; the stars (EV 6) and the sun (EV 5) did. Likely the game's own exposure at night there is far darker than the darkness's fixed camera (unverified). **0.9.2 (swapped in live):** band brightness to EV 12 and sky brightness EV 0 to 12 (`band_grad` 120 looks, 13 domes per sky).

**0.9.2 and 0.9.3 (2026-12-21):** the grey shape with peaks was the band ring poking out through the game's hemisphere (flattened, 244 m tall for 263 m across, and low in polygons: near its rim far lower than a 34° band at 0.95 of its radius), so the dome hid the ring's top and drew its own facets as the jagged edge; it was the same on the four rings. The haze shells (the largest enclosing V) were a red herring here but go anyway: their material is not see-through. 0.9.3 puts the band ring inside the dome (radius 0.88 times the dome over the root of 1 plus (tan top / 0.926) squared) and the stars inside the band; the haze is gone from the window. In the game: the height control works, the gradient shows smooth, **it is upside down as built** ("Turn it over" is right), and **the colours do not show: a soft warm white**. Likely `metal_base` reads the float data texture (`TEXG_Generic_Data`, `TRF_HDRFloat`) for its brightness only (unverified; the colours set on the material itself, grid and sun, show fully). So the ten gradients were remade as colour pictures (`tools/make_gradient_png.mjs`, 16 x 512 PNG, sRGB) and imported with the "color" setup (`TEXG_Generic_Color`, `TRF_TrueColor`, gamma), under the same names, swapped in live.

**The cyberspace car (app 0.10.0, swapped in live, 2026-12-21):** the owner asked whether a car can use the cyberspace point cloud shader and still work like a car, and for a pure wireframe of glowing lines as an option. A car's driving comes from its physics, not its meshes. Built: `tools/make_car.mjs` reads the Archer Hella's whole-car proxy mesh (`base\vehicles\appearances\standard\proxy\archer_hella__basic_poor_1_2\...mesh`, extracted and exported to GLB in `out/car`, outside the archive: 4,112 triangles, 2.4 by 5.9 by 1.7 m), spreads 262,144 points over it (70% on the surface by area, cyan; 30% on its 2,587 feature edges, edges between faces turning more than 25° or open, near white) into `car_position.xbm` and `car_color.xbm`, points the cyberparticles soup's material at them (`car_cloud.mesh`), and turns the feature edges into crossed glowing quads 2.4 cm wide (`car_wire.mesh`, imported with `grid_10.mesh` as its template, so it carries the grid's 40 colour and glow looks). The app's **Cyberspace car** section spawns `Vehicle.v_standard2_archer_hella_player` by its record 7 m ahead of V, with the cloud (numInstances 4096, render layer Default, Cyberspace) and the wireframe as components added while it assembles, then switches the car's own mesh and decal components off (`GetComponents`, `Toggle(false)`). Looks: points, wireframe, both, points over the normal car (to check the fit), the normal car. Unverified: whether a record spawn gives a car V can drive, whether the proxy's axes match the car's root, whether the cloud draws on a moving car.

First spawns (log, 20:41): the wireframe car spawned and 89 of its 184 components were switched off (`entDecalComponent`, `entPhysicalMeshComponent`, `entMeshComponent`, `entSkinnedMeshComponent`, `entAppearanceProxyMeshComponent`); the cloud's render layer was refused ("RenderSceneLayerMask needs a number": REDnode takes that flags value only as a number, and the game's type data does not list it), so the cloud went on without the Cyberspace layer; twice the car was "not in the world" 0.8 s after a spawn that had answered. **0.10.1** adds Jackie's Arch (`Vehicle.v_sportbike2_arch_jackie_player`; its proxy `arch_nemesis_basic_jackie`: 1,594 triangles, 0.8 by 2.3 by 1.1 m, 1,232 feature edges; `make_car.mjs` now takes a prefix, "bike"); **0.10.2** reads the layer value from the room's cloud component once (spawned 50 m under V, `FindComponentByName('Cyberparticles04')`, `$get('renderSceneLayerMask')`, removed) and waits up to 6 s for the car's entity before hiding its parts.

The owner on 0.10.2: the bike looks good; both vehicles sit a little below the floor, and their own surfaces still show (the idea is "light" vehicles with no visible hard surfaces; to pursue deeper later, worth another look if switching their own rendering off is easy). The log: the room cloud's layer read back null, and the bike was "not in the world" by its id while it stood there. **0.10.3** finds the vehicle as the nearest one to where it was put (`world.near`, a type matching vehicle, car or bike) when the id finds nothing, uses 3 for the layer when the read fails (Default 1 and Cyberspace 2 as WolvenKit's RenderSceneLayerMask has them, from memory, unverified), and lifts the points and lines by a chosen height (**Lift**, 0.3 m to start; the components' local position, FixedPoint bits). The glowing lines and every piece of the look are engine meshes, not REDnode's overlay.

On 0.10.3 (seen with `game_image`): the wireframe at a lift of 0.3 sits where the bike should be, while the real bike has sunk with its wheels half under the floor: the proxy's origin is right, the bike sinks (likely its wheels do not meet the ground entity's collision, a device-like filter, so it rests on its body; unverified). The vehicle was found neither by id nor as the nearest vehicle, so its own surfaces stayed. The owner asked for a thickness and a brightness setting for the lines. **0.10.4:** the entity the spawn hands back is used to hide the vehicle's parts; the lift starts at 0 again; **Line thickness** 0.6, 1.2, 2.4 and 4.8 cm (`<prefix>_wire_06`, `_12`, `_wire`, `_48`; `make_car.mjs` writes all four); **Line glow** is the brightness. To come back to: the ground's collision for vehicles, and whether the points show at all (the layer).

**The colour question, settled (2026-12-21):** the gradient band stayed a warm white with the gradients as colour pictures (sRGB, `TEXG_Generic_Color`) too. So `metal_base` takes its glow's colour only from EmissiveColor and reads its Emissive texture for brightness only. **0.10.5:** the band is one ring of 48 stacked strips, each a submesh with the gradient's colour at its height in EmissiveColor (`tools/make_band_strips.mjs`; WolvenKit's importer reads one GLB mesh per submesh named `submesh_NN_LOD_1`, and took only the first of 48 primitives in one mesh; 1,920 strip materials, looks `<preset>_ev<1..8>` naming 48 chunk materials each). The vehicle's own parts still could not be switched off: the spawn's id is in the world a moment and then gone (`FindEntityByID` finds the ground by its id, not the bike), `world.near` does not list vehicles, and the bike was not V's look-at object; but our components came along with it. 0.10.5 also tries spawning a light look with an appearance name that does not exist (a vehicle's visible parts come from its appearance, its physics from its template; unverified that the game does not fall back to the default).

**The strip band in the game (0.10.5):** the owner: "The sunset gradient looks great now!" So a coloured gradient on the glow material is made of strips, each its colour in EmissiveColor; 48 strips read as smooth. The bike with no appearance was not reported on.

**ES9, the owner's run on 0.10.5 (2026-12-23):** all steps worked but these. Step 2: sky brightness works, but the sky dome is a pure white band, no sunset, and with the strip band on, the dome shines behind it: one or the other; wanted: the sky's colour settable with the band off. Step 3: sunset is a taller dusk, both white bands, not their colours; midnight looks right (no light). The dome is on `metal_base` with the sky as its Emissive texture, so the same as the band: brightness from the texture, colour only from EmissiveColor (white). Step 8: a sun 4500 m away is hidden: behind the band's solid ring (3.5 to 4.2 km out). Step 10: no haze setting (removed in 0.9.3). Step 12: the game's sun and sky with a held hour: yes. Step 13: looks better with the game's own sun and sky on: its ambient light shows on V's weapon, which in our darkness sits mostly in shadow. **0.10.6 (app only, in the game live):** the sun is brought in to 0.9 of the band's radius (or the dome's, with the band off), and placed again when the band changes. Next: a sky colour (the dome given EmissiveColor looks per colour and brightness, needing the hemisphere exported and imported again, waiting for REDcode's connection), and a soft ambient light in our darkness so V stays visible. **0.10.7 (app only, in the game live):** the soft light, as the owner put it: in the colour of our sun so the two agree, an option beside the game's sun and sky. A point light (`gameLightComponent`, type `LT_Point`, radius 3 km, no shadows) on a bare entity 400 m over the landscape's middle; its colour follows the sun's colour and its strength is chosen (0.5 to 500; the units are not known), both changed live with `SetColor` and `SetIntensity`. Unverified: that the light's settings are taken at spawn, that a point light 400 m up lights V softly, and which strength reads as soft.

**ES9's last steps, the owner's run on 0.10.7 (2026-12-23):** (1) the sun at 4500 m shows (brought in to 2840 m in front of the band). (2) **The bike spawned with an appearance that does not exist has no hard surfaces: only the glowing lines, "It looks amazing!!"** The log: found as the spawn handed it back, 23 of its 88 components switched off. So a light vehicle is a record spawn with no appearance plus our components; likely the same for props. (3) With frame generation off, the far grid lines do not flicker: the flicker was frame generation. (4) The soft light had no noticeable effect, though the log shows it placed with its component found and every colour and strength change taken: a point light 400 m up fades to nothing by V (likely). **0.10.8 (app only, in the game live):** the light follows V 20 m over V's head (moved twice a second), reaching 150 m, strengths 10 to 100,000 (1,000 to start).

**0.10.8's light still did nothing (the owner, 2026-12-23); read live through MCP:** the light's component had its colour, intensity and radius as set, but `GetCurrentSettings` gave `strength: 0` and `IsOn` false: **a light component given to `world.spawn` starts switched off.** The owner asked instead for a directional light in our sun's colour falling on V from the sun's direction, since our sun (a glowing sphere) lights nothing. **0.10.9 (app only, in the game live):** both lights are switched on after the spawn (`ToggleLight(true)`, `SetStrength(1)`); new, **our sun's light** (on by default): a spot light (inner 40°, outer 60°, reaching 250 m, shadows on) 80 m from V toward our sun (its direction and height; a sun under the horizon lights from 3° up), aimed at V and following V twice a second, in the sun's colour, strengths 10 to 100,000. Which local axis a light shines along is unknown, so **Sunlight aim** chooses forward (+Y) or down (-Z). Unverified until the owner looks.

**0.10.9's lights, the owner's look (2026-12-23):** neither light gave any light you could see, though our sun's glowing sphere shows as a dim reflection on V's gun. Read live: the sunlight was on (`IsOn` true, `isEnabled` true, `sceneDiffuse` true), but in **lumens (`LU_Lumen`) with inverse-square falloff** (a fresh component's defaults), so even 100,000 lumens 80 m away fall to almost nothing at V. **0.10.10 (app only, in the game live):** both lights in the game's **EV100** unit with **linear** falloff (`unit`, `EV`, `attenuation` set at spawn; brightness EV 2 to 18, sunlight 10 and soft light 8 to start; a brightness change places the light again), and the log reads back the sunlight's unit, EV, falloff and type.

**0.10.10, the owner's look (2026-12-23):** still no light on V's gun (the owner's measure of the light on V), though the log read back EV100, EV 2 to 18, linear, a spot. Read live: the light's `lightChannel` is **511** (channels 1 to 8 and `LC_ChannelWorld`), missing **`LC_Character` (bit 9) and `LC_Player` (bit 10)**, so V's first-person arms and gun never take it. **0.10.11 (app only, in the game live):** both lights with `lightChannel` 2047 (bits 0 to 10), read back in the log. The owner noted that the level has nothing else for a light to fall on (the ground is unseen; the grid, band, sun and stars glow by themselves), so the lights may show once buildings and props are in. **0.10.12 (app only, in the game live):** **Test props** places the game's chest freezer and bathtub (ordinary lit materials) 4 m in front of V, facing V; **Remove the test props**; both go with the landscape.

**0.10.12, the owner's look (2026-12-23):** the props show, and the grid lines reflect on them, but no switch of either light lights them; with V's back to our sun the props took no sunlight. **Our darkness does not hide lights** (read from `dark.envparam`): its camera is fixed (`automated` 0) at ISO 6400, f/2, 1/15 s, about EV 0, very sensitive, so a light at EV 10 to 18 that draws would be blinding. Its only light scales are `localLightScale` 0 in the volumetric fog (fog glow only, with fog density 0) and the global illumination's `lightScaleCompenensation` 0.04 (bounce light; unverified whether it also scales direct local light). So most likely **a light component given to `world.spawn` does not draw at all** (unverified). **0.10.13 (app only, in the game live):** **Light test**, a white point light at EV 14 2 m in front of V, anywhere (Night City at night too), to tell whether a spawned light draws anywhere. **The sun's own light, another route:** `dark.envparam`'s `LightAreaSettings` holds the game's directional sun: `sunColor` (set black by `make_env.py`), `sunRotationOffset`, `latitude`, `season`, apart from the sky's colours and the sun's disc (`AtmosphereAreaSettings.sunColor`, `sunSize`). Our environment could keep the game's directional light in our sun's colour, turned to our sun's direction, with no disc and a black sky: a real sun's light on V, props and buildings. One environment file per sun colour (a curve is fixed per file); the time of day sets the height. Not built.

**The owner's lead (2026-12-23): photo mode spawns lights.** Its files, found through REDbridge's archive search: `base\entities\lights\photomode_spotlight.ent` and `photomode_arealight.ent`. Each holds an **`entLightComponent`** named `Flashlight`: `LT_Area`, `LU_Nit`, intensity 500, radius 150, inverse square, channels 1 to 8 and the world (511), `isEnabled` 0 in the file. Ours were all **`gameLightComponent`**, the class of the devices' lamps (driven by the light system: strength, on and off). **0.10.14 (app only, in the game live):** **Kind of light** for both lights and the light test: **plain** (an `entLightComponent` of our own, the default), **photo** (photo mode's spotlight file, its Flashlight recoloured, its intensity 500 nits at EV 8 doubling each step, `Toggle(true)`), **game** (0.10.9 to 0.10.13's). Each light's read-back (type, unit, EV, intensity, falloff, channels, enabled) goes to the log.

**0.10.13's light test, the owner's run (2026-12-23): it lit, in Night City and at our darkness.** The log shows those runs were 0.10.13's, so a **`gameLightComponent`** (EV 14, 2 m from V, reaching 12 m, channels 2047). So neither the class nor our environment stops a light: the soft light (20 m up, reaching 150 m) and our sun's light (80 m off, reaching 250 m) differ only in distance and reach. Likely (unverified) the game drops or caps a local light with a large reach. **0.10.15 (app only, in the game live):** **Kind of light** starts at the device light (game), the one that lit; **Light height** (3, 5, 10 or 20 m over V, reaching three times that; 5 to start), **Sunlight distance** (5 to 80 m toward the sun, reaching twice that; 10 to start), and **Test distance** (2 to 40 m) with **Test reach** (12 to 250 m) to find the limit.

### The game's sunlight in our darkness (0.10.16 and the archive, 140 files; built 2026-12-25; run and passed 2026-12-28)

The owner said yes to trying the game's own directional light, in our sun's colour, on V and props. Read from the game's 199 environment files first:

| Read | What it says |
|---|---|
| The fourth value (Alpha) of `LightAreaSettings.sunColor` | Most likely the sun's strength: in the cloudy weather it is 0 at night and 0.0115 at noon, in heavy clouds 0.004, in rain and fog 0 |
| `24h_cyberspace_v002.envparam` | Its sun is white with strength 0, so it gave no light even before we made it black |
| The cameras | The cloudy weather's is ISO 35, f/3, 1/300; ours is ISO 6400, f/2, 1/15, about 13 stops more sensitive. A cloudy noon would be about 0.0000014 under ours |
| `sunSize` 0 with a lit sun | The game does it itself (`3dmap.envparam`), so a sun with no disc should still light |
| `sunRotationOffset` | Set in none of the game's files: what it does is for the test |
| `latitude`, `season` | 34 to 54 and summer nearly everywhere |

Built: `sunlit.envparam` (our darkness, the sun orange at 1, 0.3, 0.03) and `sunturned.envparam` (the same with `sunRotationOffset` 90), at two new sites, (-7000, 5000, 3000) and (-7000, -2000, 3000). Since the right strength is not known, the file holds nine, each 4 times the last, one each half hour from 10:00 (0.00000025) to 14:00 (0.0164), and the app's **Game sunlight brightness** sets the clock to one and holds it. Our own two lights stay off at these sites. `tools/build_env.mjs` packs it all and reads it back: both files and both areas carry the settings.

Unverified: everything in the game. Known risks: the sun's height at a clock time is the game's, not our sun's; our sky dome may shade V; the dark areas' global illumination scales light by 0.04.

1. Start the game and load a save. F10, switch on **Jack-in spike**. Its title bar says 0.10.16.
2. Set **Where** to **site: our darkness with the game's sunlight, orange** and **Sky** to none. Press **To the landscape**. Look: is the sky black, with no sun but our own?
3. Press **Test props**. A chest freezer and a bathtub stand in front of V.
4. Set **Game sunlight brightness** to 1, then go up one step at a time to 9, a few seconds each. Look: does orange light fall on the props or V's gun, and from which step?
5. At the step that looks best, face our own sun. Look: does the light come from in front, from behind, from the left or from the right?
6. Set **Sky** to sunset. Look: is the light still there with the dome round V?
7. Press **Back**. Set **Where** to **site: the same, the sun turned 90°** and **Sky** to none, press **To the landscape**, then **Test props**. Keep the same brightness step and face our own sun. Look: does the light now come from another side than in step 5?
8. Press **Back**. V is where the trip began, and the clock is what it was.

**Result (2026-12-28, 0.10.16, REDnode 0.105.3, game 2.51; run by EDGEweb's session through the fact commands, its pictures looked at here too): passed, all 8 steps. The game's own sunlight lights the props, V's hands and V's gun in orange, in our darkness.**

| Asked | Found |
|---|---|
| Strength | Nothing at step 1, plain from 5, best at 5 to 7, very bright at 8, far too strong at 9. Steps 2, 3 and 4 were not looked at. On the turned site 5 is best |
| Direction, facing our sun in the north | From behind V and somewhat from the right. With `sunRotationOffset` 90: from the left and higher, and much brighter at the same step. So the offset does turn the sun. For light from our sun's side, try about 180 |
| The sky dome (sunset) | It shades everything inside it: the light is gone. A dome that stays must cast no shadow |
| Side effect | From step 5 up the light also falls on the horizon band's strips, in moving patches like cloud shadows, over half the sky at 9. The strips take light: an unlit material, or no light channels, should stop it (not tried) |
| Back | V within a millimetre of the start, the clock back |

One fault: each fact command ran twice, as if the watcher had fired twice for one change. **0.10.17** (app only, in the game as part of 0.10.18 since 2026-12-29) does not take a command again while it waits or runs. Why it fires twice is not known.

**EDGEmat, asked (2026-12-21):** the owner asked whether the materials go through EDGEmat; they did not (hand-written values). EDGEmat's material search shows the game's glows are `metal_base` with a white Emissive texture and the colour in EmissiveColor (three read); none with a coloured Emissive texture was found, so whether `metal_base` takes colour from its Emissive texture is still open. Level materials go through EDGEmat from here.

Not known until it runs: the skies' brightness at each EV under the game's camera; whether a sun 1.5 km away draws (a mesh far from V has failed to draw before); what the additive shells look like.

### Our own lights work (run and passed 2026-12-28, 0.10.16)

Run by EDGEweb's session (REDnode 0.105.3, game 2.51), all 7 steps of ES9; its best picture looked at here too. **Our sun's light and the soft light both light the props and V's gun.**

| Asked | Found |
|---|---|
| Reach | Makes no difference: 12, 50 and 250 m tried |
| Distance from V | A light of EV 14 lights at 2, 5 and 10 m, and is gone at 20 and 40 m. Give it some seconds when looking: there is an afterglow |
| Our sun's light | Best 10 m from V at EV 10, with shadows, from the sun's side. EV 12 is good, 14 far too bright, 2 shows nothing. Aim along forward (+Y) |
| Its cone | From 10 m it shows on the ground as a bright patch with a clear edge |
| Colour and side | Follow within about a second. The sun's disc stays yellow; only the lights change colour |
| The soft light | 5 m over V at EV 8 is a good even fill; 10 is strong, 12 too bright |
| Together | Sun EV 10 at 10 m with the soft light at EV 8: the best look |

The cause of the limit: `autoHideDistance` of a light component is 15 m by default (REDcode's type description), and the app never set it. It fits every light tried so far, those of 2026-12-23 at 20 and 80 m too. **0.10.17** sets it to 5,000 m, so the sun's light may stand far off, and its cone would then no longer show. **Passed by EDGEweb's run on 2026-12-29** (0.10.18): both steps below as expected. A white light 40 m off lights the props strongly, and our sun's light at EV 10 from 80 m is even, with no edge. So `autoHideDistance` was the cause.

1. At our darkness, press **Test props**. Set **Test distance** to 40 m and **Test reach** to 250 m, and press **Light test**. Wait 10 seconds. Look: does the white light fall on the props?
2. With **Our sun's light** on at EV 10, set **Sunlight distance** to 80 m and wait 10 seconds. Look: does the sun's colour fall evenly on the props and the gun, with no bright patch's edge on the ground?

The app's own starting values are already the good ones (device light, EV 10, 10 m; soft light EV 8, 5 m); on the dev PC the saved settings were others.

## In-game test

Needs REDnode and the archive in the game's `archive\pc\mod`. In REDnode's Console:

1. The game's own cloud, outside its quest:
   `p = await game.player.position(); a = await world.spawn({ mesh: "base\\fx\\meshes\\cyberparticles\\cyberparticles_triangle_soup.mesh", meshAppearance: "q110_saburo", scale: { x: 3.0325, y: 3.0325, z: 3.0325 }, position: p })`
2. Our cloud, with the game's scale: the same line with `mesh: "mod\\cyberspike\\cloud.mesh"`, `meshAppearance: "default"`, into `b`.
3. Our cloud at scale 1: the same without `scale`, into `c`.
4. A solid metal piece inside our cloud (Mikoshi's floor, the game's standard metal material, about 49 x 36 m), with `c` still showing:
   `m = await world.spawn({ mesh: "base\\environment\\quests\\q116_mikoshi_cyberspace\\mikoshi_cs_prison_archi_floor_a.mesh", position: p })`
5. A stand-in sun: the game's own glowing cube (`base\lighting\cyberspace.mesh`, a 1 m cube with emissive appearances), 60 m across, 400 m north and a little above the horizon:
   `s = await world.spawn({ mesh: "base\\lighting\\cyberspace.mesh", meshAppearance: "mikoshi_mystic", scale: { x: 60, y: 60, z: 60 }, position: { x: p.x, y: p.y + 400, z: p.z + 40 } })`
6. The game's Blackwall, 300 m north of V (one entity, about 2.6 km wide, a material that makes its own points):
   `w = await world.spawn({ template: "base\\fx\\meshes\\cyberparticles\\q110_blackwall.ent", position: { x: p.x, y: p.y + 300, z: p.z }, ground: false })`
7. Remove each with `await world.remove(a.id)`, and the same for `b`, `c`, `m`, `s` and `w`.

What to look for: does anything draw; do the colours show; is the red pillar 10 m north of V (scale 1) or about 30 m (the scale multiplies); do the points sit still or drift.

For the metal piece: does it hide the points beneath or behind it; do any coloured points show reflected in it; does it look like metal, or just dark.

For the Blackwall: does a red wall show; which way does it face (is V in front of it or behind it); how wide and tall does it look; does it move.

For the sun: does it show at 400 m; does it glow (bloom); does it show reflected in the metal piece; does it light anything.

## First run (2026-12-13, game 2.51)

The metal floor showed. The three clouds (steps 1 to 3) drew nothing. The sun and the Blackwall timed out: a spawn that far from V is outside the streamed area and needs `alwaysSpawned: true`.

Read from the game's own entity afterwards (`base\quest\main_quests\part1\q110\entities\q110_cyberspace_point_cloud.ent`): each cloud component has `numInstances: 1500`, the layer mask `Default, Cyberspace` and `LODMode: AlwaysVisible`, and the entity carries the effects `reveal_effect` and `unreveal` (not started by themselves). `world.spawn({ mesh })` sets none of these, so the soup mesh's 64 quads were drawn once: likely the cause (unverified).

## Second run

1. The game's whole entity:
   `p = await game.player.position(); e = await world.spawn({ template: "base\\quest\\main_quests\\part1\\q110\\entities\\q110_cyberspace_point_cloud.ent", position: p, ground: false })`
2. Only if nothing shows, start its reveal:
   `o = await world.entity(e.id); await api.$static("GameObjectEffectHelper", "StartEffectEvent", o, "reveal_effect")`
3. The sun and the Blackwall again, each with `alwaysSpawned: true` added to its options.

Result (2026-12-13): the game's cloud entity and the sun showed. The Blackwall spawned and its sound played, but nothing of it was seen. The cloud is not walkable (points carry no collision; expected).

Read afterwards: every mesh component of `q110_blackwall.ent` is on the render layer `Cyberspace` only (the clouds are on `Default, Cyberspace`), and its `reveal_effect` is not started by itself (only `disturb_in` is, likely the sound). One of the two hides it (unverified which).

## Third run

The archive now also holds `mod\cyberspike\cloud.ent` (`tools/make_ent.py`): the game's effect spawner and one cloud component from the game's entity, pointed at our mesh, scale 1, 4096 instances, bound to the entity. Needs the new archive in the game (a restart).

1. Our cloud through its own entity:
   `p = await game.player.position(); c = await world.spawn({ template: "mod\\cyberspike\\cloud.ent", position: p, ground: false })`
2. Only if nothing shows, its reveal:
   `o = await world.entity(c.id); await api.$static("GameObjectEffectHelper", "StartEffectEvent", o, "reveal_effect")`
3. The Blackwall with `alwaysSpawned: true`, then its reveal:
   `w = await world.spawn({ template: "base\\fx\\meshes\\cyberparticles\\q110_blackwall.ent", position: { x: p.x, y: p.y + 300, z: p.z }, ground: false, alwaysSpawned: true }); o = await world.entity(w.id); await api.$static("GameObjectEffectHelper", "StartEffectEvent", o, "reveal_effect")`

Result (2026-12-13): **our own cloud showed.** A mod's point cloud draws with the game's material from two float textures, a copy of the soup mesh and an entity with `numInstances`. The cloud showed straight after the spawn line, with no reveal effect started; its points stay in place and shimmer. The colours show properly, so the material takes a float colour texture. The pillar's distance not reported yet. The Blackwall still did not show after its reveal, so the render layer is the likely cause.

## Fourth run

The archive now also holds `mod\cyberspike\wall.ent` (`tools/make_wall.py`): the game's Blackwall entity with its 11 mesh components on `Default, Cyberspace`. Needs the new archive in the game (a restart).

1. `p = await game.player.position(); w = await world.spawn({ template: "mod\\cyberspike\\wall.ent", position: { x: p.x, y: p.y + 300, z: p.z }, ground: false, alwaysSpawned: true })`
2. Only if nothing shows: `o = await world.entity(w.id); await api.$static("GameObjectEffectHelper", "StartEffectEvent", o, "reveal_effect")`

Result (2026-12-13): the wall did not show, with or without the reveal. So the render layer alone is not the cause.

Read afterwards: the wall's components are placed sensibly (within 6 m of the entity, the extensions out to 1,300 m either side, 4,096 instances on the near parts). Its material, `base\materials\cyberparticles_blackwall.mt` through `q110_blackwall.mi`, is not the clouds' material: it has a blended pass, Opacity 0.5, and a texture `VideoRT` (`blackwall_background.xbm`), likely a render target a video in the scene fills, black without it (unverified). Parked: a boundary wall is better made as a cloud of our own on the material that works.

## The metal floor (2026-12-13)

Seen in the game: Mikoshi's floor is flat grey, untextured, and reflects nothing. Read afterwards: the mesh carries `engine\materials\metal_base.remt` with no values, and that material's defaults are a grey base colour, metalness 0 and roughness 1, so matte grey is what the file says. It was a poor test piece.

The archive now also holds `mod\cyberspike\mirror.mesh` (`tools/make_mirror.py`): the same floor with full metalness, roughness 0.08 and a lighter base colour. Needs the new archive in the game (a restart).

1. Our cloud: `p = await game.player.position(); c = await world.spawn({ template: "mod\\cyberspike\\cloud.ent", position: p, ground: false })`
2. The polished floor: `m = await world.spawn({ mesh: "mod\\cyberspike\\mirror.mesh", position: p })`
3. The sun, as before with `alwaysSpawned: true`.

Look: does the floor look like polished metal; do the points and the sun show reflected in it; does it hide the points beneath it.

Result (2026-12-13): the floor is polished metal. **The sun shows reflected in it; the cloud's points do not.** The sun has a halo, square (the mesh is a cube). A solid hides points behind it: a cactus of the game's world hid the cloud's points (the test cloud has no points under the floor; its grid lies on the floor's top and shows on it).

Why points are likely not reflected (unverified): the material places each point in the shader, so the game's reflections, which work from the mesh as stored, have nothing at the points' places.
