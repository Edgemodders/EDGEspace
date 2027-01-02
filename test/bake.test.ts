import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { bakeLevel, bakeStop, leftOut } from "../src/bake/bake";
import { CLOUD_SOURCES, textureNumbers } from "../src/bake/cloud";
import type { GameJson } from "../src/bake/files";
import { levelGround, solidEntity, solidMesh, solidSize } from "../src/bake/ground";
import { bakeWords, installBake, readRecord, recordFile, removeBake } from "../src/bake/install";
import { LOOK_SOURCES } from "../src/bake/look";
import { AREA_SOURCE, levelBlock, levelScene, levelSector, outlineBox } from "../src/bake/sector";
import { chooseSpot, loadRange } from "../src/bake/spot";
import { readGlb } from "../src/glb";
import { duplicateDeskLevel, newDeskLevel } from "../src/desk";
import { newLevel, parseLevel, serialize, type LevelFile, type Vec3 } from "../src/model";
import { addToProject, projectLevels } from "../src/projectFiles";
import { readCooked } from "./fixtures/cooked";
import * as clouds from "./fixtures/clouds";

// Stand-ins for the game's files, written by hand with only what the bake looks at. tools/bake/
// check-level.mjs runs the same code on the real ones.
const name = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const ref = (v: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: "Default" });
const file = (root: GameJson): GameJson => ({ Header: {}, Data: { RootChunk: root } });
const meshOf = (pieces: number): GameJson =>
  file({
    $type: "CMesh", appearances: [], materialEntries: [], parameters: [{ HandleId: "3" }], localMaterialBuffer: { materials: [] },
    renderResourceBlob: { HandleId: "0", Data: { header: { renderChunkInfos: Array.from({ length: pieces }, () => ({})) } } },
  });
const entity = (): GameJson =>
  file({ $type: "entEntityTemplate", components: [{ $type: "theirs" }], compiledData: { Type: "their package", Data: { Version: 4, Sections: 7, CruidDict: { "0": "9" }, Chunks: [{ $type: "theirs" }] } } });
const environment = (): GameJson => {
  const areas: GameJson[] = [
    { $type: "AtmosphereAreaSettings", sunColor: 1, moonColor: 1, skydomeColor: 1, skylightColor: 1, moonGlowIntensity: 1, starMapIntensity: 1, galaxyIntensity: 1 },
    { $type: "CameraAreaSettings", automated: 0, cameraFarPlane: 600 },
    { $type: "LightAreaSettings", sunColor: 1, moonColor: 1, sunSize: 1, moonSize: 1 },
    { $type: "CloudAreaSettings", cloudCirrusOpacity: 1 },
  ];
  return file({ $type: "worldEnvironmentAreaParameters", renderAreaSettings: { areaParameters: areas.map((Data, i) => ({ HandleId: String(i), Data })) } });
};
function outline(corners: number[][], height: number): string {
  const b = Buffer.alloc(8 + corners.length * 16);
  b.writeUInt32LE(corners.length, 0);
  corners.forEach((c, i) => [...c, 1].forEach((v, a) => b.writeFloatLE(v, 4 + i * 16 + a * 4)));
  b.writeFloatLE(height, 4 + corners.length * 16);
  return b.toString("base64");
}
/** A game sector whose second node is an environment area: 4 by 2 m with its middle off its origin, 2 m tall from 1. */
const areaSector = (): GameJson =>
  file({
    $type: "worldStreamingSector",
    nodes: [
      { HandleId: "0", Data: { $type: "worldMeshNode" } },
      { HandleId: "5", Data: {
        $type: "worldTriggerAreaNode", debugName: name("theirs"), sourcePrefabHash: "77",
        notifiers: [{ HandleId: "6", Data: { $type: "worldEnvAreaNotifier", priority: 6, env: ref("their.envparam"), params: { areaParameters: [{ HandleId: "7", Data: {} }] }, blendTimeIn: 10, again: { HandleRefId: "7" } } }],
        outline: { HandleId: "8", Data: { buffer: outline([[-3, -1, 1], [1, -1, 1], [1, 1, 1], [-3, 1, 1]], 2) } },
      } },
    ],
    nodeData: { Data: [{ nodeIdx: "0" }, { nodeIdx: "1", nodeFlags: "FLAG_AllowForceStreamIn, FLAG_IsInterior", dataGroup: "EP1", streamingPriority: "255" }] },
  });
