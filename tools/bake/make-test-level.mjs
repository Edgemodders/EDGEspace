// Makes a level of a hand test in the game (docs/testing.md): a mod with one baked level, laid out
// like the game folder and zipped, ready for EDGEdeck. The game folder is only read; nothing is
// installed.
//
//   node tools/bake/make-test-level.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder> [--level first-visit]
//
//   first-visit    test B1: one ring of points
//   many-objects   test B2: small and large objects, turned, raised and far away, in seven chunks
//
// The out folder must not exist: this makes it, and leaves it (files made from the game's are in it,
// so keep it outside the repo). The level itself is in it too, under level/, for tools/preview.
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/bake", "model"]);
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
    level.objects.push(object("small", "Small box", "box", [-4, -188, 0], 1, 200), object("turned", "Turned box", "box", [4, -188, 0], 1, 200, 45), object("tiny", "Small pyramid", "pyramid", [0, -186, 0], 0.5, 200));
    // An avenue of boxes 10 m wide, those on the left turned 30 degrees, with a ring over its start.
    for (let i = 0; i < 11; i++) level.objects.push(object(`left_${i}`, `Left ${i + 1}`, "box", [-30, -140 + 40 * i, 0], 5, 40, 30), object(`right_${i}`, `Right ${i + 1}`, "box", [30, -140 + 40 * i, 0], 5, 40));
    level.objects.push(object("ring", "Ring", "ring", [0, -100, 0], 8, 100));
    // One in the air, and a pyramid of 120 m at the far end, whose points go on past the fourth chunk.
    level.objects.push(object("floating", "Floating pyramid", "pyramid", [70, -60, 40], 10, 60), object("far", "Great pyramid", "pyramid", [0, 380, 0], 60, 15));
    return level;
  },
};
const asked = process.argv.indexOf("--level"), which = asked < 0 ? "first-visit" : process.argv[asked + 1];
if (!Object.hasOwn(levels, which)) throw new Error(`--level is one of ${Object.keys(levels).join(", ")}`);
const level = levels[which]();
level.ground.size = [1600, 1600];
level.sun.azimuth = 20;
level.markers[0].position = [0, -200, 0];
const models = path.join(root, "test", "fixtures", "models");
fs.cpSync(models, path.join(out, "level", "models"), { recursive: true });
fs.writeFileSync(path.join(out, "level", `${level.id}.edgespace.json`), bake.serialize(level));

const bridge = startBridge(exe, game);
try {
  const work = path.join(out, "work"), mods = path.join(out, "mod", "archive", "pc", "mod");
  fs.mkdirSync(work);
  fs.mkdirSync(mods, { recursive: true });
  const baked = await bake.bakeLevel({ level, taken: [], call: bridge.call, work, readModel: (m) => new Uint8Array(fs.readFileSync(path.join(models, path.basename(m)))) });
  if (baked.spot.join() !== level.spot.join()) throw new Error(`The level went to ${baked.spot}`);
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
