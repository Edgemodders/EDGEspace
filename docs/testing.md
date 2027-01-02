---
title: Tests
---

# Tests

Every test of EDGEspace, with its steps for running again and each run's result. Hand tests are numbered steps the owner runs; automated checks run with `npm test` and in the **Check** workflow.

## Automated

| Check | What |
|---|---|
| `npm run typecheck` | The extension's types, and the editor's pages' (`tsconfig.webview.json`) |
| `npm run build` | The extension's bundle, and the two pages in `dist/webview/` |
| `npm test` | 118 unit tests in `test/`: the level file (reading, faults that name their field, ids, edits, zip lines, the boundary), the bake (a model's points, a model as a solid, the floor, sky and sun, the ground, the spots, the sector, the files in a project), the point counts, the kept views, the Desk, the Library and a project's levels on a scratch folder, the docs link and every pack's `pack.json` |
| `node tools/preview/preview.mjs` | Not part of `npm test`. Draws the level editor's page in headless Chrome or Edge with the sample level, and saves `cyber.png`, `plain.png`, `high.png` and `first.png` (the view a level opens in the first time) in `tools/preview/out/`. `--look x,y,z,tx,ty,tz` takes one more, `look.png`, from a place to a place. `--only look,cyber` takes only those. With `--check` it makes a few clicks and keys, turns the wheel over a label, pulls the Rotate ring by four angles from two heights, slides the view down to the ground, and puts a model in and out of sight, and says what the page sent for each (about 8 s). Both run in real time, the pictures since 2027-01-01: with the browser's simulated time they took minutes beside the running game. It uses Playwright's headless shell when that is on the PC: Chrome and Edge took 17 to 19 s only to start on 2026-12-24. Run `npm run build` first |
| `node tools/bake/check-cloud.mjs --bridge <REDbridge.exe> --game <the game> --out <a new folder>` | Not part of `npm test`: it needs the game and REDbridge. Packs three test objects, turned and placed, into the game's own cloud files and reads them back point for point (about 30 to 40 s). It only reads the game, and refuses a folder that exists or is in the repo. Passed on 2026-12-29: 1,066,716 points in 5 chunks and 2 entities |
| `node tools/bake/check-look.mjs` with the same three arguments | The same for a level's floor, sky, sun and darkness (5 to 25 s): every corner where it was made, every piece in its own colour, the environment dark. It can run beside the one above, each with its own new folder. Passed on 2026-12-26 |
| `node tools/bake/check-level.mjs` with the same three arguments | A whole level (about 17 s): bakes it into a scratch project, packs that, and follows every file from ArchiveXL's file to the textures. Then a second bake, a second level, and both taken out. Passed on 2026-12-30: 22 files, none missing, two objects in one chunk and two solids, each where the level has it. `--part glyphs` is the Blackwall of glyphs alone, and `--part level` all the rest. Both passed on 2027-01-01, slower (90 s a level) with the game and other work running beside them |
| `node tools/bake/check-command.mjs --code <Code.exe>` and the same three arguments | **Bake Level**, Show What to Know and placing a model twice, inside a real VS Code (under a minute; a window opens). Run `npm run build` first. Give it a VS Code that a test downloaded, never the one in use: it puts Windows' `vscode://` link handler back when that VS Code took it. Passed on 2026-12-29 |
| `node tools/bake/check-solid.mjs` with the same three arguments | Three models as solids (about 10 s): every triangle in its place and facing the same way, and each picture as it was made. Passed on 2026-12-30: at most 0.02 mm off, the made pictures exact, a packed one off by one step of colour at most |
| `node tools/bake/check-walkable.mjs` with the same three arguments | What V walks on (a few seconds): the reader is run on ramps of the game's own, then five test models are made into shapes, written into meshes and read back byte for byte. Passed on 2026-12-31 |
| `node tools/bake/make-test-level.mjs` with the same three arguments, and `--level first-visit`, `many-objects`, `solids` or `far-points` | No check: makes the level of hand test B1, B2, B3 or B2-FAR as a zip laid out like the game folder (within two minutes), and the level itself with its models, for `tools/preview/preview.mjs` |
| `node tools/pack-zip.mjs --draft` | The app pack's zip for a test, in `dist/packs/` |

## Hand tests

| Test | For | State |
|---|---|---|
| E1 | The level editor, and the Level, Models and Properties views (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-28** (0.1.0: 1fe8942, then bc00836 for the last four steps and the mends). The owner said yes to the looks of steps 3, 6, 22 and 30 |
| E2 | The Desk, the Project view and the Library (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-28** (0.1.0: 1fe8942, then bc00836 for step 5) |
| E3 | Bake Level (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-28** (0.1.0, bc00836, all 8 steps, beside the real REDcode), and again on 2026-12-30 (2d1d4f4, with the bake that takes many objects) |
| E4 | Two small mends: Show What to Know at any time, and models side by side (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-30** (0.1.0, in EDGEkit beside the real REDcode, REDbridge 0.25.0), all 7 steps |
| E5 | The opening view fits what is in the level; the light and the points on a solid (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-31** (0.1.0, 134a66f), all 6 steps |
| E6 | The view goes to an added model that is too small to see (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2026-12-31** (0.1.0, 300e9ef), all 4 steps |
| E7 | The Blackwall's two styles in the editor (EDGEspace 0.1.0) | **Passed by EDGEweb's runs on 2027-01-01** (5719eb1, and step 6 again at b7a81f3), all 6 steps |
| E8 | The Blackwall's glyphs in the editor (EDGEspace 0.1.0) | **Passed by EDGEweb's run on 2027-01-02** (2d3562f), all 8 steps |
| B1 | The first visit to a baked level, in the game (EDGEspace for REDnode 0.1.0) | **Passed by EDGEweb's run on 2026-12-29** (REDnode 0.106.3, game 2.51), all 13 steps: steps 6 to 8, the ring, in a second run with the mended level |
| B2 | A level of many objects, in the game (EDGEspace for REDnode 0.1.0, the level Many Objects) | **Passed by EDGEweb's runs on 2026-12-30** (game 2.51), all 12 steps: 5 to 7 and 9 to 12 in a second run (REDnode 0.107.0), after the far points were mended (B2-FAR) |
| B7 | A Blackwall whose glyphs scramble, in the game (EDGEspace for REDnode 0.1.1, the level Glyph Wall) | **Run by EDGEweb on 2027-01-01** (REDnode 0.107.6), all 9 steps: the glyphs scramble. Two findings: the panes behind them are not see-through (step 4), and a point shows no glyph of its own (step 6). The first goes on in B8 |
| B8 | The glyph wall, see-through between the strokes, in the game (the level Glyph Wall, second build) | **Passed by EDGEweb's run on 2027-01-02** (REDnode 0.108.0), all 10 steps. Which side becomes the style is the owner's pick |
| B2-FAR | What lifts far points, in the game (the level Far Points) | **Run by EDGEweb on 2026-12-30: found.** `UnRevealTime` does it; below 0, far points stand |
| B3 | Solid objects, in the game (EDGEspace for REDnode 0.1.0, the level Solid Objects) | **Passed by EDGEweb's runs on 2026-12-31** (game 2.51), all 15 steps and 9b: 3, 7, 10, 12 and 14 in run 1, the rest in run 3 (REDnode 0.107.2), after the solids' material and then its brightness were mended |
| B4 | Walkable objects, in the game (EDGEspace for REDnode 0.1.0, the level Walkable Objects) | **Passed by EDGEweb's run on 2026-12-31** (game 2.51, REDnode 0.107.2), in its first run |
| B5 | The Blackwall's look, in the game (EDGEspace for REDnode 0.1.0, the level Blackwall) | **Run by EDGEweb on 2026-12-31: found.** All 9 steps. Columns look best, and from 400 m no side reads as a wall: the points are too small. B6 has larger ones |
| B6 | The solid Blackwall and its second looks, and no saves in a level, in the game (EDGEspace for REDnode 0.1.1, the level Blackwall's third build) | **Passed by EDGEweb's runs**, all 14 steps: 1, 2 and 5 to 10 on 2026-12-31, the steps on saves on 2027-01-01 (the app 0.1.1, REDnode 0.107.4 and 0.107.5). **The look is picked** (the owner, 2027-01-01): sides 3 and 4, as two styles |

Since 2026-12-28 EDGEweb's runs pass tests (the owner's word, in EDGEweb's CLAUDE.md): a step that went as expected in its run is passed, and only a matter of taste or the owner's own ears and hands go to the owner. Nobody has run the three editor tests by hand.

Run them in the Extension Development Host: open this repo in VS Code, run `npm run build`, press F5 (**Run EDGEspace**). The second window is where the steps happen.

### E1: the level editor

Needs: the sample level's folder, `test/fixtures/` in this repo, for its three models. Not yet run by hand.

1. Click the EDGEspace icon in the activity bar. The side bar shows six views in this order: Desk, Project, Library, Level, Models, Properties.
2. In the Desk view, click **New Level**. Type `Test One` and press Enter. A tab named `test_one.edgespace.json` opens with a 3D view: a dark sky, a sun low over the horizon, a grid on the ground, a red wall round the ground's edge, and one yellow marker named Arrival at the middle.
3. Look: does the ground read as a sparse grid of thin glowing lines, not as a field of dots?
4. Look at the status strip at the bottom. It says `0 points, 0 chunks of 262,144` on the left, and `view` with a distance on the right.
5. Drag with the left button: the view turns. Drag with the right button: it slides. Turn the wheel: it moves in and out, and the `view` distance changes. Zoom far out until the whole 2 km ground shows.
6. Look: while you zoom out, do the sky, the sun and the red wall stay whole, with no flicker and nothing cut off?
7. Click **Frame all** in the tool bar. The whole ground fills the view.
8. In the Models view, click **Add a Model File...** (the plus in the view's title). Pick `box.glb`, `pyramid.glb` and `ring.glb` from this repo's `test/fixtures/models`. The Models view lists the three files.
9. Zoom in until the Arrival marker is near the middle of the view. In the Models view, click `box.glb`. A box of points, about 2 m across, appears at the middle of the view, on the ground. The Level view shows it under Objects, and the status strip's count is above 0.
10. With the box selected, press F. The view moves to frame the box. Its points are coloured cyan at the foot and magenta at the top.
11. In Properties, set **Scale** to `20` and press Enter. The box grows to 40 m, with 384,000 points. The status strip shows the box's own count, and Properties shows the same count under **Points**.
12. In Properties, set **Points per square metre** to `200`. The count shows 1,048,576 points and says it is the most one object gets.
13. Look: while the points were made, did the editor stay usable (the view still turned), with `Making points...` in the status strip?
14. Clear **Points per square metre** (empty the box and press Enter). The count drops to the level's density.
15. In Properties, set **Shown as** to `Solid`: the box is a lit solid and its points are gone. Set it to `Points and solid`: both show.
16. Press W. A move handle shows on the box, with no up arrow (Snap to ground is on). Drag the box along the ground and let go. Properties shows the new position, with Z still 0.
17. Press Ctrl+Z. The box goes back. Press Ctrl+Y: it moves again. The tab shows the unsaved dot.
18. Press E and drag the ring: the box turns about the up axis, as far as you pull, and **Turned, degrees** changes. Press R and drag a handle: the box changes size evenly, and **Scale** changes.
19. Click **Snap to ground** to turn it off. Press W: the handle now has an up arrow. Lift the box. Turn the snap on again, move the box a little: it rests on the ground again.
20. In Properties, set **Motion** to `Spin`. The box turns by itself. Click **Motion** in the tool bar: it stops. Click it again: it turns.
21. Click **Cyberspace look** to turn it off. The points become flat dots in their own colours, the sky dims, and the ground is grey. Turn it on again.
22. Look: with the look on, do the points glow against the dark, and does the look off show the same level plainly?
23. Click **Add a Marker**, then **Link**. A purple ring named Link appears at the middle of the view, with `to no target` on its label. The Level view lists it under Markers.
24. In Properties, type `test_one` into **Level id**, and the Arrival's id (shown under the Arrival marker's Properties as `Id: mk_...`) into **Arrival id**. The label reads `Link to Test One: Arrival`.
25. Click the Arrival marker in the editor, then press Delete. A message says a level keeps at least one arrival. The marker stays.
26. Click **Add a Zip Line**. A green line 200 m long appears from the middle of the view, with a ball at each end and its length on its label. The Level view lists it under Zip lines.
27. Click one of its end balls, then press W. Drag the end onto the top of the box and let go. The end sits on the box's top (its Z in Properties is the box's height), and the label's length changed.
28. In the Level view, right-click the zip line: **Rename...**, **Duplicate** and **Remove** are there. Choose **Duplicate**: a second zip line appears beside the first. Choose **Remove** on it: it goes.
29. Click **Boundary** in the Level view. In Properties, set it to `Nothing`: the red wall goes and a thin line marks the ground's edge. Set it back to `Blackwall`.
30. Look: is the Blackwall a tall translucent red wall with a pattern of glowing dots, seen from near, and still a clear red edge from far away?
31. Click **Ground** in the Level view. Set **Size** to `16000` and `16000`. Click **Frame all**. The whole 16 km ground shows, and turning the view is as quick as before.
32. Set the ground's X size to `20000`. A message says the size must be from 10 to 16000, and the size stays.
33. Click **Sun**. Change **Bearing** and **Height**: the sun moves round and up. Untick **Shown**: it goes.
34. Press Ctrl+S. The unsaved dot goes. Close the tab and click `Test One` in the Desk view. The level opens as it was, in the view you left it in.
35. Open a second level (New Level, `Test Two`). Both tabs stay open; the Level, Models and Properties views follow the tab in front.
36. Right-click the `Test One` tab's file in the Desk view, **Reveal in File Explorer**, and open its `.edgespace.json` in Notepad. Change `"format": 1` to `"format": 2` and save. In VS Code the editor shows a red line saying the file has a fault and the last good version is shown. Put `1` back and save: the line goes.

### E2: the Desk, the Project view and the Library

Needs: a WolvenKit project folder (one with a `.cpmodproj` file). A scratch one is fine: an empty folder with an empty file named `Scratch.cpmodproj` and a `source` folder. The first Add to Library asks where the EDGE Library is, unless another EDGE tool has set it. Do E1 first: this test uses its `Test One` level, with the box in it. Not run.

1. With no folder open (and no project open in REDcode, if REDcode is installed), look at the Project view. It says no WolvenKit project is open.
2. In the Desk view, `Test One` and `Test Two` are listed, the one saved last on top, each with its count of objects.
3. Right-click `Test One`: **Open**, **Add to Project**, **Duplicate...**, **Add to Library**, **Reveal in File Explorer**, **Copy Path** and **Remove from the Desk...** are there.
4. Choose **Duplicate...**. The box offers `Test One copy`; press Enter. A new level opens, with the same box in it. Its Level view shows the id `test_one_copy`.
5. Choose **Reveal in File Explorer** on the copy. Explorer shows `test_one_copy.edgespace.json`, with a `models` folder beside it holding the three GLB files.
6. Choose **Add to Project** on `Test One`. A message says to open a WolvenKit project first.
7. Open the scratch project's folder (File > Open Folder), and click the EDGEspace icon again. The Project view's title shows the project's name, and its text says the project has no levels yet.
8. In the Desk view, choose **Add to Project** on `Test One`. A message says it is in the project, with its path under `source/raw/edgespace/test_one/`, and that Bake Level on its row there makes its game files. The Project view lists `Test One`; opening its row out shows its three model files.
9. In Explorer, look in the project's `source/raw/edgespace/test_one`. It holds `test_one.edgespace.json` and a `models` folder with the three files. Nothing was written under `source/archive`.
10. Choose **Add to Project** on `Test One` again. A question asks whether to replace the project's copy. Answer **Replace**.
11. Click `Test One` in the Project view. The project's copy opens in the level editor; its tab's path is the project's.
12. In the Desk view, choose **Add to Library** on `Test One`. If asked, pick where the EDGE Library goes. Then pick **New Folder...**, type `Levels/Tests`. A message says it is in the EDGE Library, in Levels/Tests, with its models. The Library view shows the folders Levels and Tests, and `Test One` in them with `v1`.
13. Open `Test One` from the Desk, move the box, save. Choose **Add to Library** on it again. A question asks whether to replace the Library's copy. Answer **Replace**. The Library shows `v2`.
14. In the Library view, right-click `Test One`: **Open**, **Add to Project**, **Copy to the Desk**, **Reveal in File Explorer**, **Copy Path** and **Remove from Library** are there.
15. In the Desk view, choose **Remove from the Desk...** on `Test One` and confirm. It leaves the Desk (to the Recycle Bin). The Library's and the project's copies stay.
16. In the Library view, choose **Copy to the Desk** on `Test One`. It is on the Desk again and opens, with the box where you moved it.
17. In the Project view, choose **Remove from Project...** on `Test One` and confirm. It leaves the Project view, and its folder is gone from `source/raw/edgespace`.
18. In the Library view, choose **Add to Project** on `Test One`. The Project view lists it again. The project's `source/library.json` has an entry with `"by": "edgespace"` and `"kind": "edgespace"`.
19. Choose **Copy Path** on a row in each of the three views and paste into a text file: each is the full path of that level's `.edgespace.json`.
20. Click **Refresh** in the title of each of the three views: the lists stay the same.
21. Open the Command Palette and type `EDGEspace`. It lists New Level..., Open a Level..., Add a Model..., Add a Marker..., Add a Zip Line, Frame All, Add a Model File..., Open the Docs and Open the EDGEspace Wiki.
22. In the Library view, choose **Remove from Library** on `Test One` and confirm. It leaves the Library. The Desk's and the project's copies stay.

### E3: Bake Level

Needs: Cyberpunk 2077 on the PC, and the REDcode extension installed, with its game folder set. The scratch project of E2. The game need not run, and nothing is put in it. Passed by EDGEweb's runs on 2026-12-28 (commit bc00836) and 2026-12-30 (2d1d4f4, below); nobody has run it by hand.

1. In the F5 window, with no folder open, click **New Level** in the Desk view. Type `Bake One` and press Enter.
2. In the Models view, click **Add a Model File...** and pick `box.glb` from this repo's `test/fixtures/models`. Click `box.glb` in the list, and set **Scale** to `10` in Properties. Press Ctrl+S.
3. Open the scratch project's folder (File > Open Folder). In the Desk view, choose **Add to Project** on `Bake One`. A message says it is in the project, and that Bake Level on its row makes its game files.
4. In the Project view, point at `Bake One`. Its row has a button with a box on it, **Bake Level**. Click it. A notification says `Baking Bake One` and what it is doing. Within a minute a message says `Bake One is baked into` the project.
5. Click **Show What to Know** on that message. The Output panel lists the files' count, how many points the level's object has, the level's place in the game's world, and that the Blackwall at the edges is not in the game yet.
6. In Explorer, look in the project's `source/archive/mod/edgespace/bake_one`: it holds the level's files, with `level.streamingsector` among them. `source/resources/archive/pc/mod` holds `edgespace_bake_one.archive.xl`.
7. Click **Bake Level** again. A question asks whether to bake it again. Cancel: nothing changes. Click it once more and answer **Bake**: the message comes again.
8. In the Project view, choose **Remove from Project...** on `Bake One`. The question says that the game files of its bake are deleted. Confirm: the row goes, and so do the folder and the file of step 6.

Run by script on 2026-12-26 in a scratch VS Code 1.151.1 (`tools/bake/check-command.mjs`, with the real game's files and a stand-in for REDcode): a level baked, baked again with its editor open and a change not saved, a second level with the same id refused, and the level taken out of the project with its baked files. All passed. The questions and messages themselves were not looked at: the script answers them.

Run by EDGEweb's session on 2026-12-30, on 2d1d4f4 in EDGEkit, beside REDcode 3fc4c0a and REDbridge 0.25.0, because the bake was rewritten for many objects (2aa1710). All 8 steps as expected. The first bake took 3.0 s and made 17 files; step 5's Output said `Its object has 96,000 points, 1 chunk of 262,144`. One extra: with a second `box.glb` 25 m from the first, the next bake said `Its 2 objects have 192,000 points, 1 chunk of 262,144`, under the same file names. Two things seen, no fault: the message of step 4 closes by itself after some seconds, and **Show What to Know** goes with it; and two models added from the same view lie on top of each other until one is moved.

### E4: Show What to Know, and models side by side

Needs: as E3's. The game need not run, and nothing is put in it. A scratch Desk and a scratch project.

1. In the Desk view, click **New Level** and make `Side by Side`. In the Models view, click **Add a Model File...** and pick `box.glb` from this repo's `test/fixtures/models`.
2. Click `box.glb` in the list three times, without moving the view. Look: do three boxes stand beside each other, a metre apart, none inside another?
3. Select the first box and set **Scale** to `20` in Properties. Click `box.glb` in the list once more. The new box stands inside the big one, at the middle of the view or beside the small ones: something far larger than a model is not stepped out of.
4. Save. Open the scratch project's folder and choose **Add to Project** on `Side by Side`. In the Project view, right-click it and choose **Show What to Know**. A message says that the level is not baked yet.
5. Click **Bake Level** on its row, and wait until the message about it has closed by itself.
6. Right-click the level and choose **Show What to Know**. The Output panel opens at EDGEspace with this bake: when it was, the files' count, the place in the world, `Its 4 objects have ... points`, and that the mod needs ArchiveXL.
7. Run **Developer: Reload Window**, then choose **Show What to Know** again. The same lines show.

**Run by EDGEweb on 2026-12-30** (evening, REDbridge 0.25.0): all seven steps as expected. The three boxes stand a metre apart. The level baked in 11 s: 20 files, 386,880 points. The lines and their time were the same after the reload.

One finding, not a fault: a new level opens with the whole ground in view, about 3.5 km wide, so models of a few metres placed in it cannot be seen before zooming in. Mended the same evening (EDGEweb's call for the owner, as a small default): a level nobody has looked at opens at what stands in it and its arrival, no nearer than 75 m. **Frame all** still shows the whole ground. Test E5.

### E5: the opening view, and light and points on a solid

Needs: a scratch Desk. No project, no game, no REDcode. Built on 2026-12-30.

1. In the Desk view, click **New Level** and make `Close Up`. Look: is the arrival's yellow arrow in the middle, with the sun over the horizon? The strip at the bottom says `view 75 m`.
2. In the Models view, click **Add a Model File...** and pick `box.glb` from this repo's `test/fixtures/models`. Click `box.glb` in the list once. Do not zoom. Look: can the box, 2 m wide, be made out near the arrow?
3. In Properties, set **Shown as** to `Points and solid`. Click in the view and press F. Look: are the points whole round dots on every side in view, with the solid between them?
4. Set **Shown as** to `Solid`, and turn the view so that a side away from the sun shows. Look: is the box's top brighter than that side?
5. Click **Frame all**. Look: does the whole ground show, with its red walls?
6. Save, close the tab and open `Close Up` from the Desk again. The view is the one you left, the whole ground.

**Run by EDGEweb on 2026-12-31** (the build of 2026-12-30, 23:45): all six steps as expected, the looks of steps 1 to 5 too. Two notes, no faults:

- A few dots right on the box's outline are cut in half. They belong to the sides that face away.
- The first box stands on the arrival, since both are at the middle of the view. A click in its middle picks the Arrival, where F stops at 30 m; a click on its side picks the box, and F goes to 5 m.

### E6: the view goes to a model too small to see

Needs: a scratch Desk. No project, no game, no REDcode. Built on 2026-12-31.

1. In the Desk view, click **New Level** and make `Small Things`. In the Models view, click **Add a Model File...** and pick `box.glb` from this repo's `test/fixtures/models`.
2. Click **Frame all**, so the whole ground shows. Click `box.glb` in the list once. Look: does the view go to the new box, so that it can be made out?
3. Click `box.glb` once more, without moving the view. The second box stands beside the first, and the view stays where it is.
4. Click **Frame all** again and press Ctrl+Z twice. Both boxes go, and the view stays on the whole ground.

**Run by EDGEweb on 2026-12-31** by script: all four steps as expected. The view went from 3.51 km to 15 m within 0.6 s of the click.

One finding: the second box stood half hidden behind the first. The view looked at the box's middle, so the place on the ground under the middle of the view, where a new model goes, was behind it. Mended the same evening: the view looks at a small model's foot. Checked in the page (`preview.mjs --check`): a new model's place is then exactly where the last one stands, and it steps to the right from there, as the unit tests have it.

**Run again by EDGEweb on 2027-01-01** (d0c916e): all four steps as expected, and the second box stands to the right of the first, both in full view. The Desk's row counts the objects in the saved file, so it says 0 until the level is saved.

### E7: the Blackwall's two styles

Needs: a scratch Desk. No project, no game, no REDcode. Built on 2027-01-01.

1. In the Desk view, click **New Level** and make `Two Walls`. In the Level view, click **Boundary**: its row says `Blackwall, columns`, and Properties has **Its look** on `Columns of uneven height`.
2. Scroll out, then go near one edge, so the wall fills the view. Look: is it red, in columns of squares of uneven height, with a line along its foot and its top?
3. Set **Its look** to `Rows of dots`. The wall changes at once, the row in the Level view says `Blackwall, dots`, and the status strip counts twice as many points: 300,000 in place of 150,000.
4. Press Ctrl+Z: columns again. Press Ctrl+Y: dots again. Save, close the tab and open the level: dots.
5. Set **At the ground's edges** to `Nothing`. The wall goes, **Its look** goes from Properties, and the status strip says 0 points. Set it back to `Blackwall`: the dots are there again.
6. Switch **Cyberspace look** off. Look: does the wall still show red?

**Run by EDGEweb on 2027-01-01** (5719eb1) by script: steps 1 to 5 as expected. In step 6 the columns were light red, and the dots pink. Mended the same day: a dot's glow is three times its red, which ran over into pink there; both styles have the same red now.

One finding: panning with the right button opened VS Code's own Cut, Copy and Paste menu when the button was let go. The level's page has that menu off since then. **Looked at again by EDGEweb the same day** (b7a81f3): the dots are the same red as the columns, and a pan let go over the wall, the sky, a label or the ground opens no menu.

### E8: the Blackwall's glyphs in the editor

Needs: a scratch Desk. No project, no game, no REDcode. Built on 2027-01-01.

1. In the Desk view, click **New Level** and make `Glyph Edge`. In the Level view, click **Boundary**, and set **Its look** to `Columns of glyphs that scramble`. The row in the Level view says `Blackwall, glyphs`, and the status strip says 0 points: this wall has none.
2. Go near one edge from inside, so the wall fills the view. Look: are there columns of small red glyphs on dark panes, with the sky between the columns?
3. Watch for about 10 seconds without touching anything. Look: do single glyphs change, each at its own time, and then stay for a moment?
4. Click **Motion** in the tool bar, so it is off. The glyphs stand still. Click it again: they go on.
5. Go outside the level and look at it over the wall. Look: can you see the ground through the near wall, between the glyphs?
6. Switch **Cyberspace look** off. The glyphs still show red. Switch it on again.
7. Press Ctrl+Z: columns of points, and the status strip counts points again. Press Ctrl+Y: glyphs. Save, close the tab and open the level: glyphs.
8. Set the ground's size to `300` by `300` (click **Ground** in the Level view), and go near an edge. Look: are the glyphs smaller and closer together than in step 2?

**Passed by EDGEweb's run on 2027-01-02** (2d3562f) by script, all 8 steps, its pictures of steps 2 and 5 looked at here too. In 4.4 seconds of watching, most glyphs changed once to three times and a few never, each at its own time and for about a second. With **Motion** off nothing in the picture changed in 2.5 seconds.

### B1: the first visit to a level, in the game

EDGEspace for REDnode 0.1.0 with the level First Visit (`tools/bake/make-test-level.mjs`).

**First run (2026-12-29, by EDGEweb's session, REDnode 0.106.3, game 2.51; two of its pictures looked at here too): steps 1 to 5 and 9 to 13 passed.** The world places every piece: the sky, the sun, the ground's lines and the points. Enter took about 7 s. Leave gave back the exact spot and facing, both times. V stayed at full health, a save loaded inside the level left it cleanly, and the app's log has no error.

**The ring (steps 6 to 8) was wrong, and is mended in the bake:**

| Seen | Why | Mended |
|---|---|---|
| The ring was 10 m across, not 30 | The game's point material multiplies every place by its `WorldSize`, 0.3316. The bake did not know it | The bake divides by the number it reads in the material |
| A solid white ring, too bright | The same points on a ninth of the area; and the last chunk drew its few points about 15 times over | The size, and a chunk that is not full is now filled from the whole object. Enough: step 7 passed |
| V could not walk through it: its foot was 18 m up | The test level placed the ring as if its zero point were its middle; it is its foot | The ring stands on the ground |

**Second run (2026-12-29, 18:07, by EDGEweb's session, with the mended First Visit; its six pictures looked at here too): steps 6, 7 and 8 passed.** The ring is 30.1 m across, measured in a picture, and stands on the ground. From 60 m, 14 m and 5 m its points can be told apart and the sun shows through: no glare, and not faint. V walked through its rim on firm ground; close up each point is a small glyph, as in the game's own clouds. Leave was pressed at the end but not looked at again: it passed twice in the first run.

Needs: the pack's zip and the level's zip added in EDGEdeck and deployed **before** the game starts, since the game loads a new level only at its start. REDnode 0.92.0 or later, Codeware and ArchiveXL. The Cyberspace spike can stay in the game. No permission switch.

Before: load a save, stand V on a street in Night City, out of any vehicle, and make a new save there. **Do not save inside the level.** If anything goes wrong, load that save.

1. Press F10, open the launcher and switch on **EDGEspace**. Its window lists `First Visit` with **Enter**.
2. Click **Enter**. The screen goes black, and within about 15 seconds V stands in the level. The window says `V is in First Visit.`
3. Look: is there a sky that glows at the horizon and darkens upwards, with no city, no clouds and no stars of the game?
4. Look: is there a round orange sun low ahead, a little to the right?
5. Look: does the ground show as thin glowing lines on black?
6. Look: does a large ring made of points stand ahead of V?
7. Look: is the ring's brightness right, neither a white glare nor too faint?
8. Press F10 and walk to the ring and through it. V walks on firm ground, and passes through the ring's points (its rim is 6 m thick and stands on the ground).
9. Turn round and run away from the sun for about 700 m (two minutes), and 100 m on past the last line, where the unseen ground ends. V falls a little, the screen goes black, and V stands at the arrival again.
10. Press F10 and click **Leave**. V stands on the street of the start, facing the same way.
11. Click **Enter** again, then **Leave** again. Both work as before.
12. Look: was V unhurt all the time?
13. Click **Enter**. Then load the save you made before the test from the pause menu. V is on the street, and the window no longer says that V is in the level.

A failed look is a result too: write what it looked like instead. For step 2, note what the window says when the level does not load.

### B2: a level of many objects, in the game

EDGEspace for REDnode 0.1.0 (the same as B1's) with the level Many Objects (`tools/bake/make-test-level.mjs --level many-objects`). Passed on 2026-12-30, in two runs (below). The mended level is in the dev PC's game since that day.

29 objects with 1,743,977 points, in 7 chunks and 2 entities (run 1's build had 28, with 1,377,100 points in 6 chunks). It asks what B1 could not: whether many objects stand where the level has them, turned and sized right; whether small ones look right, now that a chunk draws only the points it has; and whether that many chunks run smoothly.

Needs: the level's zip added in EDGEdeck and deployed **before** the game starts. The app is there from B1. First Visit can stay in: the two are out of each other's reach. No permission switch.

Before: load a save, stand V on a street in Night City, out of any vehicle, and make a new save there. **Do not save inside the level.** The game may make an autosave there by itself (seen on 2026-12-30): do not load that one once the level is out of the game. If anything goes wrong, load your own save.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `First Visit` and `Many Objects`.
2. Click **Enter** beside `Many Objects`. V stands in the level within about 15 seconds.
3. Look down, about 12 m ahead. Look: do two boxes 2 m wide stand there, left and right, with a pyramid 1 m wide between them a little farther on?
4. Look: is the box on the right turned by 45 degrees, a corner towards V, and the one on the left square to V?
5. Look: are these three as bright as the first large box on each side behind them, neither a white glare nor too faint? (They have as many points a square metre: 100.)
6. Look ahead. Look: does an avenue of boxes 10 m wide run away from V, 11 on each side, those on the left turned a little and those on the right square?
7. Look: does a ring 20 m across stand over the start of the avenue, and a very large pyramid at its far end? And does one more box stand far off to the left (37 degrees from straight ahead, 2 km away; it looks small, about 3 degrees wide)?
8. Look up to the right. Look: does a pyramid 20 m wide hang in the air, about 40 m up?
9. Look: is the brightness right on all of them, near and far?
10. Press F10 and walk through the ring and 200 m down the avenue. Look: does everything stay where it is and stay whole, with nothing gone, flickering or in two places?
11. Look: does the game run as smoothly here as in First Visit? Write the frame rate if you can see it.
12. Press F10 and click **Leave**. V stands on the street of the start.

A failed look is a result too: write what it looked like instead. For step 5, say whether the small ones are brighter or fainter than the large ones.

**Run 1, by EDGEweb on 2026-12-30** (REDnode 0.106.3, dev PC; its pictures were looked at here too):

| Steps | Result |
|---|---|
| 1, 2, 3, 4, 8, 11, 12 | As expected. 97 frames a second, against 95 and 99 in First Visit. V came back to the spot of the start |
| 6, 7, 9, 10 | Not as expected, all from one fault. Up to about 130 m from V everything stands right. Farther off, points rise and stretch into tall columns; past about 200 m they all hang in a glare about 50 m up. From the arrival that takes boxes 5 to 11 of each row and the great pyramid. Each turns right as V comes near |
| 5 | Unsure: no glare and not faint, but the two small boxes are plainly brighter than the large ones. That is the level's own doing: it gives the small ones 200 points a square metre and the large ones 40. A later run needs the same number on both |

Nothing is misplaced in the files. The material does it by distance; test B2-FAR found the setting.

**The mend (2026-12-30):** Bake Level sets the material's `UnRevealTime` to -10. The level is built again with it, with the same points a square metre on the boxes step 5 compares, and with a box 2 km away, since a level can be kilometres wide. Run 2 needs steps 1, 2, 5, 6, 7, 9, 10, 11 and 12; steps 3, 4 and 8 have passed.

**Run 2, by EDGEweb on 2026-12-30** (REDnode 0.107.0, dev PC; its pictures were looked at here too): all nine steps as expected. Both rows, the ring and the great pyramid stand whole from the arrival, with no columns and no glare. The box 2 km away shows too, faint, small and whole. From the same distance the small boxes and the first large ones are alike in the size, spacing and brightness of their points. Nothing moved or flickered on a run through the ring and down the avenue. 98 frames a second, against 95 to 99 in First Visit.

### B3: solid objects, in the game

EDGEspace for REDnode 0.1.0 (the same as B1's) with the level Solid Objects (`tools/bake/make-test-level.mjs --level solids`). Built on 2026-12-30, mended on 2026-12-31 after run 1 and again after run 2. The steps are for the level of run 3.

20 objects. It asks whether a solid shows at all, in its own colours and with the light the editor draws; whether pictures are the right way round; whether points lie on a solid without being cut; and which brightness suits. Nothing lights an object in a level's darkness, so a solid glows by itself. A row of five crates on V's left tries other brightnesses.

Needs: the level's zip added in EDGEdeck and deployed **before** the game starts. The app is there from B1. No permission switch.

Before: load a save, stand V on a street in Night City, out of any vehicle, and make a new save there. **Do not save inside the level**, and do not load an autosave the game made there once the level is out of the game. If anything goes wrong, load your own save.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `Solid Objects`.
2. Click **Enter** beside `Solid Objects`. V stands in the level within about 15 seconds.
3. Look ahead, about 14 m. Look: does a row of five stand there, from left to right a crate, a box, a ring, a pyramid with points on it and a box with points on it?
4. Look: is the box a solid with smooth colours, blue-green at its foot and purple at its top, neither black nor a white glare?
5. Look: is the letter F on every side of the crate upright and the right way round?
6. Look: are the sides on V's right brighter than the sides facing V, on all five, and is the light on the ring smooth?
7. Walk round the crate, close by. Look: is it closed, with no side missing or see-through?
8. Look at the pyramid and the box with points. Look: are the points whole dots, with the solid showing between them?
9. Behind the row, to the left, stand two more crates, one turned a quarter and one an eighth. Look: are their bright sides on V's right too?
    - 9b. Behind the row, to the right, stands a crate of tiles. Look: does each of its sides show four letters F, two across and two up, all whole?
10. Look to the right, about 24 m off. Look: does a plain box 3 m wide hide a smaller box of points behind it, until V walks round it?
11. Look ahead again. Look: do a tower 24 m wide (left), a ring 30 m across with points on it (middle) and a pyramid 50 m wide with points on it (right) stand whole? And farther off, a tower at 700 m to the left and a pyramid 240 m wide, 2 km away, to the right?
12. Press F10 and run through the large ring. Look: does everything stay whole and in place, with nothing flickering?
13. Go back to the arrival and turn left. Five crates stand in a line, 16 m away, number 1 the farthest to the left, each brighter than the one before. Look: which one looks best beside the points and the ground's lines, and is it better than the crate of step 3?
14. Look: does the game run as smoothly here as in Many Objects? Write the frame rate if you can see it.
15. Press F10 and click **Leave**. V stands on the street of the start.

The line of step 13: the crate of step 3 at EV 0.01, 0.1, 0.25, 0.4 and 0.7 (step 3's has 0.5, between 4 and 5).

**Run 1, by EDGEweb on 2026-12-31** (dev PC; its pictures were looked at here too). The solids' material was `proxy_ad` at EV 3, and the line of step 13 had eight crates:

| Steps | Result |
|---|---|
| 1, 2, 3, 7, 8, 10, 11, 12, 14, 15 | As expected. Shapes, places and turns are right, nothing is see-through, and the solid does not cut its points. Near and far objects stand whole. 94 to 103 frames a second, against 95 to 104 in Many Objects |
| 4, 5, 6, 9 | Not as expected, all for one reason: the solids are black, the colour of the ground |
| 13 | Crates 1 to 3 (`proxy_ad` at EV 1, 2 and 4) are black, and 4 (EV 5) shows a faint F. 5 (`television_ad`) shows its colours on every side, with the bright side burnt out. 6 (`parallaxscreen`) is clear on its bright sides and nearly black on the others. 7 (`signages`) is a white glare. 8 (`metal_base`) glows on one side only |

Two more things from its pictures:

- Away from the middle of the screen, near points smear into short streaks with coloured edges. The letters on the crates have the same edges there, so it looks like the game's own lens effect, not the points. Not checked by turning that effect off.
- The large ring stands on the ground, so the way through it goes through its body. Nothing blocks V yet; it will once objects are walkable (B4).

**The mend (2026-12-31):** the pictures' colours were set beside what the bake had painted on each side. `television_ad` at EV 3 shows about 8 times the painted light, on dark sides and bright ones alike, and 8 is what EV 3 stands for. So at EV 0 a solid should look as the editor draws it. `parallaxscreen` makes bright sides about 3 times brighter and dark ones darker, so it would lose an object's shaded half. Bake Level uses `television_ad` at EV 0 now (`src/bake/materials.ts`). Run 2 needs steps 1, 2, 4, 5, 6, 8, 9, 9b, 11, 13 and 15; steps 8 and 11 because the solids could not be told from black in run 1.

**Run 2, by EDGEweb on 2026-12-31** (dev PC, the level with every solid at EV 0; its pictures were looked at and measured here too):

| Steps | Result |
|---|---|
| 1, 2, 15 | As expected |
| 13 | The line had EV -1, 0.5, 1, 1.5 and 2. At -1 the crate is black. At 0.5 it glows on every side, with the F whole and no halo: the best. From 1 on the lit side burns out and has a halo |
| 4, 5, 6, 9, 9b | Not as expected: at EV 0 every solid is black |
| 8, 11 | Shapes and points stand whole, but the solids cannot be told from black |

**The second mend (2026-12-31):** this material gives no light at EV 0 and below, which run 1's pictures could not show. At EV 0.5 its colours come close to the editor's: the lit red side 212,0,0 for the editor's 205,40,32, the dark blue side 8,36,72 for 6,39,75. Bake Level uses 0.5 now (`GLOW_EV.solid` in `src/bake/look.ts`). What happens between 0 and 0.5 is not known: the line of step 13 asks it. Run 3 needs the same steps as run 2.

**Run 3, by EDGEweb on 2026-12-31** (REDnode 0.107.2, dev PC, the level with every solid at EV 0.5; its pictures were looked at here too): all eleven steps as expected. The box goes from teal to purple, the F is upright on all four sides, each thing's right side is the bright one, and the tiles show four whole letters a side. The points lie whole on their solids. The tower, the great ring, the great pyramid, the tower at 700 m and the pyramid 2 km away all show their colours.

The crate of step 3, by side, beside the editor's numbers below: on V's right 239,155,0; facing V 65,19,3; at the back 13,66,116; on V's left 12,45,24. The line of step 13: at EV 0.01 the crate is all but black and at 0.1 dim; from about 0.25 the lit side is at its full colour, and none has a halo. 0.5 stays, since the shaded sides gain from it.

What the editor shows for the crate of step 3, by side (red, green, blue, 0 to 255): on V's right 214,120,17; facing V 75,13,9; at the back 14,52,97; on V's left 13,60,24. The letter F: 227,181,178 on V's right, 84,84,84 facing V.

### B4: walkable objects, in the game

EDGEspace for REDnode 0.1.0 (the same as B1's) with the level Walkable Objects (`tools/bake/make-test-level.mjs --level walkable`). Built on 2026-12-31. Passed the same day.

14 objects. It asks whether V stands on an object and is stopped by one, on slopes and stairs, on solids and on points, and whether an object that is not walkable still lets V through.

Needs: the level's zip added in EDGEdeck and deployed **before** the game starts. The app is there from B1. No permission switch.

Before: load a save, stand V on a street in Night City, out of any vehicle, and make a new save there. **Do not save inside the level**, and do not load an autosave the game made there once the level is out of the game. If anything goes wrong, load your own save.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `Walkable Objects`.
2. Click **Enter** beside `Walkable Objects`. V stands in the level within about 15 seconds. Close the overlay with F10.
3. Look ahead. Look: do three ways up stand side by side about 12 m away, each to a platform 2 m high: a ramp (left), stairs (middle) and a ramp of points (right)?
4. Walk up the left ramp onto its platform, and stand still there for 10 seconds. Look: does V walk up without a jump, and stand on the platform, neither sunk into it nor floating?
5. Walk on over the platform's far edge. V drops 2 m and lands on the ground.
6. Walk up the stairs in the middle, without jumping, onto their platform. Look: does V go up without getting stuck?
7. Walk up the ramp of points on the right, onto its platform. Look: do the points hold V, as the left ramp did?
8. Two crates stand farther right. Walk into the left one. It stops V.
9. Jump or climb onto that crate. V stands on it.
10. Walk into the right crate. V passes through it.
11. A ramp turned an eighth stands to the left of the first. Walk to its low end, the one nearest the arrival, and up it. V goes up.
12. Walk through the middle of the great ring ahead. Nothing stops V.
13. Walk into the ring's body, 8 m right of its middle. V is stopped by it or climbs on it, and does not pass through.
14. The great ramp stands ahead to the right, 20 m wide and 10 m high at its far end. Run up it, crouch, slide and jump on it, then come back down. **Do not go over its far edge**: the fall is 10 m. Look: does V stay on it the whole time?
15. Only if step 4, 6, 8 or 14 failed: three spares stand to the left of the turned ramp, two ramps and a crate. Walk up each ramp and into the crate. Write for each whether it holds V.
16. Look: does the game run as smoothly here as in Solid Objects? Write the frame rate if you can see it.
17. Press F10 and click **Leave**. V stands on the street of the start.

Where things are, from the level's middle (the arrival is at 0, -200; the level's middle is at -14000, -10500, 3000 in the world):

| What | Its middle, x and y | Height |
|---|---|---|
| Ramp, stairs, ramp of points | -8, 0 and 8; from y -188 (the stairs from -183) to -180 | 0 to 2 |
| Their platforms | -8, 0 and 8; y -178 | 2 |
| Crate that stops V, crate V passes through | 16 and 20; y -186 | 2 |
| Turned ramp | -20, -180; its low end is at -17, -183 | 0 to 2 |
| Great ring | 0, -140 | |
| Great ramp | 45, -150; from y -170 to -130 | 0 to 10 |
| Spares 1, 2 and 3 | -32, -40 and -48; y -184 | 2 |

The spares: 1 is the ramp with its entity's `simulationType` Static, 2 with its `filterDataSource` Collider, and 3 is a crate with a plain box as its shape, as the ground's.

**Run by EDGEweb on 2026-12-31** (17:39 to 17:43, game 2.51, REDnode 0.107.2, dev PC): all steps as expected; step 15 was not needed. No new save was made first. EDGEweb walked V with W from a few metres before each thing and read the height of V's eyes, which is 1.65 to 1.70 m above V's feet on flat ground. Its numbers were checked against the level here; its pictures were not seen here.

| Steps | What it saw |
|---|---|
| 4, 6, 7 | Up the ramp, the stairs and the ramp of points without a jump, onto platforms 2.00 m up. V neither sinks nor floats, and stands still for 9 s |
| 5 | Over the platform's far edge, down to the ground |
| 8, 9 | The left crate stops V 0.5 m before its face. With a jump V climbs it, and stands on it |
| 10 | V passes through the crate that is not walkable |
| 11 | Up the turned ramp |
| 12, 13 | Nothing stops V in the ring's middle; its body does, and V slides 0.6 m to the side |
| 14 | V runs, slides, crouches and jumps on the great ramp, each time at the right height over the slope |
| 16 | 37 to 38 frames a second, 38.8 in Solid Objects, with the game behind other windows |
| 17 | V came back to within 2 cm of the start |

### B5: the Blackwall, in the game

EDGEspace for REDnode 0.1.0 (the same as B1's) with the level Blackwall (`tools/bake/make-test-level.mjs --level blackwall`). Built on 2026-12-31. Not run yet.

V arrives in the middle of a ground 800 m a side, with a wall of red points 45 m tall along each edge, 400 m away. Each side has another look. It asks whether the wall shows from there, and which look is best.

| Side | Where, from the arrival | Its points |
|---|---|---|
| 1 | Ahead | Rows of dots, in the editor's red |
| 2 | On V's right | Rows of dots, 6 times as bright |
| 3 | Behind | Columns of uneven height, 6 times as bright |
| 4 | On V's left | Spread evenly, 6 times as bright |

Needs: the level's zip added in EDGEdeck and deployed **before** the game starts. The app is there from B1. No permission switch.

Before: load a save, stand V on a street in Night City, out of any vehicle, and make a new save there. **Do not save inside the level**, and do not load an autosave the game made there once the level is out of the game. If anything goes wrong, load your own save.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `Blackwall`.
2. Click **Enter** beside `Blackwall`. V stands in the level within about 15 seconds. Close the overlay with F10.
3. Look ahead, at side 1, and take a picture. Look: does a red wall stand on the ground there, whole, from corner to corner? Write how it looks.
4. Turn right three times, a quarter each time, and do the same for sides 2, 3 and 4.
5. Look: which side looks most like a Blackwall from here?
6. Go to each side's middle, to the crate that stands 20 m before the wall, and take a picture that has the crate and the wall in it. The crate is 4 m tall. Look: does the wall look good from close by too, about 11 times as tall as the crate? Write how the four differ.
7. Walk through one of the walls, no more than 50 m, and look back. Nothing stops V in this first build, and the ground goes on. Look: does the wall look the same from behind?
8. Look: does the game run as smoothly here as in Solid Objects? Write the frame rate if you can see it.
9. Press F10 and click **Leave**. V stands on the street of the start.

The level's middle is at -10500, -7000, 3000 in the world. The crates are 380 m from it: side 1's at y 380, side 2's at x 380, side 3's at y -380, side 4's at x -380. No side has to look right for this test to be of use: which ones do is the result.

**Run by EDGEweb on 2026-12-31** (20:01 to 20:05, game 2.51, REDnode 0.107.4, 3840 x 2160): all nine steps. The way in and out is right, the wall is whole, 45 m tall and the same from behind, and the level runs as smoothly as Solid Objects (36.6 to 39.1 frames a second against 38.8). The looks:

| From | What showed |
|---|---|
| 400 m, the arrival | **No side reads as a wall.** Each is a thin band of specks with the sky showing through. Side 1 is almost invisible; side 3 shows its columns a little, with gaps |
| 70 m | Side 3 reads at once as a Blackwall: glowing columns with a line along the top and the foot. Side 2 is a grid of small clusters, side 1 the same and dim, side 4 a starry sky |

**Found:** the points are too small. The clouds the bake copies have points of 9 mm (`ParticleSize` in their material; about 4 cm wide as drawn, 8 m away); the game's own Blackwall has 0.2. The bake sets it for the wall now, and a column's points stand evenly, so none has gaps. Test B6 has three sizes of it.

### B6: the solid Blackwall and its second looks, and no saves in a level, in the game

EDGEspace for REDnode **0.1.1** and the third build of the level Blackwall (`tools/bake/make-test-level.mjs --level blackwall`): the level of B5 with solid walls and larger points. Built on 2026-12-31. Half of it ran that evening, the steps on saves the day after (both below). (A second build, solid with B5's looks, was never in the game.)

| Side | Where, from the arrival | Its points |
|---|---|---|
| 1 | Ahead | Columns of uneven height, points about 4 times as large as B5's |
| 2 | On V's right | The same, 8 times as large, half as bright. What Bake Level makes until a look is picked |
| 3 | Behind | The same, 16 times as large, a quarter as bright |
| 4 | On V's left | Rows of dots, with the points of side 2 |

Needs: both zips added in EDGEdeck, in place of the app pack 0.1.0 and the first Blackwall level, and deployed **before** the game starts. No permission switch. Autosaves on in the game's settings.

Before: load a save, stand V on a street in Night City, out of any vehicle and out of combat, and make a new save there. Note the time. If anything goes wrong, load that save.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `Blackwall`.
2. Click **Enter** beside `Blackwall`. V stands in the level within about 15 seconds, and the window says `The game does not save while V is here. Leave first.`
3. Only when step 2's line about saves is there: close the overlay with F10 and press the quick save key (F5). The game does not save. Write what it says. Without that line, leave the key alone: the step has failed.
4. Open the game's menu. **Save Game** makes no save either. Write what it shows. Never pick a save that is there already.
5. From the arrival, 400 m from each side, take a picture of all four. Look: which of them read as a wall from here, whole from corner to corner?
6. Go 50 m before each side's crate and take a picture with the crate and the wall in it. Look: which side looks most like a Blackwall from here? Write how they differ, and whether the red stays red.
7. Walk V to the middle of side 1, past the crate and on into the red points. V is stopped there. Sprint, dash and jump at it: V stays inside.
8. Do the same at the middle of the other three sides, and in one corner. Take a picture of each side from right before it. Look: do the points still look good from there?
9. Climb a crate and jump from it at the wall. V stays inside.
10. Look: is V stopped at the points themselves, neither well before them nor behind them?
11. Stay in the level until 15 minutes after step 2. Open **Load Game**: no save is newer than step 2, no autosave either.
12. Load your own save of the start, with V still in the level. V stands on the street. Make a new save with **Save Game**: it is there.
13. Enter the level again, then click **Leave**. V stands on the street. Make a new save with **Save Game**: it is there.
14. Enter the level once more and end the game there. Start it again and load your own save. Make a new save with **Save Game**: it is there.

If the game still makes an autosave in step 11, write when, and what the window said then: the lock is there (step 3 shows it) but does not reach autosaves.

Steps 12 to 14 used the quick save key until 2027-01-01. On the dev PC all ten of the game's quick saves are in use, so one more would very likely write over an old one, and the owner's yes is to new saves only.

Which look is best is the owner's to say, from the pictures of steps 5, 6 and 8.

**Run by EDGEweb on 2026-12-31** (20:14 to 20:24), the level swapped into the running game, with the app 0.1.0. So step 2's line about saves could not show yet.

| Steps | What showed |
|---|---|
| 1, 2 | As expected |
| 5 | Every side reads as a wall from 400 m, whole from corner to corner. Side 1 is the brightest and the most broken; 2 and 3 are solid rows of columns, like a skyline; 4 is a grid of dots |
| 6 | Side 1: thin glowing columns. Side 2: the same, slightly thicker and more dotted. Side 3: separate square dashes. Side 4: clusters of dots in rows. The red turns pinkish white in the middle of a point |
| 7, 8 | V is stopped at all four sides and in a corner, walking, and sprinting with two jumps at side 3. V's eye stays 0.54 m before the points. A dash was not tried. From right before them the points are plain squares with a pink glow: good on sides 1 to 3, loose on side 4 |
| 9 | From the top of a crate, a sprint and two jumps at the wall: V stays inside |
| 10 | V stops at the points |

**The look, picked by the owner on 2027-01-01** (from the pictures, through EDGEweb): sides 1, 2 and 3 look the same there; keep side 3 (columns) and side 4 (rows of dots) as optional styles. The owner would also like the small glyphs of the wall to change, as if they scramble and unscramble. They do not: the points are plain squares that stand still.

**Steps 3 and 4 passed by EDGEweb's run on 2027-01-01** (the app 0.1.1, V in the level from 12:03): the window has the line about saves and the game says its saving is locked. The quick save key gives "You can't save right now.", and **Save Game** the same words, with no list. No save was written.

**Steps 11 to 13 passed in the same run:**

| Step | What showed |
|---|---|
| 11 | 15 minutes after Enter the newest save is still the one from before the level, 11:28. No autosave in between |
| 12 | A save from before loaded with V in the level: V stands on the plaza, no lock is left, the window lists the levels again, and a new save with **Save Game** is there |
| 13 | After **Leave**: the same spot and facing, no lock, and a new save is there |

**Step 14 passed the same afternoon:** the game was ended with V in the level and started again. A save from before loaded, V stood on the plaza, and a new save with **Save Game** was made. So nothing of the lock is left after a restart.

The owner said yes to these steps on 2027-01-01, to new saves only. EDGEweb has put the app 0.1.1 and the level in the game for them (seen in EDGEdeck on 2026-12-31).

Not in it: a load of a save that was made inside a level. None can be made with this build; the unit tests have that case.

### B7: a Blackwall whose glyphs scramble, in the game

The level Glyph Wall (`tools/bake/make-test-level.mjs --level glyphs`): B6's level, 800 m a side, with a crate 20 m before each side, and walls of our own small glyphs. Built on 2027-01-01, in the dev PC's game since 18:14 that day (`edgespace-glyph-wall-test-level`, EDGEweb's deploy), on the owner's yes. The owner's wish of that day: the glyphs of the wall change, as if they scramble and unscramble.

How: each glyph is a pane 0.9 m wide. All panes show places of one picture, which the television material plays as 32 frames. In the picture every glyph is whole for 14 to 24 frames and another one in each of the rest, each on its own clock.

| Side | Where, from the arrival | What it tries |
|---|---|---|
| 1 | Ahead | Columns of uneven height, 3 m apart, 10 frames a second, EV 1.5 |
| 2 | On V's right | Columns 1.5 m apart, 5 frames a second, brighter (EV 3), with only the glyph to be seen and no black pane behind it |
| 3 | Behind | Glyphs everywhere, 1.2 m apart, 10 frames a second, EV 1.5 |
| 4 | On V's left | The columns of points, style `columns`, each point with a large white F as the material's `Mask`: does a point show it? Nothing there changes by itself, as far as is known |

Needs: the app 0.1.1 and the level's zip, added in EDGEdeck and deployed **before** the game starts. No permission switch.

Before: load a save, V on a street, out of any vehicle and out of combat.

1. Press F10, open **EDGEspace**, and click **Enter** beside `Glyph Wall`. V stands in the level within about 15 seconds.
2. Look at side 1, ahead, from the arrival. Look: does it read as a wall from 400 m? Take a picture.
3. Go to 15 m before side 1. Take three pictures, half a second apart. Look: do single glyphs change, each at its own time, and then stay for a moment? Write if all of them change at once, if none does, or if what shows is no glyph at all.
4. The same at side 2. Look: does the sky show between the strokes of a glyph, or does each stand on a black pane?
5. The same at side 3.
6. At side 4, from 5 m: a picture. Look: does each point show an F, or is it a plain square? Which way up is it?
7. Look: which of sides 1 to 3 looks best, near and from 400 m? Too bright, too dark, too fast, too slow?
8. Walk into each side. V is stopped there.
9. Click **Leave**. V stands on the street.

**Run by EDGEweb on 2027-01-01, 20:02 to 20:06** (app 0.1.1, REDnode 0.107.6), all 9 steps:

| Step | Seen |
|---|---|
| 1, 8, 9 | Passed: in the level within 15 seconds, V stopped half a metre before all four sides, and back where they stood |
| 2 | Passed: side 1 reads as a wall from 400 m, a dim one, the faintest of the three |
| 3 | Passed. In 14 seconds of film every glyph changed, each at its own time and never all at once, and then stood still: half of them for 1.7 seconds or more |
| 4 | The glyphs change as at side 1, slower. **Not see-through:** each glyph stands on a dark pane, and the sky shows only between the columns |
| 5 | Passed, with dark panes here too |
| 6 | **Plain squares, no F:** the clouds' `Mask` does not show on the points. So points cannot be glyphs this way |
| 7 | EDGEweb's pick, near and far, is side 2: bright, close columns, an uneven top, and a calmer pace. Side 3 is an even dark band from afar, side 1 too thin. None is too bright. The owner has the last word |

Also seen: a fine red line along the edge of some panes at sides 2 and 3, now and then.

What was behind it, from the files: the solids' material can be see-through, but a material of ours had its mask switched off (`enableMask` 0), so its `AlphaThreshold` did nothing. The red lines are as wide as a whole pane, so they are thought to come from panes that show a glyph at the edge of a frame, where the picture's place jumps; no pane does since. Both are mended in the second build, and not seen in the game yet.

### B8: the glyph wall, see-through between the strokes, in the game

The level Glyph Wall again, its second build of 2027-01-01 (`tools/bake/make-test-level.mjs --level glyphs`). All four sides have glyphs that scramble, 5 frames a second, EV 3.

| Side | Where, from the arrival | What it tries |
|---|---|---|
| 1 | Ahead | Columns 1.5 m apart, see-through between the strokes (`AlphaThreshold` 0.1) |
| 2 | On V's right | The same with `AlphaThreshold` 0.35: may be sharper near, and may fade or go from afar |
| 3 | Behind | Glyphs everywhere, 1.2 m apart, see-through (0.1) |
| 4 | On V's left | Columns 1.5 m apart on dark panes: B7's side 2, for comparison |

Needs: the app 0.1.1, and the second build in place of the first, deployed in EDGEdeck **before** the game starts. No permission switch.

Before: load a save, V on a street, out of any vehicle and out of combat.

1. Press F10, open **EDGEspace**, and click **Enter** beside `Glyph Wall`. V stands in the level within about 15 seconds.
2. From the arrival, take a picture of each side. Look: does each read as a wall from 400 m? Write if one is fainter than side 4, has holes, or is gone.
3. Go to 15 m before side 1. Take a picture. Look: does the sky show between the strokes of a glyph?
4. The same at side 2. Look: are its strokes cleaner or more ragged than side 1's?
5. The same at side 3.
6. The same at side 4. Here each glyph stands on a dark pane.
7. At sides 1 and 4, film about 10 seconds. Look: do the glyphs scramble, and is there any fine red line along a pane's edge?
8. Walk from side 1 back to the arrival, looking at it. Look: does it flicker, or do its glyphs come and go on the way?
9. Look: which side looks best, near and from 400 m?
10. Click **Leave**. V stands on the street.

For step 8, start a few metres to one side: the crate stands between the wall's middle and the arrival, and V stops at it.

**Passed by EDGEweb's run on 2027-01-02, 10:58 to 11:08** (app 0.1.1, REDnode 0.108.0), all 10 steps; its sheet of the four sides looked at here too.

| Steps | Seen |
|---|---|
| 2 | All four sides read as a wall from 400 m, without holes. Side 1 is as bright as side 4, side 2 the faintest, side 3 an even bright band. Sides 1 to 3 are pinker than side 4: the blue sky shows through them |
| 3 to 5 | See-through: the sky and the horizon show between the strokes, with no pane. Side 2's strokes are no cleaner than side 1's |
| 6 | Each glyph on a dark pane, as in B7 |
| 7 | The glyphs scramble one by one. No red line on any pane's edge, in 13 seconds of film at each side |
| 8 | 262 m walked backwards: no flicker, and no glyph comes or goes |
| 9 | EDGEweb's pick is side 1: see-through, bright, an uneven top. A threshold of 0.35 gains nothing near and costs brightness from afar |

Also seen, once: red curved streaks on the floor at side 3, six seconds after V was moved there. They look like the glyphs' glow smeared by the move; the other sides had none.

### B2-FAR: what lifts far points, in the game

EDGEspace for REDnode 0.1.0 with the level Far Points (`tools/bake/make-test-level.mjs --level far-points`). Built and run on 2026-12-30.

Twelve boxes alike, 30 m wide, stand side by side 400 m ahead of V: six on each side of the bright line down the middle of the ground. Each has one setting of the points' material changed. A box that stands whole from there shows the way to mend the fault.

| Box, from the left | What is changed |
|---|---|
| 1 | Nothing: as Bake Level makes it |
| 2, 3 | `UnRevealTime` -1 and -10. The game's own reveal of a cloud takes this from 1 to 0, so it is the first suspect |
| 4 | `Displace01` and `Displace02` 0 |
| 5 | `GlobalNoiseScale` 0 |
| 6 | `StretchMul` and `StretchMax` 0 |
| 7 | `WarpLocation` 0 |
| 8, 9 | `DissolveGlobalTime` 0 and 3 |
| 10 | `trans_extent` 1000 |
| 11 | Places 10 times smaller, on a cloud drawn 10 times larger |
| 12 | 4, 5 and 6 together |

Needs: the level's zip added in EDGEdeck and deployed **before** the game starts. The other two levels can stay in. No permission switch.

Before: as B2's.

1. Press F10 and switch on **EDGEspace** in the launcher. Its window lists `Far Points`.
2. Click **Enter** beside `Far Points`. V stands in the level within about 15 seconds.
3. Look ahead, without moving, and take a picture. For each of the twelve places, from left to right, write one of: a whole box on the ground, lifted (columns or glare), nothing there, or something else.
4. Press F10, walk 200 m ahead along the bright line, and take a picture. Write the same for each place.
5. Walk on until the row is about 60 m ahead. Look: do all twelve stand on the ground as whole boxes of the same size and brightness? Write which does not, and how it differs.
6. Write the frame rate at the arrival, beside First Visit's 95 to 99.
7. Press F10 and click **Leave**. V stands on the street of the start.

No box has to look right for this test to be of use: which ones do is the result.

**Run by EDGEweb on 2026-12-30** (REDnode 0.106.3, dev PC; its seven pictures were looked at here too). All steps ran. 89 frames a second, with 12 chunks.

| From | Whole boxes on the ground | Lifted, columns or glare | Not seen |
|---|---|---|---|
| 400 m | 2, 3 | 1, 4 to 9, 11, 12 | 10 (the sun covers part of its place) |
| 200 m | 2, 3 | 1, 4 to 9, 11, 12 | 10 |
| 60 m | 2 to 9 | 1, 11 and 12, which are 220 to 265 m off to the sides | 10, 175 m off |

So `UnRevealTime` is the setting, and -1 is as good as -10 up to the 450 m seen here.

### E1 and E2: first run, by script (2026-12-15)

Run by EDGEweb's session in a trial EDGEkit: EDGEspace 0.1.0 packed from a scratch clone at 9eaeca7, `EDGESPACE_DESK` and `EDGE_LIBRARY_CONFIG` on scratch folders, a scratch project, REDcode and REDbridge off. Real mouse drags, wheel and keys reached the page; the extension host's log had no error from EDGEspace. It was the editor's first run inside VS Code.

| | Result |
|---|---|
| E1, 36 steps | All ran. 31 as expected or with small differences; the five looks (3, 6, 13, 22, 30) have pictures and wait for the owner; step 36 was done another way (the file changed by script, Reveal read in the menu and not pressed) |
| E2, 22 steps | 19 ran as expected. Steps 15, 17 and 22 were stopped at their question, since they move files to the real Recycle Bin: each question showed with the right words. Step 5's Reveal was not pressed |

The owner's answers to the looks, from EDGEweb's results page (2026-12-16):

| Look | Question | Answer |
|---|---|---|
| E1 3 | Does the ground read as a sparse grid of thin glowing lines, not as a field of dots? | Yes |
| E1 6 | While you zoom out, do the sky, the sun and the red wall stay whole, with no flicker and nothing cut off? (stills at 3.51 km, 19.7 km and 60 km) | Yes |
| E1 13 | Does the editor stay usable while the points are made? | Taken off that page on 2026-12-26: the points are made in about 0.2 s, too short for a picture. Judged live in the hand test |
| E1 22 | With the look on, do the points glow against the dark, and does the look off show the same level plainly? | Yes (2026-12-29) |
| E1 30 | Is the Blackwall a tall translucent red wall with a pattern of glowing dots, seen from near, and still a clear red edge from far away? | Yes (2026-12-29) |
| The sun below the horizon (2026-12-18's check) | Does a sun set to the horizon show as half a disc resting on the horizon line? | Yes (2026-12-20) |
| The buttons' shared states (2026-12-19's check) | Do the tool bar's buttons show yellow when pointed at and stay yellow only while switched on? | Yes (2026-12-20) |

Found, and what was done:

| Step | Seen | Done |
|---|---|---|
| E1 7 | After Frame or F the arrival's label stayed where it was before the jump, about 160 px from its marker, until the view next moved | Fixed on main: labels were placed with the camera's matrices of the frame before (the renderer brings them up to date only when it draws); the page now does it before placing them. Checked again by script the same night on 0a13827: right after Frame all, and after F on the selected arrival, the label sits at its marker, and a picture 1.5 s later is the same |
| E1 10 | The box's top reads white to pale lilac at 2 m, not magenta; at 40 m the magenta is clear | Open: the height colour of a small object |
| E1 13 | "Making points..." showed for about 0.2 s at 1,048,576 points, too short to picture | The look's question stands for the owner; the step may need a heavier model |
| E1 32 | The refusal names the field as `ground.size[0]` | Built on 2026-12-24: a refused change names the field in the form's words ("the ground's X size must be from 10 to 16000"). Seen by script the same night on 512c0d5: refused, the box back at 2000, the file unchanged; but the notice's one line was cut off before the limits. Its opening words are shorter since ("Not changed: ..."), not seen on screen |
| E1 34 | The tool went back to Select from Move at a reopen | Open: decide whether the tool is kept |
| E2 19 | The Project view's path starts with a lowercase drive letter | Built on 2026-12-24: Copy Path writes the drive letter large. As expected by script on 512c0d5 |
| Tool bar | A button just clicked keeps a focus outline that looks like "on" (Snap to ground, Cyberspace look, Motion, Frame) | Open: the outline should not read as on |
| Labels | The mouse wheel does nothing while the pointer is over a label | Fixed on 2026-12-24: the label passes the wheel on to the view. Checked by script in the page (`preview.mjs --check`): the same turn of the wheel did nothing on the old build and zooms on the new one. In EDGEkit on 512c0d5 it zooms both ways |
| Points and solid | From straight above, a darker four-sided patch on the box's top | Open, not looked into |
| New zip line, Link | They land at the middle of the view on the ground, which may be behind an object, so only the label shows | Open |
| Library | `source/library.json` lists only the level's json under files, not its models | Open: to check against what the Library should hold |
| Cyberspace look | Once read off when on was expected; not repeatable, possibly the script | Not followed |
| The sun below the horizon (a check by script on 2026-12-17, at 0a13827) | The sun's height takes 0, -2 and -10 and refuses -91 with a message, and undo steps back. But the disc is never cut by the ground: it stays a whole circle and only moves down, at -10 a whole disc below the horizon. The Level view's row says "-10° up"; the field is "Height, degrees" while the message says `sun.elevation`; the toast cuts the message short | Open: the owner wants a sun that can sit half under the horizon, so the part below must be hidden (nothing solid is drawn there: the ground is a sparse grid). Built on 2026-12-18 at the owner's word, ahead of the polish: the sun's card is cut at the eye's own level, where the sky's horizon is (its shader drops what lies below), and the row reads "10° below the horizon". Typecheck, build and the 47 automated tests pass. Checked by script on 2026-12-18 on that build: at 0 the upper half of the disc rests on the horizon line with the halo cut on the same line, at -2 a small cap with a faint glow, at -10 nothing; the rows read "0° up", "2° below the horizon", "10° below the horizon"; from 11.7 km out and tilting down the half disc stays on the sky's horizon band and the cut never crosses the ground. The owner's look at the pictures is open. The message's field name and the cut toast stay with the polish |

### E1, E2 and E3: the second run, by script (2026-12-28)

Run by EDGEweb's session on 1fe8942 (EDGEkit's copy of the package) in the installed EDGEkit 1.143.4, on scratch folders. E3 ran beside the real REDcode (9616ed3) and REDbridge 0.25.0, with the game's files only read. Nothing was packed or installed. A run by script is not the owner's hand test.

| | Result |
|---|---|
| E1, 36 steps | As expected but for step 2, where the sun was not in the opening view. The five looks (3, 6, 13, 22, 30) were not judged. The label after Frame all (7) and the refusal's words (32) are right now |
| E2, 22 steps | As expected (step 5's Reveal read in the menu, not pressed). Steps 15, 17 and 22 went to the Recycle Bin for the first time. From a `subst` drive they failed with a message and lost nothing; by the folder's real path they worked |
| E3, 8 steps | As expected, the first time with the real REDcode and with its words read: the first bake took 3.2 s (17 files), the second 1.9 s |
| The filter's two rules, 6 steps, and the refusal notice | As expected. The notice fits on its line. Step 2 could not be done as it was written, since the filter hides the Sun row: rewritten |
| The book in the top header, steps 1 to 3 | As expected |

Found, and what was done the same day (b692dac), and seen by script in EDGEkit that day as mended, all seven checks:

| Seen | Done |
|---|---|
| E1 2: a new level opened with its back to the sun, looking down | It opens towards the sun, low enough to have the horizon in view. Frame all may go as low too. Seen in the picture `first.png` of `preview.mjs` |
| The Rotate ring turned about twice as far as the pull (45 degrees gave 103 and 94) | The turn follows the pointer round the ring. Four pulls in `preview.mjs --check` turn by exactly the angle pulled; the page before turned 95 for 45 |
| A refused change to an object named the file's field (`objects[0].scale`) | "the object's scale must be above 0", and the same for markers and zip lines. Unit tested |
| The Level view said "None" for no boundary, the form "Nothing" | Both say Nothing |
| Every Desk row's hover said "in no project yet", also when a project had it | "On the Desk, outside any project: a project has a copy of its own." |
| The empty Project view's text was cut at a long path | It names only `source/raw/edgespace` |
| Two warnings were cut on their one line (E1 25, E2 6) | Shorter |
| Bake Level said that the level stays as it is, though the first bake writes its spot into the level's file | The question says that what you made stays as it is, and the page behind Show What to Know says that the spot is kept in the level's file |

The recheck gave two more, mended after it (checked by script in the page, and seen as mended in EDGEkit that night, below):

| Seen | Done |
|---|---|
| Sliding with the right button took the camera under the ground (from 34 m above to 388 m below), and the ground showed from beneath | A slide stops at the ground, or at the lowest thing the level has under it. `preview.mjs --check` slides far down from two heights and stays above |
| With the camera almost level with the ring, a turn was only near the pull (90 degrees gave 88, 160 gave 115). F on a small thing leaves the camera that low | The exact way now holds from half that height up, so also after F: four pulls from there turn by exactly the angle pulled. Lower still, the ring is nearly a line and the pull along it counts, as before |

### E1, E2 and E3: the last open steps, by script (2026-12-28, the evening)

Run by EDGEweb's session on bc00836 (EDGEkit's copy of the package) in the installed EDGEkit, beside REDcode ec948d7 and REDbridge 0.25.0, on scratch folders, the game open. All as expected, so every step of the three tests has passed. The pictures of steps 22 and 30 were looked at here too.

| | Seen |
|---|---|
| E1 13 (look) | Yes. "Making points..." shows for 0.15 to 0.22 s, the longest frame then is 47 ms, and the view keeps turning while dragged. Two single slow frames (0.20 s and 0.75 s) came outside the making; the cause was not looked for |
| E1 22 (look) | Yes. On: the points glow on near-black. Off: the same level in flat colours on grey |
| E1 30 (look) | Yes. Near: a tall see-through red wall with a pattern of dots. At 3.5 and 8.3 km: a clear red edge all round |
| E1 36 | Reveal opens the level's folder with its file selected. The red line comes with format 2 and goes with 1 (the file changed by a script, not in Notepad) |
| E2 5 | Reveal opens the copy's folder, its file selected, `models` beside it with the three GLB files |
| E3, 8 steps | The first bake took 5.2 s with the game open (17 files), the second 2.7 s with the same content. Cancel changed nothing. Remove took the row, the level's folder and the baked files; the Desk's copy stayed. The note in the `.archive.xl` is one valid line, and its name, spot and arrival are the level's |
| The slide | Stops above the ground: from 34 m at 11 m, from 1,813 m at 1,791 m. From straight above at 3.5 km the ground slides out of view; never seen from beneath |
| The turn after F | A pull of 90 degrees turned 90.02 and 89.98, of 160 turned 160.04 and 159.97; on a 2 m box 90.15 and 160.32 |

### The buttons' shared states: checked by script (2026-12-19)

EDGEfx's button states were taken as they are on 2026-12-19 (58ab327; `src/webview/buttons.ts`, `tools/take-buttons.mjs`), at the owner's word for every EDGE tool. EDGEweb's session checked them by script that night on that build, in the REDnode HUD theme:

| Step | Result |
|---|---|
| Pointed at | Border and text turn the accent yellow with a faint fill, and go back when the pointer leaves |
| Clicked | `hit` is added at the click and removed 108 ms later, with the stronger fill; afterwards the button is at rest with no outline, though it has the focus |
| On and off | Snap to ground, Cyberspace look and Motion: yellow border and text while on, plain grey while off |
| Keyboard focus | A 1 px outline set 2 px off the button, in the theme's focus colour. The REDnode HUD theme's focus colour is the same yellow, so there focus and "on" share a colour (the ring is set off from the button); in Default Light Modern it is blue |
| Properties | The one button a waypoint's form has, Remove the marker, is red at rest and yellow when pointed at; its click flashed while the button was still in the page |
| Cannot be used | Not testable: no button was disabled |
| A light theme | The accent turned dark olive and the pointed-at fill near white on the always-dark tool bar, hard to read. Fixed in 79b09da: the level's page keeps the bright accent and its own dark for the fills in light themes too. Checked again by script at 8de8d09 in Default Light Modern: the level page's buttons read the same as in the REDnode HUD theme (yellow border and text, the dark faint fill); the Properties form keeps the theme's darker accent, as meant. Its Remove button was not pointed at in that run |

Also seen: Remove the marker removes at once with no question (Undo brings it back). The owner's look ("Do the tool bar's buttons show yellow when pointed at and stay yellow only while switched on?") is open.

### The views' Filter: checked by script (2026-12-20)

A Filter in the Desk, Project, Library, Level and Models views was built on 2026-12-20 (5ee10a5), by the owner's rule for every EDGE tool's browsing views. EDGEweb's session ran it by script that night on all five views (a development build in EDGEkit, scratch folders, the HUD theme): 46 things as expected, 5 not.

As expected on all five: the funnel "Filter..." in the header, the box holding the words in place, one word, two words in either order, a word with no match ("The filter "zzz" hides all 6 levels. Clear the Filter to see them.", no welcome text), Clear the Filter only while one is on, the filter still on after leaving the view and coming back, the Library's tree kept, an empty answer clearing it, and no funnel on Properties.

| | Not as expected | Done |
|---|---|---|
| 1 | Desk, Project, Library: the whole path on disk was matched, so a word in a folder above the view ("work", and for a player "data", "local", "desk", the user's name) or a file ending ("json", "glb") kept every row | Mended in 68dd3de: only the level's name and its own folder's name are matched (in the Library its place too), and a model by its file name without the ending. Tested |
| 2 | Desk folded with a filter on: the header says only "Desk" | Waits for the owner's look |
| 3 | Project: a level kept for one of its models did not open when its row was already on screen | Mended in 68dd3de: such a row has an id of its own under that filter, since VS Code keeps a row's open state by its id. Not seen since |
| 4 | Project: a level once opened by a filter stayed open under the next filter and after Clear | The same mend |
| 5 | Level: an error in the extension host's log ("Failed to resolve tree node for element 1/group:zips") when a level came to the front with a filter on and its selection hidden by the filter | Mended in 68dd3de: a row the filter hides is not shown from the editor's selection |

A second look by script on 68dd3de the same night: the four mends hold on screen (26 things as expected), and four more points came out, mended in 6099596. A third look that night found all 17 checks as expected: the Desk and the Library hide every row for "edgespace", "asset" and "space" and still find a level by its id; Models keeps its welcome text and button in a level with no models; five filters are still on after Reload Window and after a restart on the same folder, and nothing is left in the workspace's state once they are cleared.

| | Seen | Done |
|---|---|---|
| a, b | Desk and Library: "edgespace", "asset" and "space" kept every row, since a level's own folder there is named `<id>.edgespace.asset` | The folder is matched by its id alone. Tested |
| c | Models in a level with no models, a filter on: only the line 'Filter "tower" is on.', no welcome text and no Add a Model File... (VS Code shows a view's welcome text only while the view has no message) | A view with nothing of its own gets no line under a filter, so its welcome text and buttons show. Tested for the message |
| d | No filter survived Developer: Reload Window | Each view's words are kept in the workspace's state and are on again after a reload |

Open rows after a filter (EDGEfx's finding, passed on by EDGEweb on 2026-12-20): VS Code forgets whether a row was open once a filter has hidden it, and draws it again at its first state. Read in EDGEspace's code, not seen on screen: the same would happen here to a project level opened by hand (it would come back closed), a Library folder folded by hand (back open) and a folded group in the Level view (back open). Mended the same night without a look: the Project, Library and Level views keep what was opened or folded by hand themselves, from the tree's own expand and collapse events, and give it to a row that returns. To look at in the next run: open a project level by hand, filter it away, Clear the Filter: it is open again; fold a Library folder and a Level group, filter them away and back: still folded.

Smaller, from the first run: a group under a filter showed its full number (now "1 of 3"); a level with no models and a filter on lost its welcome text and its Add a Model File... button (now the welcome text waits only when the filter is what emptied the view); the filter belongs to the view and stays on when another level comes to the front; at rest the only mark is the line under the title. The owner's answers on EDGEweb's results page (2026-12-26, passed on by EDGEweb): that line is a clear enough mark; a folded view need not show a filter; and whether the short Level and Models lists keep the funnel is left to EDGEspace, with a note of any view that goes without. Decided the same day, with the owner's yes: Models goes without its Filter (a few files: clutter), Level keeps it. So the runs above on five views are now four.

A fourth look by script on 2026-12-24 (EDGEweb's nightly run, commit 9a30765 as a VSIX in the installed EDGEkit, scratch folders, the level Neon Tower), all as expected:

| What | Seen |
|---|---|
| One Clear button | In all five views it wears the clear-all icon, sits directly right of the funnel and is gone after its click |
| Rows opened or folded by hand | A project level left open, a Library folder left folded and a Level group left folded are so again after a filter and Clear (75bbf41, its first time on screen) |

The same look found that a folded group hides its match: Markers folded and the filter "waypoint" said "1 of 12 rows shown" with only "Markers 1 of 3" on screen. Mended the same night, in the Library's folders too: a row the filter keeps only for what is in it is open while the filter is on, and is back as it was left after Clear. Unit tested, and as expected by script the same night on 512c0d5: Markers and the Library's Towers open for a filter and fold again after Clear, and the filter "markers", the group's own name, leaves Markers folded. Open, small: with that last filter the line says "3 of 12 rows shown" while only the folded group is on screen.

Two rules for every tool's views, the owner's answers on EDGEweb's results page (2026-12-25, passed on by EDGEweb), built the same day and unit tested, and as expected on screen by script on 2026-12-28. The second rule in full, as the owner settled it that day: a row folded while filtering stays folded, even if the filter's words change or it is cleared, until a new filter finds something inside it.

1. In each of the four views with a Filter (Desk, Project, Library, Level), press the funnel and type a word. Look: is the funnel filled while the filter is on, in the same place, and an outline again after Clear the Filter?
2. Level view: filter "waypoint" (a word that is in Markers' rows, not in its name). Markers is open. Fold it by hand, then change something in the level: Markers stays folded. (The filter hides the Sun row: click **Sun** before you filter, and change its height in Properties.) Clear the Filter: it is still folded.
3. The same in the Library (a folder, filtered by the name of a level in it) and in the Project view (a level, filtered by the name of one of its models).
4. Changed words, no Clear: filter "waypoint", fold Markers by hand, then press the funnel and change the word to one that is in another of Markers' rows. Markers is still folded. The same with Markers folded before the first filter came on: the filter opens it, fold it, change the word: still folded.
5. Clear the Filter, then filter by the same word again: Markers is open, so the match shows. Clear the Filter: it is folded again.
6. Fold Objects, with no filter on. Filter by a word that is only in Markers' rows, then change it to one that is only in an object's name: Objects is open.

The owner's look, step 1 (2026-12-28, on EDGEweb's results page, passed on by EDGEweb): is the funnel filled while the filter is on, and an outline again after Clear the Filter? "Yes".

### The book in the top header (2026-12-22)

Asked by EDGEkit's session at the owner's word, through EDGEweb: a book in the tool's top side bar header (`viewContainer/title`) that opens the tool's front page. A tool with several views has only the "..." menu there in VS Code; EDGEkit (its main at 6b5845e, out with its next release) lets the 15 EDGE extensions add to their own header. Built: the command `edgespace.openWiki` ("Open the EDGEspace Wiki", `$(book)`) opens the docs front page with `vscode.env.openExternal`, since EDGEspace has no wiki section yet (point it at the wiki when one comes); the entry names only `workbench.view.extension.edgespace`. No `enabledApiProposals`, so publishing is unchanged. VS Code does not show that book and calls the entry an error of the extension, so since 2026-12-24 the entry is not in `package.json`: only the copy for EDGEkit has it (`npm run package:edgekit`, and Open VSX at a release). F5 does not show the header's book, in EDGEkit either. Each view's own book stays. Typecheck, build and the 53 tests pass. Not seen on screen: it needs EDGEkit's next release or a build from EDGEkit's session.

The same day, at the owner's word to EDGEkit (passed on by EDGEweb): every book opens its page in a tab of the editor's own browser (`workbench.action.browser.open` with the URL), and in the system browser only where the editor has none. Both books (the header's and the Desk's) go through it, with VS Code's Simple Browser as a middle step (EDGEhack's, from the owner's test of EDGEhack on 2026-12-22, where the integrated browser opened from a tool's books). Not seen on screen in EDGEspace. If a book seems dead, look in the renderer log for "Extension host ... is unresponsive" before counting a failure (the owner's first click on EDGEhack's book only showed "Activating Extension"; a second worked); Developer: Show Running Extensions names the slow extension. A test VSIX shows only after Developer: Reload Window, and in EDGEkit a test VSIX needs a version above the copy built into EDGEkit.

Run by script on 2026-12-24 (EDGEweb's nightly run, 9a30765, the installed EDGEkit): with the copy for EDGEkit the book "Open the EDGEspace Wiki" is in the top header and opens the docs front page in a tab of the editor (steps 1 and 2 as expected). With the plain copy there is no book in the header and no `viewContainer/title` error in any log; a second run on 512c0d5 found the same in plain VS Code 1.151.1, with no error notice (step 4, with the packaged copy installed; F5 itself was not tried). Step 3 could not be done at first: the Desk's own book was only words in its "..." menu. Since 512c0d5 it is a book at the end of the Desk's header, as in the other tools, and opens the docs in an editor tab (as expected in the second run).

Before: run `npm run package:edgekit`. In EDGEkit (its next release, or a build of its main from 6b5845e on), run **Extensions: Install from VSIX...**, pick `dist/open-vsx/edgespace-<version>.vsix`, then run **Developer: Reload Window**.

1. In EDGEkit, open the EDGEspace side bar. Look: is there a book in the side bar's top header, beside the "..."?
2. Press it. Look: does EDGEspace's docs front page open in a tab of the editor (not the system browser)?
3. Press the Desk view's own book. Look: does it open the same way, in a tab?
4. In VS Code, with this repo open, press F5. No error about `viewContainer/title` shows. Open the EDGEspace side bar in the new window: there is no book in its header, and the views work as before.

The owner's looks (2026-12-28, on EDGEweb's results page, passed on by EDGEweb): steps 1, 2 and 3, each "Yes". Step 4 is as expected by script; F5 itself was not tried.

## The spike

The spike's steps and every run's result are in its notes, [spike/NOTES.md](https://github.com/Edgemodders/EDGEspace/blob/main/spike/NOTES.md). They run in the game on the dev PC. What they showed is in the [design](design.html).

| Test | For | State |
|---|---|---|
| ES3 | A point cloud of our own, a metal piece and a stand-in sun, the first poses | Passed 2026-12-13 |
| ES5 | The second jack-in spike: the tub's fit, chairs, the solid tub | Passed. The tub fits: the owner, 2026-12-14. The chairs and the solid tub (steps 7 and 8): **passed by EDGEweb's run on 2026-12-28** (0.10.16, REDnode 0.105.3, game 2.51). Both chairs fit V, and the solid tub does not push V out. The chair pose ends by itself within about 7 s, so a door on a chair needs a pose that holds. Step 6 (other tub poses) was not run again: the owner chose Ice tub 1 |
| ES6 | The door: a "Jack in" choice near the tub | Passed 2026-12-14 |
| ES7 | The trip: the tub, the cover, the room, and back | Run by the owner on 2026-12-14: the whole trip ran in and out. Run again by EDGEweb on 2026-12-28 (0.10.16, REDnode 0.105.3, game 2.51), four trips: steps 0, 1, 5, 7 and 8 as expected. Steps 3, 4 and 6 failed or were unsure, since the game's warp was over before the swap. Step 2, the ice sound: **passed by EDGEweb's run on 2026-12-29** (0.10.16): the game accepted the sound and loaded its recording as V got in; read from the trace, nobody has listened for it. **Steps 3, 4 and 6 passed by EDGEweb's run on 2026-12-29** (0.10.18, REDnode 0.106.3, three trips): a black sheet hides the swap both ways, and the polished floor is there. Still to better, in the notes: the street's paving stands through about half of the floor, and Jack out goes to black before any points are seen moving |
| ES8 | The landscape: a ground V stands on, a sun and a dome | Passed 2026-12-14 |
| ES9 | The look: floor, sky, sun, stars, band, and light on V | Run by the owner on 2026-12-23. Our own lights (7 steps): **passed by EDGEweb's run on 2026-12-28** (0.10.16): both light V and the props, from up to 10 m away. The limit is gone: **2 steps passed by EDGEweb's run on 2026-12-29** (0.10.18): a light 40 m off lights the props strongly, and our sun's light from 80 m is even, with no edge. The sky dome's colour is still open. The game's sunlight (ES9-SUN, 8 steps): **passed by EDGEweb's run on 2026-12-28** (0.10.16, REDnode 0.105.3, game 2.51): it lights V and the props in our darkness, best at steps 5 to 7; the sky dome shades it, and the horizon band takes light it should not. The notes have the rest |
