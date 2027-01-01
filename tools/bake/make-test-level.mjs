// Makes a level of a hand test in the game (docs/testing.md): a mod with one baked level, laid out
// like the game folder and zipped, ready for EDGEdeck. The game folder is only read; nothing is
// installed.
//
//   node tools/bake/make-test-level.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder> [--level first-visit]
//
//   first-visit    test B1: one ring of points
//   many-objects   test B2: small and large objects, turned, raised and far away (one 2 km off)
//   solids         test B3: solid objects, with and without points on them, near, large and far, and
//                  a row of crates that try other brightnesses (`looks` below)
//   walkable       test B4: ramps, stairs and platforms V walks on, solid and as points, one crate
//                  that V passes through, and three spares that try another way (`holds` below)
//   glyphs         test B7: three walls of glyphs that scramble, and one of points with a glyph as their mask
//                  (`glyphSides` below)
//   blackwall      test B6: V in the middle of four solid walls of points, each with another look (`walls` below)
//   far-points     what lifts far points: twelve boxes 400 m from V, each with one setting of the
//                  points' material changed (`tries` below)
//
// The out folder must not exist: this makes it, and leaves it (files made from the game's are in it,
// so keep it outside the repo). The level itself is in it too, under level/, for tools/preview.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["glyphs", "bake/pictures", "bake/bake", "bake/cloud", "bake/files", "bake/ground", "bake/write", "model", "points"]);
const object = (id, name, model, position, scale, density, yaw = 0) => ({ id: `obj_${id}`, name, model: `models/${model}.glb`, position, yaw, scale, show: "points", density, walkable: false });
// Both stand 5.5 km or more from the nearest landscape of the Cyberspace spike, and out of each
// other's reach, so all of them can be in the game together. V looks along +Y at the sun, a little
// to the right.
const levels = {
  "first-visit": () => {
    const level = bake.newLevel("First Visit");
    level.spot = [-7000, -10500, 3000];
    // 60 m ahead and 30 m across, standing on the ground (its zero point is at its foot): V walks through its rim.
    level.objects.push(object("ring", "Ring", "ring", [0, -140, 0], 12, 200));
    return level;
  },
  "many-objects": () => {
    const level = bake.newLevel("Many Objects");
    level.spot = [-7000, -14000, 3000];
    // Just ahead, small ones: a box 2 m wide as it is, one turned 45 degrees, and a pyramid of 1 m.
    // As many points a square metre as the avenue's first two boxes, which they are compared with.
    level.objects.push(object("small", "Small box", "box", [-4, -188, 0], 1, 100), object("turned", "Turned box", "box", [4, -188, 0], 1, 100, 45), object("tiny", "Small pyramid", "pyramid", [0, -186, 0], 0.5, 100));
    // An avenue of boxes 10 m wide, those on the left turned 30 degrees, with a ring over its start.
    for (let i = 0; i < 11; i++) level.objects.push(object(`left_${i}`, `Left ${i + 1}`, "box", [-30, -140 + 40 * i, 0], 5, i ? 40 : 100, 30), object(`right_${i}`, `Right ${i + 1}`, "box", [30, -140 + 40 * i, 0], 5, i ? 40 : 100));
    level.objects.push(object("ring", "Ring", "ring", [0, -100, 0], 8, 100));
    // One in the air, and a pyramid of 120 m at the far end, whose points go on past the fourth chunk.
    level.objects.push(object("floating", "Floating pyramid", "pyramid", [70, -60, 40], 10, 60), object("far", "Great pyramid", "pyramid", [0, 380, 0], 60, 15));
    // A box 100 m wide, 2 km from the arrival and past the ground's end: do points stand that far off?
    level.objects.push(object("farthest", "Farthest box", "box", [-1200, 1400, 0], 50, 5));
    return level;
  },
  "far-points": () => {
    const level = bake.newLevel("Far Points");
    level.spot = [-10500, -14000, 3000];
    // A row across V's view, six on each side of the ground's middle line. Each box, 30 m wide, has
    // exactly one chunk's points, so the chunks and the boxes go in the same order.
    tries.forEach((_, i) => level.objects.push(object(`try_${i + 1}`, `Try ${i + 1}`, "box", [-247.5 + 45 * i, 200, 0], 15, bake.CHUNK_POINTS / (24 * 15 * 15))));
    return level;
  },
  "solids": () => {
    const level = bake.newLevel("Solid Objects");
    level.spot = [-10500, -10500, 3000];
    // From V's right and a little behind what V faces, so a side in the light and one out of it both show.
    level.sun.azimuth = 80;
    const as = (show, ...rest) => ({ ...object(...rest), show });
    level.objects.push(
      as("solid", "crate", "Crate", "crate", [-8, -186, 0], 1, 100), as("solid", "box", "Box", "box", [-4, -186, 0], 1, 100), as("solid", "ring", "Ring", "ring", [0, -186, 0], 1, 100),
      as("both", "pyramid", "Pyramid with points", "pyramid", [4, -186, 0], 1, 200), as("both", "dotted", "Box with points", "box", [8, -186, 0], 1, 200),
      // Turned a quarter and an eighth: the light must stay on the side that faces the sun.
      as("solid", "quarter", "Quarter crate", "crate", [-8, -178, 0], 1, 100, 90), as("solid", "eighth", "Turned crate", "crate", [-4, -178, 0], 1, 100, 45),
      // A picture that repeats: twice across and twice up each side.
      as("solid", "tiles", "Crate of tiles", "tiles", [4, -178, 0], 1, 100),
      // A box of points right behind a solid one.
      as("solid", "cover", "Cover", "box", [14, -180, 0], 1.5, 100), as("points", "hidden", "Hidden box", "box", [14, -174, 0], 1, 200),
      as("solid", "tower", "Tower", "box", [-45, -90, 0], 12, 100, 20), as("both", "gate", "Gate", "ring", [0, -90, 0], 12, 60), as("both", "hill", "Hill", "pyramid", [60, -60, 0], 25, 40),
      as("solid", "distant", "Distant tower", "box", [-150, 500, 0], 40, 5), as("solid", "farthest", "Farthest pyramid", "pyramid", [500, 1700, 0], 120, 5),
    );
    // Crates on V's left, one behind the other.
    looks.forEach((_, i) => level.objects.push(as("solid", `look_${i + 1}`, `Look ${i + 1}`, `look_${i + 1}`, [-16, -208 + 4 * i, 0], 1, 100, 90)));
    return level;
  },
  "blackwall": () => {
    const level = bake.newLevel("Blackwall");
    level.spot = [-10500, -7000, 3000];
    // Over the corner between the first two sides, so it stands behind neither.
    level.sun.azimuth = 45;
    level.ground.size = [800, 800];
    // Something of a known size beside each wall, 20 m before its middle.
    [[0, 380], [380, 0], [0, -380], [-380, 0]].forEach(([x, y], i) => level.objects.push({ ...object(`post_${i + 1}`, `Post ${i + 1}`, "crate", [x, y, 0], 2, 100), show: "solid", walkable: true }));
    return level;
  },
  "glyphs": () => {
    const level = levels.blackwall();
    Object.assign(level, { ...bake.newLevel("Glyph Wall"), ground: level.ground, sun: level.sun, objects: level.objects, spot: [-14000, -7000, 3000] });
    return level;
  },
  "walkable": () => {
    const level = bake.newLevel("Walkable Objects");
    level.spot = [-14000, -10500, 3000];
    level.sun.azimuth = 80;
    const as = (show, walkable, ...rest) => ({ ...object(...rest), show, walkable });
    level.objects.push(
      // Three ways up, 8 m apart, each to a platform 4 m wide and 2 m up that is a box sunk to half its height.
      as("solid", true, "ramp", "Ramp", "ramp", [-8, -184, 0], 2, 100), as("solid", true, "ramp_top", "Ramp's platform", "crate", [-8, -178, -2], 2, 100),
      as("solid", true, "stairs", "Stairs", "stairs", [0, -181.5, 0], 1, 100), as("solid", true, "stairs_top", "Stairs' platform", "crate", [0, -178, -2], 2, 100),
      as("points", true, "dots", "Ramp of points", "ramp", [8, -184, 0], 2, 150), as("both", true, "dots_top", "Platform with points", "box", [8, -178, -2], 2, 100),
      // Side by side: one that stops V, one V passes through.
      as("solid", true, "wall", "Solid crate", "crate", [16, -186, 0], 1, 100), as("solid", false, "ghost", "Empty crate", "crate", [20, -186, 0], 1, 100),
      // Turned an eighth, so its way up runs to the left and ahead.
      as("solid", true, "turned", "Turned ramp", "ramp", [-20, -180, 0], 2, 100, 45),
      // A round gate sunk until its foot is under the ground: V walks through it, and not through its sides.
      as("both", true, "gate", "Gate", "ring", [0, -140, -6], 12, 60),
      // Large: 20 m wide, 40 m long and 10 m up.
      as("solid", true, "hill", "Great ramp", "ramp", [45, -150, 0], 10, 100),
    );
    holds.forEach((h, i) => level.objects.push(as("solid", true, `hold_${i + 1}`, `Spare ${i + 1}`, `hold_${i + 1}_${h.box ? "crate" : "ramp"}`, [-32 - 8 * i, -184, 0], h.box ? 1 : 2, 100)));
    return level;
  },
};
/** The looks of test B6's four sides: ahead of V, then on V's right, behind and on the left. Test B5's are in docs/testing.md. */
const walls = [{ pattern: "columns", glow: 6, size: 0.05 }, { pattern: "columns", glow: 3, size: 0.1 }, { pattern: "columns", glow: 1.5, size: 0.2 }, { pattern: "dots", glow: 3, size: 0.1 }];
/**
 * Test B7's sides, in the same order. The fourth has Bake Level's columns of points, each with one
 * of our glyphs as the material's `Mask`: whether a point shows it is not known.
 */
