import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { STRIPS, ball, dome } from "../src/bake/dome";
import { environmentJson } from "../src/bake/environment";
import type { GameJson } from "../src/bake/files";
import { MOST_TILES, groundLines, lineWidth, type Lines } from "../src/bake/floor";
import { GLOW_EV, LOOK_SOURCES, levelLook } from "../src/bake/look";
import { black, glow, wear } from "../src/bake/materials";
import { boundsOf, shapeGlb, snapped, type Shape } from "../src/bake/shape";
import { BakeWriter, onDisk } from "../src/bake/write";
import { readGlb } from "../src/glb";
import { newLevel, type LevelFile, type Vec2 } from "../src/model";
import { screenBytes, skyColor } from "../src/sky";

const close = (a: number, b: number, by: number, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a} and ${b}`);

/** Every line of a floor: its axis, its place on the other, and the stretches the tiles draw of it. */
function linesOf(lines: Lines): Map<string, { from: number; to: number; width: number }[]> {
  const out = new Map<string, { from: number; to: number; width: number }[]>();
  for (const t of lines.tiles) {
    const p = lines.meshes[t.mesh].positions;
    for (let q = 0; q < p.length; q += 12) {
      const xs = [p[q], p[q + 3], p[q + 6], p[q + 9]].map((v) => v + t.at[0]), ys = [p[q + 1], p[q + 4], p[q + 7], p[q + 10]].map((v) => v + t.at[1]);
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      const alongX = w > h, across = alongX ? ys : xs, along = alongX ? xs : ys;
      const key = `${alongX ? "y" : "x"}=${Math.round(((Math.min(...across) + Math.max(...across)) / 2) * 1000) / 1000}`;
      out.set(key, [...(out.get(key) ?? []), { from: Math.min(...along), to: Math.max(...along), width: Math.min(w, h) }]);
    }
  }
  return out;
}

test("the ground's lines: one at every spacing from the middle, edge to edge, none twice", () => {
  const near = groundLines({ size: [1900, 700], spacing: 50 });
  const lines = linesOf(near);
  // x from -950 to 950, y from -350 to 350.
  assert.equal(lines.size, 39 + 15);
  for (let k = -19; k <= 19; k++) assert.ok(lines.has(`x=${k * 50}`), `x ${k * 50}`);
  for (let k = -7; k <= 7; k++) assert.ok(lines.has(`y=${k * 50}`), `y ${k * 50}`);
  for (const [key, runs] of lines) {
    runs.sort((a, b) => a.from - b.from);
    const half = key.startsWith("x") ? 350 : 950;
    close(runs[0].from, -half, 0.2, key);
    close(runs[runs.length - 1].to, half, 0.2, key);
    for (let i = 1; i < runs.length; i++) {
      assert.ok(runs[i].from <= runs[i - 1].to, `${key} has a gap`);
      assert.ok(runs[i - 1].to - runs[i].from < 0.5, `${key} is drawn twice`);
    }
  }
  assert.equal(near.spacing, 50);
});

test("like tiles share a mesh, and a small ground or a wide spacing still has its lines", () => {
  const even = groundLines({ size: [2000, 2000], spacing: 50 });
  assert.equal(even.tiles.length, 4);
  assert.ok(even.meshes.length <= 4);
  const large = groundLines({ size: [16000, 16000], spacing: 50 });
  assert.equal(large.tiles.length, 256);
  assert.ok(large.meshes.length < 40, `${large.meshes.length}`);
  assert.deepEqual([...linesOf(groundLines({ size: [10, 10], spacing: 50 })).keys()].sort(), ["x=0", "y=0"]);
  assert.equal(linesOf(groundLines({ size: [2000, 2000], spacing: 700 })).size, 6);
});

test("far lines are wider, every fifth of close ones is kept, measured from the arrival", () => {
  close(lineWidth(2), 0.05, 0.006);
  close(lineWidth(10), 0.12, 0.002);
  close(lineWidth(50), 0.3, 0.02);
  const width = (l: Lines, at: Vec2) => {
    const t = l.tiles.reduce((a, b) => (Math.hypot(a.at[0] - at[0], a.at[1] - at[1]) <= Math.hypot(b.at[0] - at[0], b.at[1] - at[1]) ? a : b));
    const p = l.meshes[t.mesh].positions;
    return { width: p[6] - p[0], lines: p.length / 12 };
  };
  const l = groundLines({ size: [12000, 12000], spacing: 5 });
  close(width(l, [500, 500]).width, lineWidth(5), 1e-6);
  assert.equal(width(l, [500, 500]).lines, 400);
  close(width(l, [5500, 5500]).width, 8 * lineWidth(125), 1e-6);
  const east = groundLines({ size: [12000, 12000], spacing: 5 }, [5500, 5500]);
  assert.equal(width(east, [5500, 5500]).lines, 402, "the last tile of both rows has its outer lines too");
});

test("a floor of very close lines is thinned until it fits", () => {
  const l = groundLines({ size: [16000, 16000], spacing: 0.05 });
  assert.ok(l.tiles.length <= MOST_TILES);
  close(l.spacing, 0.25, 1e-9);
  for (const m of l.meshes) assert.ok(m.positions.length / 3 <= 65535);
});

test("a shape's corners stand on the steps the game keeps, and its GLB reads back in place", () => {
  const shape: Shape = { positions: [-500, -20, 0, 500, -20, 0, 333.333, 20, 7], index: [0, 1, 2] };
  const [snap] = snapped([shape]);
  const { min, max } = boundsOf([shape]);
  snap.positions.forEach((v, i) => {
    const a = i % 3, half = (max[a] - min[a]) / 2, steps = ((v - (min[a] + max[a]) / 2) / half) * 32767;
    close(v, shape.positions[i], half / 32767);
    close(steps, Math.round(steps), 1e-6);
  });
  const parts = readGlb(shapeGlb([shape, { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], index: [0, 1, 2] }]));
  assert.equal(parts.length, 2);
  parts[0].positions.forEach((v, i) => close(v, snap.positions[i], 1e-4));
  assert.equal(parts[0].index!.length, 6, "both ways round");
  assert.throws(() => shapeGlb([]), /1 to 99/);
});

test("the sky's colours are the editor's: the horizon's glow, the top overhead, the top under it", () => {
  const sky = { top: "#000000", horizon: "#808080" };
  assert.deepEqual(screenBytes(skyColor({ top: "#19f3ff", horizon: "#19f3ff" }, 1)), [25, 243, 255]);
  assert.deepEqual(screenBytes(skyColor(sky, 1)), [0, 0, 0]);
  assert.deepEqual(screenBytes(skyColor(sky, -1)), [0, 0, 0]);
  assert.ok(screenBytes(skyColor(sky, 0))[0] > 128, "brighter at the horizon");
  // The shader's own sum at one height, worked by hand: 0.55 power, the band, no under.
  const linear = 0.21586, t = 0.25 ** 0.55;
  close(skyColor(sky, 0.25)[0], linear * (1 - t) + linear * 0.35 * Math.exp(-4.5), 1e-4);
});

test("the dome: 48 strips without a gap, from under the horizon to overhead, in small steps of colour", () => {
  for (const [floor, foot] of [[true, -1], [false, -90]] as const) {
    const d = dome({ top: "#02030a", horizon: "#c04020" }, floor);
    assert.equal(d.shapes.length, STRIPS);
    assert.deepEqual([d.edges[0], d.edges[STRIPS]], [foot, 90]);
    let most = 0;
    for (let i = 1; i < STRIPS; i++) {
      assert.ok(d.edges[i] > d.edges[i - 1]);
      most = Math.max(most, ...d.colors[i].map((v, k) => Math.abs(v - d.colors[i - 1][k])));
    }
    assert.ok(most <= (floor ? 12 : 24), `${most}`);
    d.shapes.forEach((s, i) => {
      for (let p = 0; p < s.positions.length; p += 3) close(Math.hypot(s.positions[p], s.positions[p + 1], s.positions[p + 2]), 1000, 1e-6);
      close(boundsOf([s]).min[2], 1000 * Math.sin((d.edges[i] * Math.PI) / 180), 1e-6);
    });
  }
  const b = boundsOf([ball()]);
  assert.deepEqual([b.min, b.max].flat().map((v) => Math.round(v * 1e6) / 1e6), [-0.5, -0.5, -0.5, 0.5, 0.5, 0.5]);
});

// Stand-ins for the game's files, written by hand with only what the bake looks at.
const meshOf = (pieces: number): GameJson => ({
  Data: { RootChunk: {
    $type: "CMesh", appearances: [{ HandleId: "0" }, { HandleId: "1" }], materialEntries: [{}, {}], localMaterialInstances: [1], preloadLocalMaterialInstances: [1], externalMaterials: [1], preloadExternalMaterials: [1],
    localMaterialBuffer: { materials: [{}, {}], rawData: { Data: { Files: [{}, {}] } } },
    renderResourceBlob: { HandleId: "2", Data: { header: { renderChunkInfos: Array.from({ length: pieces }, () => ({})) } } },
  } },
});
const environment = (): GameJson => {
  const areas: GameJson[] = [
    { $type: "AtmosphereAreaSettings", sunColor: 1, moonColor: 1, skydomeColor: 1, skylightColor: 1, moonGlowIntensity: 1, starMapIntensity: null, galaxyIntensity: null, turbidity: 5 },
    { $type: "CameraAreaSettings", ISO: 6400, automated: 0, cameraFarPlane: 600 },
    { $type: "LightAreaSettings", sunColor: 1, moonColor: 1, sunSize: null, moonSize: 1 },
    { $type: "CloudAreaSettings", cloudCirrusOpacity: 1 },
  ];
  return { Data: { RootChunk: { $type: "worldEnvironmentAreaParameters", renderAreaSettings: { areaParameters: areas.map((Data, i) => ({ HandleId: String(i), Data })) } } } };
};

test("a mesh wears our materials: one a piece, in both copies, with the one look", () => {
  const from = meshOf(2);
  const root = wear(from, [glow([10, 20, 30], 3), black()]).Data.RootChunk;
  assert.equal(root.appearances.length, 1);
  assert.equal(root.appearances[0].Data.name.$value, "default");
  const names = root.appearances[0].Data.chunkMaterials.map((c: GameJson) => c.$value);
  assert.deepEqual(names, root.materialEntries.map((m: GameJson) => m.name.$value));
  const files = root.localMaterialBuffer.rawData.Data.Files.map((f: GameJson) => f.RootChunk);
  assert.deepEqual(files, root.localMaterialBuffer.materials);
  assert.deepEqual(files[0].values[1].EmissiveColor, { $type: "Color", Alpha: 255, Blue: 30, Green: 20, Red: 10 });
  assert.equal(files[0].values[2].EmissiveEV, 3);
  assert.equal(files[1].values.length, 1);
  assert.deepEqual([root.localMaterialInstances, root.preloadLocalMaterialInstances, root.externalMaterials, root.preloadExternalMaterials], [[], [], [], []]);
  assert.deepEqual(from, meshOf(2));
  assert.throws(() => wear(meshOf(1), [black(), black()]), /1 pieces for 2/);
});

test("the darkness: sun, moon, sky and stars black, the camera kept and seeing across the dome", () => {
  const areas = (json: GameJson) => Object.fromEntries(json.Data.RootChunk.renderAreaSettings.areaParameters.map((a: GameJson) => [a.Data.$type, a.Data]));
  const a = areas(environmentJson(environment(), { reach: 8400 }));
  for (const c of [a.AtmosphereAreaSettings.sunColor, a.AtmosphereAreaSettings.skydomeColor, a.LightAreaSettings.sunColor]) {
    assert.deepEqual(c.Elements, [{ Point: 12, Value: { $type: "HDRColor", Alpha: 0, Blue: 0, Green: 0, Red: 0 } }]);
  }
  assert.equal(a.AtmosphereAreaSettings.starMapIntensity.Elements[0].Value, 0);
  assert.equal(a.AtmosphereAreaSettings.turbidity, 5);
  assert.deepEqual([a.CameraAreaSettings.ISO, a.CameraAreaSettings.cameraFarPlane], [6400, 20000]);
  const lit = areas(environmentJson(environment(), { reach: 30000, sunlight: { color: [1, 0.3, 0], strength: 0.001 } }));
  assert.deepEqual(lit.LightAreaSettings.sunColor.Elements[0].Value, { $type: "HDRColor", Alpha: 0.001, Blue: 0, Green: 0.3, Red: 1 });
  assert.equal(lit.CameraAreaSettings.cameraFarPlane, 30000);
  const other = environment();
  delete other.Data.RootChunk.renderAreaSettings.areaParameters[2].Data.moonSize;
  assert.throws(() => environmentJson(other, { reach: 1 }), /no moonSize/);
});

const level = (change: (l: LevelFile) => void = () => {}): LevelFile => {
  const l = newLevel("Data Fortress");
  change(l);
  return l;
};

test("a level's surroundings take its own values", () => {
  const l = level((v) => {
    v.ground.color = "#ff8000";
    v.sun = { shown: true, azimuth: 90, elevation: 30, size: 10, color: "#ff0000", strength: 2 };
  });
  const look = levelLook(l);
  assert.deepEqual(look.problems, []);
  assert.equal(look.radius, l.sky.radius);
  assert.ok(look.files.every((f) => f.path.startsWith("mod\\edgespace\\data_fortress\\")));
  assert.equal(new Set(look.files.map((f) => f.path)).size, look.files.length);
  const files = new Map(look.files.map((f) => [f.path.split("\\").pop()!, f]));
  for (const p of look.pieces) assert.ok(files.has(p.mesh.split("\\").pop()!), p.mesh);
  const glowOf = (name: string) => files.get(name)!.finish(meshOf(1)).Data.RootChunk.localMaterialBuffer.materials[0].values;
  assert.deepEqual(glowOf("lines_0.mesh")[1].EmissiveColor, { $type: "Color", Alpha: 255, Blue: 0, Green: 128, Red: 255 });
  assert.equal(glowOf("sun.mesh")[2].EmissiveEV, GLOW_EV.sun + 1);
  assert.equal(files.get("sky.mesh")!.finish(meshOf(STRIPS)).Data.RootChunk.materialEntries.length, STRIPS);

  // The sun: due east, 30 degrees up, 10 degrees across from V's eyes, and all of it inside the dome.
  const sun = look.pieces.find((p) => p.mesh.endsWith("sun.mesh"))!;
  const [x, y, z] = [sun.position[0], sun.position[1], sun.position[2] - 1.6], away = Math.hypot(x, y, z);
  close(y, 0, 1e-6);
  close((Math.atan2(z, x) * 180) / Math.PI, 30, 1e-6);
  close((2 * Math.asin(sun.scale[0] / 2 / away) * 180) / Math.PI, 10, 1e-6);
  assert.ok(away + sun.scale[0] / 2 < look.radius * 0.98);
  // The black sheet reaches past the dome; the unseen ground is under V's feet.
  assert.ok(look.pieces.find((p) => p.mesh.endsWith("floor.mesh"))!.scale[0] / 2 > look.radius);
  assert.deepEqual([look.solid.center[2] + look.solid.size[2] / 2, look.solid.size[0]], [0, 4000]);
});

test("what a level leaves out is left out, and what the bake changes is told", () => {
  const bare = levelLook(level((l) => {
    l.ground.show = "none";
    l.sun.shown = false;
    l.sky.image = "sky.png";
  }));
  assert.deepEqual(bare.files.map((f) => f.path.split("\\").pop()), ["sky.mesh", "darkness.envparam"]);
  assert.equal(bare.pieces.length, 1);
  assert.match(bare.problems.join("\n"), /picture is not baked/);
  const wide = levelLook(level((l) => (l.ground.size = [16000, 16000])));
  assert.ok(wide.radius > Math.hypot(8000, 8000) && wide.radius <= 18000);
  assert.match(wide.problems[0], /so the whole ground fits/);
  assert.match(levelLook(level((l) => (l.sky.radius = 90000))).problems[0], /draws no farther/);
});

test("the writer reads a game file once, imports a shape in its own folder, and stays inside the mod's", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-test-"));
  try {
    const archive = path.join(root, "archive"), work = path.join(root, "work");
    fs.mkdirSync(work);
    const calls: string[] = [];
    const call = async (method: string, p: Record<string, unknown>) => {
      calls.push(method);
      if (method === "cr2w.toJson") fs.writeFileSync(p.outFile as string, JSON.stringify(meshOf(1)));
      if (method === "cr2w.fileToJson") fs.writeFileSync(p.outFile as string, JSON.stringify({ ...meshOf(1), imported: true }));
      if (method === "project.import") assert.ok(readGlb(new Uint8Array(fs.readFileSync(p.file as string))).length === 1 && p.template === LOOK_SOURCES.plane && String(p.archiveDir).startsWith(work));
      if (method === "cr2w.fromJson") {
        fs.mkdirSync(path.dirname(p.outFile as string), { recursive: true });
        fs.copyFileSync(p.jsonFile as string, p.outFile as string);
      }
    };
    const w = new BakeWriter(call, archive, work);
    const plain = { from: LOOK_SOURCES.plane, finish: (j: GameJson) => j };
    await w.write({ path: "mod\\edgespace\\a\\one.mesh", ...plain });
    await w.write({ path: "mod\\edgespace\\a\\two.mesh", ...plain, glb: () => shapeGlb([ball()]) });
    await w.write({ path: "mod\\edgespace\\a\\three.mesh", ...plain });
    assert.deepEqual(calls, ["cr2w.toJson", "cr2w.fromJson", "project.import", "cr2w.fileToJson", "cr2w.fromJson", "cr2w.fromJson"]);
    assert.equal(JSON.parse(fs.readFileSync(path.join(archive, "mod", "edgespace", "a", "two.mesh"), "utf8")).imported, true);
    assert.throws(() => new BakeWriter(call, archive, archive), /not empty/);
    assert.throws(() => onDisk(archive, "mod\\..\\..\\x"), /not a path in a mod/);
    assert.throws(() => onDisk(archive, "base\\x.mesh"), /not a path in a mod/);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
