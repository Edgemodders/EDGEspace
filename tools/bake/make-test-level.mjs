// Makes the level of the app pack's hand test (docs/testing.md, B1): a mod with one baked level, First
// Visit, laid out like the game folder and zipped, ready for EDGEdeck. The game folder is only read;
// nothing is installed.
//
//   node tools/bake/make-test-level.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder>
//
// The out folder must not exist: this makes it, and leaves it (files made from the game's are in it,
// so keep it outside the repo).
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { bakeCode, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/bake", "model"]);
const level = bake.newLevel("First Visit");
// 5.5 km from the nearest landscape of the Cyberspace spike, so the two can be in the game together.
level.spot = [-7000, -10500, 3000];
level.ground.size = [1600, 1600];
// V looks along +Y at the sun, a little to the right, with the ring 60 m ahead and 30 m across,
// standing on the ground (its zero point is at its foot): V walks through its rim.
level.sun.azimuth = 20;
level.markers[0].position = [0, -200, 0];
level.objects.push({ id: "obj_ring", name: "Ring", model: "models/ring.glb", position: [0, -140, 0], yaw: 0, scale: 12, show: "points", density: 200, walkable: false });

const bridge = startBridge(exe, game);
try {
  const work = path.join(out, "work"), mods = path.join(out, "mod", "archive", "pc", "mod");
  fs.mkdirSync(work);
  fs.mkdirSync(mods, { recursive: true });
  const baked = await bake.bakeLevel({ level, taken: [], call: bridge.call, work, readModel: (m) => new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", path.basename(m)))) });
  if (baked.spot.join() !== level.spot.join()) throw new Error(`The level went to ${baked.spot}`);
  const packed = await bridge.call("project.pack", { dir: baked.archive, outDir: path.join(out, "packed"), modName: "edgespace_first_visit" });
  if (packed.warnings.length) throw new Error(packed.warnings.join("; "));
  fs.copyFileSync(packed.archive, path.join(mods, "edgespace_first_visit.archive"));
  fs.writeFileSync(path.join(mods, baked.xl.name), baked.xl.text);
  for (const n of baked.notes) console.log(`  ${n}`);
  const zip = path.join(out, "EDGEspace-First-Visit.zip");
  // Windows' own tar writes zip files (-a picks the format from the name); Git's tar does not.
  const tar = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  if (spawnSync(tar, ["-a", "-c", "-f", zip, "archive"], { cwd: path.join(out, "mod"), stdio: "inherit" }).status !== 0) throw new Error("Zipping failed");
  console.log(`${zip}: ${(fs.statSync(zip).size / 1024 / 1024).toFixed(1)} MB, ${baked.files.length} files, the level at ${baked.spot.join(", ")}, loads within ${baked.range} m`);
} finally {
  bridge.stop();
}