/** What REDbridge's sector.build gives for a scene, as far as the bake looks at it. */
const builtSector = (scene: GameJson): GameJson =>
  file({
    $type: "worldStreamingSector",
    nodes: scene.objects.map((o: GameJson, i: number) => ({ HandleId: String(i), Data: { $type: o.kind, resource: ref(o.resource) } })),
    nodeData: { Data: scene.objects.map((o: GameJson, i: number) => ({ nodeIdx: String(i), streamingDistance: o.streaming.primary, transform: o.transform })) },
    persistentNodes: [{}],
  });
const builtBlock = (): GameJson => file({ $type: "worldStreamingBlock", descriptors: [{ data: ref("their.streamingsector"), streamingBox: { $type: "Box" } }] });

const level = (change: (l: LevelFile) => void = () => undefined): LevelFile => {
  const l = newLevel("Test level");
  // A wall is chunks of points more to write: only the test of it has one.
  l.boundary.kind = "none";
  change(l);
  return l;
};
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-test-"));
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

test("a level's spot: the same each time, out of the city's reach, kept while it holds, never near another", () => {
  const a = chooseSpot(level(), []);
  assert.deepEqual(chooseSpot(level(), []), a);
  assert.equal(a.spot[2], 3000);
  assert.ok(a.range >= Math.hypot(1000, 1000));
  // V at the city's near edge.
  assert.ok(apart(a.spot, [-5500, a.spot[1], 100]) > a.range);

  // Its own spot stays, though it is no slot of ours; near another level it moves, and says why.
  const own = level((l) => (l.spot = [-8000, 1234, 4000]));
  assert.deepEqual(chooseSpot(own, []), { spot: [-8000, 1234, 4000], range: a.range });
  const moved = chooseSpot(own, [{ name: "Vault", at: [-8000, 3000, 4000], range: 1700 }]);
  assert.notDeepEqual(moved.spot, own.spot);
  assert.match(moved.moved!, /Vault is too near/);
  assert.match(chooseSpot(level((l) => ((l.ground.size = [9000, 9000]), (l.spot = [-7000, 0, 3000]))), []).moved!, /no longer fits/);

  // Many levels in one project: no two load together.
  const taken: { name: string; at: Vec3; range: number }[] = [];
  for (let i = 0; i < 60; i++) {
    const { spot, range } = chooseSpot(newLevel(`Level ${i}`), taken);
    for (const t of taken) assert.ok(apart(spot, t.at) >= range + t.range);
    taken.push({ name: `Level ${i}`, at: spot, range });
  }
  // The largest ground has a place too, all of it inside the world; a second one has none.
  const huge = level((l) => (l.ground.size = [16000, 16000])), big = chooseSpot(huge, []);
  assert.ok(Math.abs(big.spot[0]) <= 8000 && Math.abs(big.spot[1]) <= 8000);
  assert.throws(() => chooseSpot(huge, [{ name: "a", at: big.spot, range: loadRange(huge) }]), /no free spot/);
});