const glyphSides = [{ columns: true, apart: 3, speed: 10, ev: 1.5 }, { columns: true, apart: 1.5, speed: 5, ev: 3, cut: true }, { columns: false, apart: 1.2, speed: 10, ev: 1.5 }, undefined];
async function putMask(baked, work) {
  const mask = `${bake.levelFolder(level.id)}\\glyph_mask.xbm`, json = path.join(work, "mask.json"), side = 64;
  // One glyph, white on black, large: an F, so its turn shows too.
  const data = new Uint8Array(side * side * 4).fill(255), on = (x, y) => (x >= 14 && x < 24 && y >= 8 && y < 56) || (x >= 14 && x < 50 && y >= 8 && y < 18) || (x >= 14 && x < 42 && y >= 28 && y < 37);
  for (let i = 0; i < side * side; i++) if (!on(i % side, Math.floor(i / side))) data.fill(0, i * 4, i * 4 + 3);
  fs.mkdirSync(path.join(work, "mask"));
  await new bake.BakeWriter(bridge.call, baked.archive, path.join(work, "mask")).writePicture({ path: mask, exact: true, png: () => bake.encodePng({ data, width: side, height: side }) });
  for (const mesh of baked.files.filter((f) => /points_\d+\.mesh$/.test(f))) {
    const file = bake.onDisk(baked.archive, mesh);
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const root = JSON.parse(fs.readFileSync(json, "utf8"));
    for (const m of bake.cloudMaterials(root)) m.values.push({ $type: "rRef:ITexture", Mask: { DepotPath: { $type: "ResourcePath", $storage: "string", $value: mask }, Flags: "Default" } });
    fs.writeFileSync(json, JSON.stringify(root));
    await bridge.call("cr2w.fromJson", { outFile: file, jsonFile: json });
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    for (const m of bake.cloudMaterials(JSON.parse(fs.readFileSync(json, "utf8")))) if (m.values.find((v) => v.Mask)?.Mask.DepotPath.$value !== mask) throw new Error(`${mesh} has no mask in the file`);
  }
}
/**
 * Spares for test B4, on V's left: should V fall through Bake Level's ramps, these say what is at
 * fault. Two are the same ramp with one setting of its entity changed; the third is a plain box, as
 * the ground's, which has held V since 2026-12-14.
 */
