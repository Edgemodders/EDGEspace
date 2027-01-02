// Checks a whole bake on the real game files (docs/design.md, step B1.3): bakes a level into a
// scratch project, packs that project, and goes the game's way through it: from ArchiveXL's file to
// the block, the sector, and every file the sector's parts name, down to the textures. Passes when
// each of our files is in the packed archive, each of the game's is in the game, every part stands
// where the level has it, and the darkness covers the ground. Then it bakes again, and a second
// level beside it. The game folder is only read; nothing is installed.
//
//   node tools/bake/check-level.mjs --bridge <REDbridge.exe> --game <Cyberpunk 2077> --out <new folder> [--part level|glyphs]
//
// Two parts that do not need each other: `glyphs` is the Blackwall of glyphs, `level` all the rest.
//
// The out folder must not exist: this makes it, and leaves it for a look (files made from the
// game's are in it, so keep it outside the repo).
import * as fs from "node:fs";
import * as path from "node:path";
import { floorFor, readLevels, arrivalOf } from "../../packs/edgespace/apps/edgespace/levels.mjs";
import { bakeCode, checker, readJson, root, setUp, startBridge } from "./bridge.mjs";

const { exe, game, out } = setUp();
const bake = await bakeCode(out, ["bake/bake", "bake/cloud", "bake/install", "bake/sector", "bake/ground", "bake/spot", "bake/write", "bake/look", "model", "../test/fixtures/cooked"]);
const { check, end } = checker();
const partAt = process.argv.indexOf("--part"), part = partAt < 0 ? "all" : process.argv[partAt + 1];
if (!["all", "level", "glyphs"].includes(part)) throw new Error("--part is level or glyphs; without it, both");
const near = (a, b, by = 0.01) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= by);
const xyz = (v) => [v.X, v.Y, v.Z];