test("the spot is in the level's file, and a copy under another name starts without it", () => {
  const with_ = level((l) => (l.spot = [-7000, 0, 3000]));
  assert.deepEqual(parseLevel(serialize(with_)).level, with_);
  assert.equal("spot" in parseLevel(serialize(level())).level!, false);
  assert.match(parseLevel(serialize({ ...with_, spot: [0, 0, 20000] })).error!, /spot must lie within/);
  assert.match(parseLevel(JSON.stringify({ format: 1, spot: [1, 2] })).error!, /spot must be 3 numbers/);

  const root = temp();
  try {
    const desk = path.join(root, "desk"), project = path.join(root, "project");
    const item = newDeskLevel(desk, "One");
    // Into a project, given a spot there, and added again from the Desk: the project's spot stays.
    const { file: inProject } = addToProject(project, item.file);
    fs.writeFileSync(inProject, serialize({ ...projectLevels(project)[0].level!, spot: [-7000, 0, 3000] }));
    addToProject(project, item.file, { replace: true });
    assert.deepEqual(projectLevels(project)[0].level!.spot, [-7000, 0, 3000]);
    fs.writeFileSync(item.file, serialize({ ...item.level!, spot: [-7000, 3500, 3000] }));
    addToProject(project, item.file, { replace: true });
    assert.deepEqual(projectLevels(project)[0].level!.spot, [-7000, 3500, 3000]);
    const copy = duplicateDeskLevel(desk, { ...item, level: { ...item.level!, spot: [-7000, 3500, 3000] } }, "Two");
    assert.equal(copy.level!.spot, undefined);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the ground V stands on: solid past the lines, with its top at 0, in boxes no larger than one that held V", () => {
  const l = level((x) => (x.ground.size = [2600, 9000]));
  const g = levelGround(l), size = solidSize(l);
  assert.deepEqual(size, [2800, 9200]);
  assert.equal(g.places.length, 3);
  assert.ok(g.box[0] <= 4000 && g.box[1] <= 4000);
  assert.ok(Math.abs(Math.min(...g.places.map((p) => p[1])) - g.box[1] / 2 + size[1] / 2) < 1e-6);
  assert.ok(g.places.every((p) => p[0] === 0 && p[2] === 0));

  const mesh = solidMesh(meshOf(1), { box: [2800, 3000, 4] }).Data.RootChunk;
  const shape = mesh.parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data;
  assert.deepEqual(shape.halfExtents, { $type: "Vector3", X: 1400, Y: 1500, Z: 2 });
  assert.equal(shape.localToBody.position.Z, -2);
  const ids: string[] = [];
  JSON.stringify(mesh, (k, v) => (k === "HandleId" && ids.push(v), v));
  assert.equal(new Set(ids).size, ids.length);

  const e = solidEntity(entity(), "mod\\a\\ground.mesh").Data.RootChunk;
  assert.equal(e.compiledData.Type, "their package");
  assert.equal(e.compiledData.Data.Sections, 7);
  assert.equal(JSON.stringify(e).includes("theirs"), false);
  for (const part of [e.components[0], e.compiledData.Data.Chunks[1]]) assert.deepEqual([part.mesh.DepotPath.$value, part.chunkMask], ["mod\\a\\ground.mesh", "0"]);
  assert.throws(() => solidEntity(file({ $type: "CMesh" }), "x"), /not as this version of EDGEspace knows it/);
});

test("the sector: every part loads by the level's middle, and the darkness fills its box", () => {
  const spot: Vec3 = [-7000, 100, 3000];
  const scene = levelScene("edgespace_x", spot, [{ id: "a", kind: "mesh", resource: "mod\\a.mesh", position: [10, 20, 30], yaw: 90, scale: [1, 2, 3] }], 9000) as GameJson;
  assert.deepEqual(scene.objects[0].transform.position, [-6990, 120, 3030]);
  // A quarter turn, counter-clockwise from above.
  assert.ok(Math.abs(scene.objects[0].transform.rotation[2] - Math.SQRT1_2) < 1e-9 && Math.abs(scene.objects[0].transform.rotation[3] - Math.SQRT1_2) < 1e-9);
  assert.deepEqual(scene.objects[0].streaming, { primary: 9000, secondary: 9000 });

  const box = { min: [-500, -300, -100] as Vec3, max: [500, 300, 900] as Vec3 };
  const built = builtSector(scene), darkness = { template: areaSector(), environment: "mod\\dark.envparam", settings: environment(), box };
  const root = levelSector(built, spot, 1200, darkness).Data.RootChunk;
  assert.equal(built.Data.RootChunk.nodes.length, 1);
  assert.equal(root.nodes.length, 2);
  for (const e of root.nodeData.Data) {
    for (const p of ["streamingRefPoint", "secondaryRefPointPosition", "preboostStreamingRefPoint"]) assert.deepEqual(e[p], { $type: "Vector3", X: -7000, Y: 100, Z: 3000 });
    assert.deepEqual([e.streamingDistance, e.secondaryRefPointDistance], [1200, 1200]);
  }
  const area = root.nodes[1].Data, entry = root.nodeData.Data[1], n = area.notifiers[0].Data;
  assert.equal(entry.nodeIdx, "1");
  assert.deepEqual([entry.dataGroup, entry.streamingPriority, entry.nodeFlags.includes("Interior")], ["Base", "255", false]);
  // The outline runs from -3 to 1, from -1 to 1, and from 1 to 3: put where its scale and place set it, it is the box.
  const shape = outlineBox(area.outline.Data.buffer);
  assert.deepEqual([shape.min, shape.max], [[-3, -1, 1], [1, 1, 3]]);
  const p = entry.transform.position, s = entry.scale;
  assert.deepEqual([p.X - 3 * s.X, p.X + s.X, p.Y - s.Y, p.Y + s.Y, p.Z + s.Z, p.Z + 3 * s.Z], [-7500, -6500, -200, 400, 2900, 3900]);
  assert.deepEqual([n.priority, n.env.DepotPath.$value, n.params.areaParameters.length, n.blendTimeIn], [7, "mod\\dark.envparam", 4, 1]);
  const ids: string[] = [];
  JSON.stringify(root, (k, v) => (k === "HandleId" && ids.push(v), v));
  assert.equal(new Set(ids).size, ids.length);

  assert.throws(() => levelSector(built, spot, 1200, { ...darkness, template: file({ nodes: [], nodeData: { Data: [] } }) }), /no such area/);
  assert.throws(() => outlineBox("AAAA"), /another outline/);
  const block = levelBlock(builtBlock(), "mod\\level.streamingsector", spot, 1200).Data.RootChunk.descriptors[0];
  assert.equal(block.data.DepotPath.$value, "mod\\level.streamingsector");
  assert.deepEqual([block.streamingBox.$type, block.streamingBox.Min.X, block.streamingBox.Max.Z], ["Box", -8300, 4300]);
});

test("what stops a bake, and what it leaves out, in words", () => {
  assert.equal(bakeStop(level()), undefined);
  assert.match(bakeStop(level((l) => (l.markers = [])))!, /no arrival/);
  assert.match(bakeStop(level((l) => (l.markers[0].position = [1200, 0, 0])))!, /not on the level's ground/);
  assert.match(bakeStop(level((l) => (l.markers[0].position = [0, 0, -3])))!, /under the level's ground/);
  assert.deepEqual(leftOut(level((l) => (l.boundary.kind = "blackwall"))), []);
  const o = { id: "o1", name: "Ring", model: "models/ring.glb", position: [0, 0, 0] as Vec3, yaw: 0, scale: 1, show: "points" as const, walkable: true, motion: { kind: "spin" as const, speed: 1, amount: 0 } };
  const told = leftOut(level((l) => {
    l.objects = [{ ...o, id: "o0", name: "Wall", show: "solid", motion: undefined, walkable: false }, o, { ...o, id: "o2", motion: undefined, show: "both" }, { ...o, id: "o3", name: "Later", model: "" }];
    l.markers.push({ id: "m2", kind: "exit", name: "Out", position: [0, 0, 0], yaw: 0 });
    l.zips = [{ id: "z", name: "", from: [0, 0, 0], to: [1, 0, 0], speed: 60, twoWay: true }];
  })).join("\n");
  for (const words of [/^Later has no model/m, /^Ring stands still/m, /zip line is/, /Out is not/]) assert.match(told, words);
});

/** A REDbridge of the test's own: game files are the stand-ins, and a file on disk is its JSON. */
function bridge(calls: string[] = [], fail?: string) {
  const game: Record<string, () => GameJson> = { [LOOK_SOURCES.plane]: () => meshOf(1), [LOOK_SOURCES.environment]: environment, [CLOUD_SOURCES.entity]: clouds.entity, [CLOUD_SOURCES.mesh]: clouds.mesh, [CLOUD_SOURCES.texture]: clouds.texture, [AREA_SOURCE]: areaSector };
  const put = (f: string, text: string): void => {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  };
  return async (method: string, p: GameJson): Promise<unknown> => {
    calls.push(method);
    if (method === fail) throw new Error("REDbridge says no");
    if (method === "cr2w.toJson") put(p.outFile, JSON.stringify(game[p.path]()));
    else if (method === "cr2w.fileToJson") put(p.outFile, fs.readFileSync(p.file, "utf8"));
    else if (method === "cr2w.fromJson") put(p.outFile, fs.readFileSync(p.jsonFile, "utf8"));
    else if (method === "project.import" && p.file.endsWith(".png")) put(path.join(p.archiveDir, `${path.basename(p.file, ".png")}.xbm`), JSON.stringify({ png: fs.readFileSync(p.file, "base64"), texture: p.texture }));
    else if (method === "project.import") put(path.join(p.archiveDir, `${path.basename(p.file, ".glb")}.mesh`), JSON.stringify(meshOf(readGlb(new Uint8Array(fs.readFileSync(p.file))).length)));
    else if (method === "sector.build") {
      const sector = path.join(p.project, "a.streamingsector"), block = path.join(p.project, "a.streamingblock");
      put(sector, JSON.stringify(builtSector(p.scene)));
      put(block, JSON.stringify(builtBlock()));
      return { sector, block, warnings: [] };
    } else throw new Error(`no ${method}`);
    return {};
  };
}
async function baked(l: LevelFile, root: string, n: number, fail?: string, readModel: (m: string) => Uint8Array | undefined = () => undefined) {
  const work = path.join(root, `work${n}`);
  fs.mkdirSync(work);
  return bakeLevel({ level: l, taken: [], call: bridge([], fail), work, readModel });
}

test("a bake goes into the project whole, and only its own files are ever replaced or removed", async () => {
  const root = temp();
  try {
    const project = path.join(root, "project"), l = level((x) => (x.zips = [{ id: "z", name: "", from: [0, 0, 0], to: [1, 0, 0], speed: 60, twoWay: true }]));
    const levelFile = path.join(project, "source", "raw", "edgespace", "test_level", "test_level.edgespace.json");
    fs.mkdirSync(path.dirname(levelFile), { recursive: true });
    fs.writeFileSync(levelFile, serialize(l));
    const at = (rel: string) => path.join(project, ...rel.split("/"));
    const first = await baked(l, root, 1);
    const record = installBake(project, levelFile, l, first);
    assert.ok(record.files.every((f) => fs.existsSync(at(f))));
    assert.ok(record.files.includes("source/archive/mod/edgespace/test_level/level.streamingblock"));
    assert.match(fs.readFileSync(at("source/resources/archive/pc/mod/edgespace_test_level.archive.xl"), "utf8"), /blocks:\n {4}- mod\\edgespace\\test_level\\level\.streamingblock\n/);
    assert.deepEqual(readRecord(levelFile), record);
    // What to know is kept with it, so it can be shown when the bake's message is gone.
    const words = bakeWords(readRecord(levelFile)!, "My Mod", () => "Monday");
    assert.match(words[0], /^.+, baked into My Mod on Monday: \d+ files, at .+ in the game's world\./);
    assert.deepEqual(words.slice(1, -1), first.notes.map((n) => `  - ${n}`));
    assert.ok(first.notes.length > 0 && /ArchiveXL/.test(words.at(-1)!));
    const { notes, baked: when, ...older } = record;
    assert.match(bakeWords(older, "My Mod", () => "Monday").join("\n"), /baked into My Mod: [^]*Bake the level again/);
    // The record is no level, so the Project view does not list it.
    assert.equal(projectLevels(project).length, 1);

    // A file of the author's in the same folder stays through a bake without a sun and through the removal.
    const theirs = at("source/archive/mod/edgespace/test_level/mine.mesh"), sun = at("source/archive/mod/edgespace/test_level/sun.mesh");
    fs.writeFileSync(theirs, "mine");
    const dark = level((x) => (x.sun.shown = false));
    assert.ok(fs.existsSync(sun));
    installBake(project, levelFile, dark, await baked(dark, root, 2));
    assert.ok(!fs.existsSync(sun) && fs.existsSync(theirs));
    assert.ok(removeBake(project, levelFile) > 5);
    assert.deepEqual(fs.readdirSync(path.dirname(theirs)), ["mine.mesh"]);
    assert.equal(removeBake(project, levelFile), 0);

    // A file in the way that no bake of this level wrote: nothing is changed.
    fs.writeFileSync(sun, "theirs");
    assert.throws(() => installBake(project, levelFile, l, first), /did not write/);
    assert.deepEqual(fs.readdirSync(path.dirname(theirs)).sort(), ["mine.mesh", "sun.mesh"]);
    assert.ok(!fs.existsSync(recordFile(levelFile)));

    // A record that names other files is not believed.
    const outside = path.join(root, "keep.txt");
    fs.writeFileSync(outside, "keep");
    fs.writeFileSync(recordFile(levelFile), JSON.stringify({ ...record, files: ["../keep.txt", "source/raw/edgespace/test_level/test_level.edgespace.json", "source/archive/mod/edgespace/../../../../../keep.txt"] }));
    assert.deepEqual(readRecord(levelFile)!.files, []);
    removeBake(project, levelFile);
    assert.ok(fs.existsSync(outside) && fs.existsSync(levelFile));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the app is told the level's place and where V comes in: on the ground, however high its arrival is", async () => {
  const root = temp();
  try {
    const l = level((x) => Object.assign(x.markers[0], { name: "Roof", position: [5, -6, 7], yaw: 90 })), b = await baked(l, root, 1);
    const note = JSON.parse(/^# edgespace-level: (.*)$/m.exec(b.xl.text)![1]);
    assert.deepEqual([note.id, note.name, note.spot, note.range, note.arrival], [l.id, l.name, b.spot, b.range, { name: "Roof", position: [5, -6, 0], yaw: 90 }]);
    assert.ok(b.files.includes(note.ground.entity));
    assert.match(b.notes.join("\n"), /on the ground under Roof, not 7 m up/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("a bake that cannot be made says so: no model, a REDbridge that fails", async () => {
  const root = temp();
  try {
    const ring = level((l) => l.objects.push({ id: "obj_r", name: "Ring", model: "models/ring.glb", position: [0, 0, 0], yaw: 0, scale: 1, show: "points", walkable: false }));
    await assert.rejects(baked(ring, root, 1), /Ring's model, models\/ring\.glb, is not there/);
    await assert.rejects(baked(level(), root, 2, "sector.build"), /REDbridge says no/);
    await assert.rejects(baked(level((l) => (l.markers = [])), root, 3), /no arrival/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("every object with a model is baked, together, each model read once", async () => {
  const root = temp();
  try {
    const o = { model: "models/ring.glb", yaw: 0, scale: 1, show: "points" as const, density: 20, walkable: false };
    const l = level((x) => {
      x.objects = [
        { ...o, id: "obj_a", name: "A", position: [100, 0, 0] },
        { ...o, id: "obj_b", name: "B", model: "models/box.glb", position: [-300, 50, 2], show: "solid" },
        { ...o, id: "obj_c", name: "C", position: [0, 400, 0], scale: 2 },
        { ...o, id: "obj_d", name: "D", model: "", position: [0, 0, 0] },
      ];
    });
    const read: string[] = [];
    const b = await baked(l, root, 1, undefined, (m) => (read.push(m), new Uint8Array(fs.readFileSync(path.join("test", "fixtures", m)))));
    assert.deepEqual(read, ["models/ring.glb", "models/box.glb"]);
    const of = (name: string): GameJson => JSON.parse(fs.readFileSync(path.join(b.archive, "mod", "edgespace", "test_level", name), "utf8")).Data.RootChunk;
    assert.deepEqual(b.files.filter((f) => f.includes("points_")).map((f) => f.split("\\").pop()), ["points_0_position.xbm", "points_0_color.xbm", "points_0.mesh", "points_0.ent"]);
    // One entity at the level's middle, with points at each object's place.
    const sector = of("level.streamingsector"), at = sector.nodes.findIndex((n: GameJson) => n.Data.resource?.DepotPath.$value.endsWith("points_0.ent"));
    const p = sector.nodeData.Data[at].transform.position;
    assert.deepEqual(p, b.spot);
    const drawn = of("points_0.ent").components[1].numInstances * 64, places = textureNumbers({ Data: { RootChunk: of("points_0_position.xbm") } });
    const near = (x: number, y: number, by: number) => Array.from({ length: drawn }, (_, i) => i * 4).filter((i) => Math.hypot(places[i] * 0.25 - x, places[i + 1] * 0.25 - y) < by).length;
    const counts = [near(100, 0, 10), near(0, 400, 10)];
    assert.ok(counts.every((n) => n > 50), counts.join());
    // Nothing anywhere else.
    assert.equal(counts[0] + counts[1], drawn);
    const told = b.notes.join("\n");
    assert.match(told, /^Its 2 objects have [\d,]+ points, 1 chunk of 262,144\.$/m);
    // B is a solid: a mesh and its picture, standing where the level has it.
    assert.deepEqual(b.files.filter((f) => f.includes("solid_")).map((f) => f.split("\\").pop()), ["solid_0_0.xbm", "solid_0.mesh"]);
    const box = sector.nodes.findIndex((n: GameJson) => n.Data.resource?.DepotPath.$value.endsWith("solid_0.mesh")), stands = sector.nodeData.Data[box].transform.position;
    assert.deepEqual(stands, [-300, 50, 2].map((v, i) => v + b.spot[i]));
    const wears = of("solid_0.mesh").localMaterialBuffer.materials[0];
    assert.equal(wears.baseMaterial.DepotPath.$value, "base\\fx\\shaders\\television_ad.mt");
    // This material is black at EV 0 and below (test B3, run 2).
    assert.ok(wears.values[1].EmissiveEV > 0);
    assert.equal(wears.values[0].AdTexture.DepotPath.$value, "mod\\edgespace\\test_level\\solid_0_0.xbm");
    assert.match(told, /^D has no model/m);

    await assert.rejects(baked(l, root, 2, undefined, (m) => (m.includes("box") ? undefined : new Uint8Array(3))), /^Error: B's model, models\/box\.glb, is not there\. Put the file back, or take the object out\.$/);
    await assert.rejects(baked(l, root, 3), /A's model.* B's model.* C's model.*Put the files back/);
    await assert.rejects(baked(l, root, 4, undefined, () => new Uint8Array(3)), /A's model, models\/ring\.glb, cannot be read/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("what V walks on: one shape for each model and size, unseen, where the object stands and turned as it is", async () => {
  const root = temp();
  try {
    const o = { model: "models/box.glb", scale: 1, density: 20, walkable: true, show: "solid" as const };
    const l = level((x) => {
      x.markers[0].position = [0, 200, 0];
      x.objects = [
        { ...o, id: "obj_a", name: "A", position: [0, 0, 0], yaw: 0 },
        { ...o, id: "obj_b", name: "B", position: [10, 0, 3], yaw: 90, show: "points" },
        { ...o, id: "obj_c", name: "C", position: [0, 200, 0], yaw: 45, scale: 4 },
        { ...o, id: "obj_d", name: "D", position: [30, 0, 0], yaw: 0, walkable: false },
      ];
    });
    const b = await baked(l, root, 1, undefined, (m) => new Uint8Array(fs.readFileSync(path.join("test", "fixtures", m))));
    assert.deepEqual(b.files.filter((f) => f.includes("walk_")).map((f) => f.split("\\").pop()), ["walk_0.mesh", "walk_0.ent", "walk_1.mesh", "walk_1.ent"]);
    const of = (name: string): GameJson => JSON.parse(fs.readFileSync(path.join(b.archive, "mod", "edgespace", "test_level", name), "utf8")).Data.RootChunk;
    const shapes = ["walk_0", "walk_1"].map((n) => of(`${n}.mesh`).parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data);
    // Each at its own size; the entity is never drawn, and never scaled.
    assert.deepEqual(shapes.map((s) => [s.$type, Math.max(...readCooked(Buffer.from(s.compiledGeometryBuffer.Bytes, "base64")).corners.flat())]), [["physicsColliderMesh", 2], ["physicsColliderMesh", 8]]);
    assert.deepEqual([of("walk_1.ent").components[0].mesh.DepotPath.$value, of("walk_1.ent").components[0].chunkMask], ["mod\\edgespace\\test_level\\walk_1.mesh", "0"]);
    const sector = of("level.streamingsector");
    const stand = sector.nodes.flatMap((n: GameJson, i: number) => {
      const name = /walk_\d\.ent$/.exec(n.Data.resource?.DepotPath.$value)?.[0], e = sector.nodeData.Data[i];
      return name ? [[name, e.transform.position.map((v: number, a: number) => v - b.spot[a])]] : [];
    });
    assert.deepEqual(stand, [["walk_0.ent", [0, 0, 0]], ["walk_0.ent", [10, 0, 3]], ["walk_1.ent", [0, 200, 0]]]);
    // C, 8 m wide, stands on the arrival.
    assert.match(b.notes.join("\n"), /^V comes in inside C, which is solid\. Move Arrival or the object\.$/m);
    assert.doesNotMatch(b.notes.join("\n"), /inside [ABD]/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the Blackwall is baked as points on the ground's edges, in a level with nothing else in it too", async () => {
  const root = temp();
  try {
    const l = level((x) => {
      x.boundary.kind = "blackwall";
      x.ground.size = [60, 40];
    });
    const b = await baked(l, root, 1), of = (name: string): GameJson => JSON.parse(fs.readFileSync(path.join(b.archive, "mod", "edgespace", "test_level", name), "utf8"));
    assert.deepEqual(b.files.filter((f) => f.includes("points_")).length, 4);
    const places = textureNumbers(of("points_0_position.xbm")), drawn = of("points_0.ent").Data.RootChunk.components[1].numInstances * 64;
    for (let i = 0; i < drawn * 4; i += 4) assert.ok(Math.abs(Math.abs(places[i] * 0.25) - 30) < 1e-3 || Math.abs(Math.abs(places[i + 1] * 0.25) - 20) < 1e-3);
    // And what stops V there: two lengths of box, each used on two sides, the turned ones along Y.
    const sector = of("level.streamingsector").Data.RootChunk;
    const stand = sector.nodes.flatMap((n: GameJson, i: number) => {
      const name = /wall_\d\.ent$/.exec(n.Data.resource?.DepotPath.$value)?.[0], { transform: t } = sector.nodeData.Data[i];
      return name ? [[name, t.position.map((v: number, a: number) => v - b.spot[a])]] : [];
    });
    assert.deepEqual(stand, [["wall_0.ent", [0, 22, 45]], ["wall_1.ent", [32, 0, 45]], ["wall_0.ent", [0, -22, 45]], ["wall_1.ent", [-32, 0, 45]]]);
    const half = (n: number) => of(`wall_${n}.mesh`).Data.RootChunk.parameters[0].Data.physicsData.Data.bodies[0].Data.collisionShapes[0].Data.halfExtents;
    assert.deepEqual([half(0).X, half(0).Y, half(0).Z, half(1).X], [30, 2, 22.5, 20]);
    l.markers[0].position = [0, 19.5, 0];
    assert.match(bakeStop(l)!, /not inside the Blackwall/);
    assert.match(b.notes.join("\n"), /^Its Blackwall has 3,748 points, 1 chunk of 262,144\.$/m);
    const sizes = (mesh: GameJson) => [...JSON.stringify(mesh).matchAll(/"ParticleSize":([\d.]+)/g)].map((m) => m[1]);
    assert.ok(sizes(of("points_0.mesh")).includes("0.2"));
    // The other style: its own points, and their size.
    const dots = await baked(level((x) => Object.assign(x, { boundary: { kind: "blackwall", style: "dots" }, ground: { ...x.ground, size: [60, 40] } })), root, 2);
    assert.match(dots.notes.join("\n"), /^Its Blackwall has 7,498 points, 1 chunk of 262,144\.$/m);
    assert.ok(sizes(JSON.parse(fs.readFileSync(path.join(dots.archive, "mod", "edgespace", "test_level", "points_0.mesh"), "utf8"))).includes("0.1"));
    // The third: glyphs on all four sides, one picture between them, and no points at all.
    const glyphs = await baked(level((x) => Object.assign(x, { boundary: { kind: "blackwall", style: "glyphs" }, ground: { ...x.ground, size: [60, 40] } })), root, 3);
    assert.deepEqual(glyphs.files.filter((f) => /glyphs|points/.test(f)).map((f) => f.split("\\").pop()).sort(), ["glyphs_0.mesh", "glyphs_0.xbm", "glyphs_1.mesh", "glyphs_2.mesh", "glyphs_3.mesh"]);
    assert.match(glyphs.notes.join("\n"), /^Its Blackwall has 5,\d{3} glyphs that scramble\.$/m);
    for (const n of [0, 1, 2, 3]) {
      const worn = JSON.parse(fs.readFileSync(path.join(glyphs.archive, "mod", "edgespace", "test_level", `glyphs_${n}.mesh`), "utf8")).Data.RootChunk.localMaterialBuffer.materials;
      assert.ok(worn.length === 1 && JSON.stringify(worn[0]).includes("glyphs_0.xbm") && JSON.stringify(worn[0]).includes('"PlaySpeed":5'));
    }
    assert.ok(glyphs.files.some((f) => f.endsWith("wall_0.ent")), "what stops V is there too");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("solids that look alike share a mesh; points on a solid give it one of its own", async () => {
  const root = temp();
  try {
    const o = { model: "models/box.glb", scale: 1, density: 20, walkable: false, show: "solid" as const };
    const l = level((x) => {
      x.objects = [
        { ...o, id: "obj_a", name: "A", position: [0, 0, 0], yaw: 0 },
        { ...o, id: "obj_b", name: "B", position: [10, 0, 0], yaw: 3, scale: 4 },
        { ...o, id: "obj_c", name: "C", position: [20, 0, 0], yaw: 90 },
        { ...o, id: "obj_d", name: "D", position: [30, 0, 0], yaw: 0, show: "both", scale: 2 },
      ];
    });
    const b = await baked(l, root, 1, undefined, (m) => new Uint8Array(fs.readFileSync(path.join("test", "fixtures", m))));
    assert.equal(b.files.filter((f) => /solid_\d+\.mesh$/.test(f)).length, 3);
    const sector = JSON.parse(fs.readFileSync(path.join(b.archive, "mod", "edgespace", "test_level", "level.streamingsector"), "utf8")).Data.RootChunk;
    const stand = sector.nodes.flatMap((n: GameJson, i: number) => (/solid_/.test(n.Data.resource?.DepotPath.$value) ? [[n.Data.resource.DepotPath.$value.split("\\").pop(), sector.nodeData.Data[i].transform.position[0] - b.spot[0]]] : []));
    assert.deepEqual(stand, [["solid_0.mesh", 0], ["solid_0.mesh", 10], ["solid_1.mesh", 20], ["solid_2.mesh", 30]]);
    assert.match(b.notes.join("\n"), /^Its object has [\d,]+ points/m);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