const holds = [
  { what: "a ramp whose entity is Static", set: { simulationType: "Static" } },
  { what: "a ramp whose entity takes its filter from the shape", set: { filterDataSource: "Collider" } },
  { what: "a plain box as its shape", box: [2, 2, 2] },
];
/** Puts the spares into the baked files. Each has a model file of its own, so a shape and an entity of its own: the last ones. */
async function putHolds(baked, work) {
  const count = baked.files.filter((f) => /walk_\d+\.ent$/.test(f)).length, json = path.join(work, "hold.json");
  const change = async (gamePath, edit) => {
    const file = bake.onDisk(baked.archive, gamePath);
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const next = edit(JSON.parse(fs.readFileSync(json, "utf8")));
    fs.writeFileSync(json, JSON.stringify(next));
    await bridge.call("cr2w.fromJson", { outFile: file, jsonFile: json });
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const back = JSON.parse(fs.readFileSync(json, "utf8")).Data.RootChunk;
    fs.rmSync(json);
    return back;
  };
  for (const [i, { what, set, box }] of holds.entries()) {
    const base = `${bake.levelFolder(level.id)}\\walk_${count - holds.length + i}`;
    if (set) {
      const parts = (root) => [root.components[0], root.compiledData.Data.Chunks[1]];
      const back = await change(`${base}.ent`, (root) => {
        for (const part of parts(root.Data.RootChunk)) Object.assign(part, set);
        return root;
      });
      for (const part of parts(back)) for (const [name, value] of Object.entries(set)) if (part[name] !== value) throw new Error(`${name} of spare ${i + 1} is ${JSON.stringify(part[name])} in the file`);
    } else {
      const shapeOf = (root) => root.parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data;
      const back = await change(`${base}.mesh`, (root) => {
        const next = bake.solidMesh(root, { box });
        // The ground's box hangs under its place; the crate stands on it.
        shapeOf(next.Data.RootChunk).localToBody.position.Z = box[2] / 2;
        return next;
      });
      const shape = shapeOf(back);
      if (shape.$type !== "physicsColliderBox" || shape.halfExtents.X !== box[0] / 2 || shape.localToBody.position.Z !== box[2] / 2) throw new Error(`Spare ${i + 1} is not a box in the file`);
    }
    console.log(`  spare ${i + 1}: ${what}`);
  }
}
/**
 * The same crate darker and brighter than Bake Level makes it (EV 0.5), from the left as V looks at
 * them. Run 1 (2026-12-31) tried materials here, all at EV 3: `television_ad`, Bake Level's now,
 * showed every side in its own colour, far too bright; `parallaxscreen` darkened the dark sides;
 * `signages` was a white glare; `metal_base` glowed on one side only; and Bake Level's of then,
 * `proxy_ad`, stayed black up to EV 5. Run 2 had EV -1, 0.5, 1, 1.5 and 2 here and 0 in the rest of
 * the level: -1 and 0 were black, 0.5 looked right, and from 1 on the bright side burnt out.
 */