const project = path.join(out, "project"), archiveDir = path.join(project, "source", "archive");
fs.mkdirSync(archiveDir, { recursive: true });
const levelFile = (name) => path.join(project, "source", "raw", "edgespace", name, `${name}.edgespace.json`);
const bridge = startBridge(exe, game);
let runs = 0;
async function bakeOne(level, taken) {
  const work = path.join(out, `work${runs++}`), started = Date.now();
  fs.mkdirSync(work);
  const baked = await bake.bakeLevel({ level, taken, call: bridge.call, work, readModel: (m) => new Uint8Array(fs.readFileSync(path.join(root, "test", "fixtures", "models", path.basename(m)))) });
  const file = levelFile(level.id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const record = bake.installBake(project, file, level, baked);
  console.log(`${level.name}: ${baked.files.length} files in ${((Date.now() - started) / 1000).toFixed(1)} s, at ${baked.spot.join(", ")}, loads within ${baked.range} m`);
  for (const n of baked.notes) console.log(`  ${n}`);
  return { baked, record };
}
/** Every resource a file's JSON names. */
function named(json) {
  const found = new Set();
  const walk = (v) => {
    if (!v || typeof v !== "object") return;
    if (v.$type === "ResourcePath" && v.$storage === "string" && v.$value) found.add(v.$value);
    Object.values(v).forEach(walk);
  };
  walk(json);
  return [...found];
}

/** The Blackwall of glyphs: a mesh on each edge, all with one picture that plays, and no points. */
async function glyphWall() {
  const third = bake.newLevel("Check level three");
  third.boundary.style = "glyphs";
  const glyphs = await bakeOne(third, []);
  const jsonOf = async (name) => {
    const outFile = path.join(out, "glyphs.json"), f = glyphs.baked.files.find((x) => x.endsWith(`\\${name}`));
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(archiveDir, f), outFile });
    return readJson(outFile).Data.RootChunk;
  };
  const sector3 = await jsonOf("level.streamingsector"), half3 = third.ground.size.map((v) => v / 2), edges = [];
  for (let side = 0; side < 4; side++) {
    const m = await jsonOf(`glyphs_${side}.mesh`), { Min, Max } = m.boundingBox, across = side % 2 ? 0 : 1, at3 = (side < 2 ? 1 : -1) * half3[across];
    const node = sector3.nodes.find((n) => n.Data.mesh?.DepotPath.$value.endsWith(`\\glyphs_${side}.mesh`))?.Data;
    const mine = near([xyz(Min)[across], xyz(Max)[across]], [at3, at3], 0.1) && near([xyz(Min)[1 - across], xyz(Max)[1 - across]], [-half3[1 - across], half3[1 - across]], 3) && xyz(Min)[2] > -0.1 && xyz(Max)[2] > 42 && xyz(Max)[2] < 45.1;
    const worn = m.localMaterialBuffer.materials.map((x) => Object.assign({}, ...x.values));
    check(worn.length > 0 && worn.every((v) => v.AdTexture.DepotPath.$value.endsWith("\\glyphs_0.xbm") && v.TilesWidth === 8 && v.TilesHeight === 4 && v.PlaySpeed === 5), `side ${side}'s glyphs wear something else`);
    check(node && node.forceAutoHideDistance >= 2 * Math.hypot(...half3), `side ${side}'s glyphs are hidden from ${node?.forceAutoHideDistance} m`);
    edges.push(mine ? `${"+-"[side >> 1]}${"XY"[across]} (${worn.length} pieces)` : `wrong: ${JSON.stringify([Min, Max])}`);
    check(mine, `side ${side}'s glyphs stand elsewhere`);
  }
  const shown = await jsonOf("glyphs_0.xbm");
  check(shown.width === 2048 && shown.height === 1024, `the glyphs' picture is ${shown.width} x ${shown.height}`);
  check(!glyphs.baked.files.some((f) => f.includes("points_")), "a wall of glyphs has points too");
  console.log(`the Blackwall of glyphs: ${edges.join(", ")}`);
  bake.removeBake(project, levelFile("check_level_three"));
  const left = fs.readdirSync(archiveDir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  check(!left.length, `${left.length} files stay after the bake is removed`);
}

try {
  if (part !== "level") await glyphWall();
  if (part !== "glyphs") await wholeLevel();
} finally {
  bridge.stop();
}
end("the level bakes, and everything it names is there");