const looks = [0.01, 0.1, 0.25, 0.4, 0.7].map((ev) => ({ what: `EV ${ev}`, set: { EmissiveEV: ev } }));
/** Puts the looks on their crates. Every crate's mesh is its own, since each names a model file of its own. */
async function putLooks(baked, work) {
  const reached = new Set();
  for (const mesh of baked.files.filter((f) => /solid_\d+\.mesh$/.test(f))) {
    const file = bake.onDisk(baked.archive, mesh), json = path.join(work, "look.json");
    const n = Number(/solid_(\d+)\.mesh$/.exec(mesh)[1]) - (baked.files.filter((f) => /solid_\d+\.mesh$/.test(f)).length - looks.length);
    if (n < 0) continue;
    const look = looks[n];
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const root = JSON.parse(fs.readFileSync(json, "utf8")), buffer = root.Data.RootChunk.localMaterialBuffer;
    for (const m of [...buffer.materials, ...buffer.rawData.Data.Files.map((f) => f.RootChunk)]) {
      for (const [name, value] of Object.entries(look.set)) {
        m.values = m.values.filter((v) => v[name] === undefined);
        m.values.push({ $type: "Float", [name]: value });
      }
    }
    fs.writeFileSync(json, JSON.stringify(root));
    await bridge.call("cr2w.fromJson", { outFile: file, jsonFile: json });
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const back = JSON.parse(fs.readFileSync(json, "utf8")).Data.RootChunk.localMaterialBuffer.materials[0];
    fs.rmSync(json);
    for (const [name, value] of Object.entries(look.set)) {
      const got = back.values.find((v) => v[name] !== undefined)?.[name];
      // The file keeps a 32-bit float.
      if (!(Math.abs(got - value) < 1e-6)) throw new Error(`${name} of look ${n + 1} is ${JSON.stringify(got)} in the file`);
    }
    reached.add(n);
    console.log(`  look ${n + 1}: ${look.what}`);
  }
  if (reached.size !== looks.length) throw new Error(`${reached.size} looks of ${looks.length}`);
}
/**
 * How the fault of test B2's first run was found: past about 130 m from V points rose and stretched
 * into columns, and past 200 m they all hung about 50 m up. The game's own clouds are 45 m wide at
 * most, so nothing of the game shows it. One change a box, from left to right: `set` in its
 * material, or `grow`, the same box made of places so many times smaller on a cloud drawn so many
 * times larger. Run on 2026-12-30: 2 and 3 stood whole at 400 m, no other did. Bake Level sets
 * UnRevealTime since, so the others get the game's 0 back.
 */