async function wholeLevel() {
  const level = bake.newLevel("Check level");
  Object.assign(level.ground, { size: [2600, 1700], color: "#ff8020" });
  level.markers[0].position = [100, -200, 0];
  // The second level has the Blackwall.
  level.boundary.kind = "none";
  level.objects.push(
    { id: "obj_ring", name: "Ring", model: "models/ring.glb", position: [120, -150, 5], yaw: 90, scale: 3, show: "points", density: 200, walkable: false },
    { id: "obj_box", name: "Box", model: "models/box.glb", position: [0, 0, 0], yaw: 0, scale: 1, show: "both", walkable: true },
    { id: "obj_crate", name: "Crate", model: "models/crate.glb", position: [-40, 60, 1], yaw: 45, scale: 2, show: "solid", walkable: true },
  );
  const { baked, record } = await bakeOne(level, []);
  check(near(baked.spot, bake.chooseSpot(level, []).spot), "the spot is not the same each time");

  // The packed mod, as REDcode and WolvenKit pack it.
  const name = "check_level";
  const packed = await bridge.call("project.pack", { dir: archiveDir, outDir: path.join(out, "packed"), modName: name });
  check(!packed.warnings.length, `the packer warns: ${packed.warnings.join(", ")}`);
  const mod = await bridge.call("archive.openMod", { path: packed.archive });
  const inside = new Set(mod.items.map((i) => i.name));
  check(inside.size === baked.files.length, `${inside.size} files in the archive for ${baked.files.length}`);

  // As the game goes: ArchiveXL's file, the block, the sector, and on down.
  const xl = fs.readFileSync(path.join(project, "source", "resources", "archive", "pc", "mod", baked.xl.name), "utf8");
  const start = /blocks:\s*\n\s*- (\S+)/.exec(xl)?.[1];
  const seen = new Map(), games = new Set(), queue = [start];
  while (queue.length) {
    const p = queue.pop();
    if (seen.has(p) || games.has(p)) continue;
    if (!p.startsWith("mod\\")) {
      games.add(p);
      continue;
    }
    if (!check(inside.has(p), `${p} is named and is not in the archive`)) continue;
    const outFile = path.join(out, "json", `${p.split("\\").pop()}.json`);
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(archiveDir, p), outFile });
    seen.set(p, readJson(outFile).Data.RootChunk);
    queue.push(...named(seen.get(p)));
  }
  for (const p of baked.files) check(seen.has(p), `${p} is in the archive and nothing names it`);
  for (const p of games) {
    const hit = await bridge.call("archive.search", { query: p, limit: 5 }).then((r) => r.items.some((i) => i.name?.toLowerCase() === p.toLowerCase()));
    // The environment's own files are the game's business: they came with it.
    check(hit, `${p} is named and is not in the game`);
  }
  console.log(`from ${baked.xl.name}: ${seen.size} of our files reached, and ${games.size} of the game's`);

  // The sector: each part where the level has it, all loaded by the same rule.
  const folder = `mod\\edgespace\\${level.id}`, sector = seen.get(`${folder}\\level.streamingsector`), block = seen.get(`${folder}\\level.streamingblock`);
  const entries = sector.nodeData.Data, look = bake.levelLook(level), ground = bake.levelGround(level), at = baked.spot;
  const from = (p) => p.map((v, i) => v + at[i]);
  const nodes = sector.nodes.map((n) => n.Data);
  check(entries.length === nodes.length && nodes.length === look.pieces.length + ground.places.length + 6, `${entries.length} entries and ${nodes.length} nodes`);
  const entryOf = (i) => entries.find((e) => Number(e.nodeIdx) === i);
  look.pieces.forEach((p, i) => {
    const e = entryOf(i);
    check(nodes[i].$type === "worldMeshNode" && nodes[i].mesh.DepotPath.$value === p.mesh, `part ${i} is not ${p.mesh}`);
    check(near(xyz(e.transform.position), from(p.position)) && near(xyz(e.scale), p.scale), `${p.mesh} stands somewhere else`);
    check(nodes[i].forceAutoHideDistance >= 2 * look.radius, `${p.mesh} is hidden from ${nodes[i].forceAutoHideDistance} m`);
  });
  // The solids: one with points on it, one turned and larger.
  for (const [position, half, scale] of [[[0, 0, 0], 0, 1], [[-40, 60, 1], Math.PI / 8, 2]]) {
    const i = nodes.findIndex((n, k) => /\\solid_\d+\.mesh$/.test(n.mesh?.DepotPath.$value ?? "") && near(xyz(entryOf(k).transform.position), from(position))), e = entryOf(i);
    if (!check(i >= 0, `no solid stands at ${position}`)) continue;
    check(near([e.transform.orientation.k, e.transform.orientation.r], [Math.sin(half), Math.cos(half)], 1e-5) && near(xyz(e.scale), [scale, scale, scale]), `the solid at ${position} is turned or sized another way`);
    check(nodes[i].forceAutoHideDistance >= 2 * look.radius, `the solid at ${position} is hidden from ${nodes[i].forceAutoHideDistance} m`);
  }
  // What V walks on: two of the three, each at its object's place and turn, with a shape as large as the object.
  for (const [position, half, top] of [[[0, 0, 0], 0, 2], [[-40, 60, 1], Math.PI / 8, 4]]) {
    const i = nodes.findIndex((n, k) => /\\walk_\d+\.ent$/.test(n.entityTemplate?.DepotPath.$value ?? "") && near(xyz(entryOf(k).transform.position), from(position))), e = entryOf(i);
    if (!check(i >= 0, `V walks on nothing at ${position}`)) continue;
    check(near([e.transform.orientation.k, e.transform.orientation.r], [Math.sin(half), Math.cos(half)], 1e-5) && near(xyz(e.scale), [1, 1, 1]), `what V walks on at ${position} is turned or sized another way`);
    const body = seen.get(nodes[i].entityTemplate.DepotPath.$value.replace(/ent$/, "mesh")).parameters.find((p) => p.Data.$type === "meshMeshParamPhysics").Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data;
    const cooked = bake.readCooked(Buffer.from(body.compiledGeometryBuffer.Bytes, "base64"));
    check(Math.abs(Math.max(...cooked.corners.map((c) => c[2])) - top) < 0.002 && cooked.triangles.length === 12, `the shape at ${position} is another`);
  }
  const pointsAt = nodes.findIndex((n) => n.entityTemplate?.DepotPath.$value === `${folder}\\points_0.ent`), points = entryOf(pointsAt);
  check(pointsAt >= 0 && near(xyz(points.transform.position), at) && near([points.transform.orientation.k, points.transform.orientation.r], [0, 1], 1e-6), "the points stand somewhere else");
  // Both objects with points are in the one cloud, each at its own place: the ring is turned a quarter, so it is long along Y.
  const cloudMesh = seen.get(`${folder}\\points_0.mesh`), size = Object.assign({}, ...cloudMesh.localMaterialBuffer.materials.flatMap((m) => m.values)).WorldSize;
  const numbers = bake.textureNumbers({ Data: { RootChunk: seen.get(`${folder}\\points_0_position.xbm`) } }), drawn = seen.get(`${folder}\\points_0.ent`).components.find((c) => c.numInstances).numInstances * 64;
  const boxes = [[120, -150], [0, 0]].map(([x, y]) => {
    const inIt = Array.from({ length: drawn }, (_, i) => [0, 1, 2].map((a) => numbers[i * 4 + a] * size)).filter((p) => Math.hypot(p[0] - x, p[1] - y) < 20);
    return { n: inIt.length, size: [0, 1, 2].map((a) => Math.max(...inIt.map((p) => p[a])) - Math.min(...inIt.map((p) => p[a]))), low: Math.min(...inIt.map((p) => p[2])) };
  });
  console.log(`the points: ${boxes.map((b) => `${b.n} in ${b.size.map((v) => v.toFixed(2)).join(" x ")} m from ${b.low.toFixed(2)} up`).join("; ")}, ${drawn} drawn`);
  check(boxes[0].n + boxes[1].n === drawn && boxes.every((b) => b.n > 500), "points stand where no object is");
  check(near([boxes[0].low, boxes[1].low], [5, 0], 0.05) && boxes[0].size[1] > 2 * boxes[0].size[0] && near(boxes[1].size, [2, 2, 2], 0.05), "the objects are not turned or sized as the level has them");
  for (const e of entries) check(near(xyz(e.streamingRefPoint), at) && near(xyz(e.secondaryRefPointPosition), at) && e.streamingDistance === baked.range && e.secondaryRefPointDistance === baked.range, `entry ${e.nodeIdx} loads by another rule`);
  const boxAt = (e, min, max) => [min, max].map((c) => c.map((v, i) => v * xyz(e.scale)[i] + xyz(e.transform.position)[i]));

  // The darkness: over all the ground, with the environment named and its settings inside.
  const areaAt = nodes.findIndex((n) => n.$type === "worldTriggerAreaNode"), area = nodes[areaAt], notifier = area.notifiers[0].Data;
  const shape = bake.outlineBox(area.outline.Data.buffer), [low, high] = boxAt(entryOf(areaAt), shape.min, shape.max);
  check(low[0] <= at[0] - 1300 && high[0] >= at[0] + 1300 && low[1] <= at[1] - 850 && high[1] >= at[1] + 850 && low[2] < at[2] - 50 && high[2] > at[2] + 1000, `the darkness covers ${low} to ${high}`);
  const env = seen.get(`${folder}\\darkness.envparam`).renderAreaSettings.areaParameters;
  const plain = (v) => JSON.stringify(v, (k, x) => (k === "HandleId" || k === "HandleRefId" ? undefined : x));
  check(notifier.priority === 7 && notifier.env.DepotPath.$value === `${folder}\\darkness.envparam`, "the darkness names another file or priority");
  check(plain(notifier.params.areaParameters) === plain(env), "the darkness's settings are not the file's");
  console.log(`the darkness: ${low.map(Math.round)} to ${high.map(Math.round)}, ${env.length} settings`);

  // The ground: its box is solid, as large as the level's ground, with its top at 0.
  const shapes = seen.get(`${folder}\\ground.mesh`).parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes, solid = shapes[0].Data;
  check(shapes.length === 1 && near(xyz(solid.halfExtents), [1400, 950, 2]) && near(xyz(solid.localToBody.position), [0, 0, -2]), "the ground's box is another");
  const carrier = seen.get(`${folder}\\ground.ent`);
  for (const [where, part] of [["listed", carrier.components[0]], ["packed", carrier.compiledData.Data.Chunks[1]]]) check(part?.$type === "entPhysicalMeshComponent" && part.mesh.DepotPath.$value === `${folder}\\ground.mesh` && part.chunkMask === "0", `the ground's ${where} part is another`);

  // The app in the game reads the level's note from ArchiveXL's file: V's place on the ground, and the
  // floor it lays there, which must be the box the ground's mesh has.
  const [noted, ...more] = readLevels([[baked.xl.name, xl]]);
  check(noted && !more.length && !noted.problem && noted.name === level.name, `the app reads ${JSON.stringify(noted)}`);
  if (noted && !noted.problem) {
    const v = arrivalOf(noted), floor = floorFor(noted);
    check(near([v.x, v.y, v.z], from([100, -200, 0])) && noted.range === baked.range, "the app takes V somewhere else");
    check(inside.has(noted.ground.entity) && near(noted.ground.box, [2 * solid.halfExtents.X, 2 * solid.halfExtents.Y]), "the app lays another floor");
    check(Math.abs(floor.probe.x - at[0]) < 1400 && Math.abs(floor.probe.x - floor.at.x) > 1400, "the app looks for the world's ground in the wrong place");
    console.log(`the app: V to ${[v.x, v.y, v.z].join(", ")}, facing ${v.yaw}`);
  }

  // The block, and the project as REDbridge finds it.
  const box = block.descriptors[0].streamingBox;
  check(near(xyz(box.Min), at.map((v) => v - baked.range - 100)) && near(xyz(box.Max), at.map((v) => v + baked.range + 100)), "the block's box is another");
  const found = await bridge.call("sector.find", { sources: ["project"], project });
  check(found.total === 1 && found.sectors[0].path === `${folder}\\level.streamingsector`, "REDbridge does not find the level in the project");

  // Baked again, and another level beside it.
  const again = await bakeOne({ ...level, spot: baked.spot, objects: [] }, []);
  check(near(again.baked.spot, baked.spot), "a second bake moved the level");
  check(record.files.some((f) => f.endsWith("points_0.ent")) && !fs.existsSync(path.join(project, ...record.files.find((f) => f.endsWith("points_0.ent")).split("/"))), "the points' files are still there after a bake without objects");
  const other = await bakeOne(bake.newLevel("Check level two"), [{ name: level.name, at: baked.spot, range: baked.range }]);
  check(Math.hypot(...other.baked.spot.map((v, i) => v - baked.spot[i])) >= other.baked.range + baked.range, "two levels would load together");
  // Its Blackwall: every point on an edge of the ground, as many on each metre of the four.
  const wall = [0, 0, 0, 0], ground2 = bake.newLevel("Check level two").ground.size;
  for (const file of other.baked.files.filter((f) => /points_\d+_position\.xbm$/.test(f))) {
    const read = async (f) => {
      const outFile = path.join(out, "wall.json");
      await bridge.call("cr2w.fileToJson", { file: bake.onDisk(archiveDir, f), outFile });
      return readJson(outFile);
    };
    const m = await read(file.replace("_position.xbm", ".mesh")), sizes = m.Data.RootChunk.localMaterialBuffer.materials.flatMap((x) => x.values).filter((v) => v.ParticleSize !== undefined).map((v) => v.ParticleSize);
    check(sizes.some((v) => Math.abs(v - 0.2) < 1e-6), `the Blackwall's points have the size ${sizes}`);
    const per = Object.assign({}, ...m.Data.RootChunk.localMaterialBuffer.materials.flatMap((x) => x.values)).WorldSize, p = bake.textureNumbers(await read(file));
    for (let i = 0; i < p.length; i += 4) {
      const [x, y, z] = [0, 1, 2].map((a) => p[i + a] * per), side = [y - ground2[1] / 2, x - ground2[0] / 2, y + ground2[1] / 2, x + ground2[0] / 2].findIndex((v) => Math.abs(v) < 0.01);
      if (side >= 0 && z > -0.01 && z < 45.01) wall[side]++;
      else wall.off = (wall.off ?? 0) + 1;
    }
  }
  console.log(`the Blackwall: ${wall.join(", ")} points on its sides`);
  check(!wall.off && wall.every((n) => n > 10000), `${wall.off} points of the Blackwall stand elsewhere`);
  // And its solid: four boxes whose inner faces are those edges, 45 m up.
  const readOf = async (name) => {
    const outFile = path.join(out, "stop.json"), f = other.baked.files.find((x) => x.endsWith(`\\${name}`));
    await bridge.call("cr2w.fileToJson", { file: bake.onDisk(archiveDir, f), outFile });
    return readJson(outFile).Data.RootChunk;
  };
  const sector2 = await readOf("level.streamingsector"), stops = [];
  for (const [i, n] of sector2.nodes.entries()) {
    const ent = /wall_\d+\.ent$/.exec(n.Data.entityTemplate?.DepotPath.$value ?? "")?.[0];
    if (!ent) continue;
    const t = sector2.nodeData.Data.find((e) => Number(e.nodeIdx) === i).transform, q = t.orientation ?? t.rotation, p = xyz(t.position).map((v, a) => v - other.baked.spot[a]);
    const h = xyz((await readOf(ent.replace(".ent", ".mesh"))).parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data.halfExtents), turned = Math.abs(2 * q.k * q.r) > 0.5;
    const wide = turned ? [h[1], h[0]] : [h[0], h[1]], across = turned ? 0 : 1;
    stops.push(Math.abs(Math.abs(p[across]) - wide[across] - ground2[across] / 2) < 0.01 && Math.abs(wide[1 - across] - ground2[1 - across] / 2) < 0.01 && Math.abs(p[1 - across]) < 0.01 && Math.abs(p[2] - 45) < 0.01 && Math.abs(h[2] - 22.5) < 0.01 ? `${Math.sign(p[across]) > 0 ? "+" : "-"}${"XY"[across]}` : `wrong at ${p}`);
  }
  console.log(`its solid: ${stops.join(", ")}`);
  check([...stops].sort().join() === "+X,+Y,-X,-Y", "the Blackwall's solid stands elsewhere");
  const both = await bridge.call("sector.find", { sources: ["project"], project });
  check(both.total === 2, `${both.total} levels in the project`);

  bake.removeBake(project, levelFile(level.id));
  bake.removeBake(project, levelFile("check_level_two"));
  const left = fs.readdirSync(archiveDir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
  check(!left.length, `${left.length} files stay after both bakes are removed`);
}