const vector = (n) => ({ $type: "Vector4", W: n, X: n, Y: n, Z: n });
const tries = [
  { what: "UnRevealTime 0, as Bake Level left it then", set: { UnRevealTime: 0 } },
  { what: "UnRevealTime -1", set: { UnRevealTime: -1 } },
  { what: "UnRevealTime -10", set: { UnRevealTime: -10 } },
  { what: "no Displace01 and Displace02", set: { Displace01: 0, Displace02: 0 } },
  { what: "GlobalNoiseScale 0", set: { GlobalNoiseScale: 0 } },
  { what: "no StretchMul and StretchMax", set: { StretchMul: 0, StretchMax: 0 } },
  { what: "WarpLocation 0", set: { WarpLocation: vector(0) } },
  { what: "DissolveGlobalTime 0", set: { DissolveGlobalTime: 0 } },
  { what: "DissolveGlobalTime 3", set: { DissolveGlobalTime: 3 } },
  { what: "trans_extent 1000", set: { trans_extent: vector(1000) } },
  { what: "places 10 times smaller, drawn 10 times larger", grow: 10 },
  { what: "no displacing, noise or stretching (4, 5 and 6 together)", set: { Displace01: 0, Displace02: 0, GlobalNoiseScale: 0, StretchMul: 0, StretchMax: 0 } },
];
/** Puts the tries into the baked files. */
async function putTries(archive, levelId, work) {
  const change = async (gamePath, edit) => {
    const file = bake.onDisk(archive, gamePath), json = path.join(work, "try.json");
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const root = JSON.parse(fs.readFileSync(json, "utf8"));
    edit(root);
    fs.writeFileSync(json, JSON.stringify(root));
    await bridge.call("cr2w.fromJson", { outFile: file, jsonFile: json });
    // Read back: a value the game's format drops would make a try that tries nothing.
    await bridge.call("cr2w.fileToJson", { file, outFile: json });
    const back = JSON.parse(fs.readFileSync(json, "utf8"));
    fs.rmSync(json);
    return back;
  };
  for (const [i, { set: only, grow }] of tries.entries()) {
    const set = { UnRevealTime: 0, ...only };
    const { mesh, position } = bake.chunkPaths(levelId, i);
    {
      const back = await change(mesh, (json) => {
        for (const material of bake.cloudMaterials(json))
          for (const [name, value] of Object.entries(set)) {
            material.values = material.values.filter((v) => v[name] === undefined);
            material.values.push({ $type: value.$type ?? "Float", [name]: value });
          }
      });
      for (const material of bake.cloudMaterials(back))
        for (const [name, value] of Object.entries(set)) {
          const got = material.values.find((v) => v[name] !== undefined)?.[name];
          if ((got?.X ?? got) !== (value.X ?? value)) throw new Error(`${name} of try ${i + 1} is ${JSON.stringify(got)} in the file`);
        }
    }
    if (grow) {
      let was;
      const back = await change(position, (json) => {
        const places = bake.textureNumbers(json);
        was = places[0];
        const smaller = places.map((v, at) => (at % 4 === 3 ? v : v / grow));
        json.Data = bake.textureJson(json, new Uint8Array(smaller.buffer)).Data;
      });
      if (Math.abs(bake.textureNumbers(back)[0] * grow - was) > 0.001) throw new Error(`Try ${i + 1}'s places did not change`);
      const scaled = await change(bake.cloudPath(levelId, i >> 2), (json) => {
        json.Data.RootChunk.components.filter((c) => c.$type === "entMeshComponent")[i & 3].visualScale = { $type: "Vector3", X: grow, Y: grow, Z: grow };
      });
      if (scaled.Data.RootChunk.components.filter((c) => c.$type === "entMeshComponent")[i & 3].visualScale.X !== grow) throw new Error(`Try ${i + 1}'s size did not change`);
    }
    console.log(`  ${i + 1}: ${tries[i].what}`);
  }
}
const asked = process.argv.indexOf("--level"), which = asked < 0 ? "first-visit" : process.argv[asked + 1];
if (!Object.hasOwn(levels, which)) throw new Error(`--level is one of ${Object.keys(levels).join(", ")}`);
const level = levels[which]();
const walled = which === "blackwall" || which === "glyphs";
if (!walled) {
  level.ground.size = [1600, 1600];
  level.boundary.kind = "none";
}
if (!["solids", "walkable", "blackwall", "glyphs"].includes(which)) level.sun.azimuth = 20;
level.markers[0].position = walled ? [0, 0, 0] : [0, -200, 0];
const models = path.join(root, "test", "fixtures", "models");
fs.cpSync(models, path.join(out, "level", "models"), { recursive: true });
const modelFile = (m) => path.join(models, path.basename(m).replace(/^look_\d+/, "crate").replace(/^hold_\d+_/, ""));
for (const o of level.objects) if (!fs.existsSync(path.join(out, "level", o.model))) fs.copyFileSync(modelFile(o.model), path.join(out, "level", o.model));
fs.writeFileSync(path.join(out, "level", `${level.id}.edgespace.json`), bake.serialize(level));

const bridge = startBridge(exe, game);
try {
  const work = path.join(out, "work"), mods = path.join(out, "mod", "archive", "pc", "mod");
  fs.mkdirSync(work);
  fs.mkdirSync(mods, { recursive: true });
  const baked = await bake.bakeLevel({ level, taken: [], call: bridge.call, work, wall: which === "blackwall" ? walls : undefined, glyphs: which === "glyphs" ? glyphSides : undefined, readModel: (m) => new Uint8Array(fs.readFileSync(modelFile(m))) });
  if (baked.spot.join() !== level.spot.join()) throw new Error(`The level went to ${baked.spot}`);
  if (which === "far-points") {
    if (baked.files.filter((f) => /points_\d+\.mesh$/.test(f)).length !== tries.length) throw new Error("A box is not one chunk");
    await putTries(baked.archive, level.id, out);
  }
  if (which === "solids") await putLooks(baked, out);
  if (which === "walkable") await putHolds(baked, out);
  if (which === "glyphs") await putMask(baked, out);
  const packed = await bridge.call("project.pack", { dir: baked.archive, outDir: path.join(out, "packed"), modName: `edgespace_${level.id}` });
  if (packed.warnings.length) throw new Error(packed.warnings.join("; "));
  fs.copyFileSync(packed.archive, path.join(mods, `edgespace_${level.id}.archive`));
  fs.writeFileSync(path.join(mods, baked.xl.name), baked.xl.text);
  for (const n of baked.notes) console.log(`  ${n}`);
  const zip = path.join(out, `EDGEspace-${level.name.replace(/ /g, "-")}.zip`);
  // Windows' own tar writes zip files (-a picks the format from the name); Git's tar does not.
  const tar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  if (spawnSync(tar, ["-a", "-c", "-f", zip, "archive"], { cwd: path.join(out, "mod"), stdio: "inherit" }).status !== 0) throw new Error("Zipping failed");
  console.log(`${zip}: ${(fs.statSync(zip).size / 1024 / 1024).toFixed(1)} MB, ${baked.files.length} files, the level at ${baked.spot.join(", ")}, loads within ${baked.range} m`);
} finally {
  bridge.stop();
}
