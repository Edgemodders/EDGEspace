import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { CloudPacker, chunkBytes, cloudPath, chunkPaths, entityJson, instances, meshJson, modelSurface, objectPoints, textureJson, textureNumbers, worldSize, type CloudTemplates, type Points } from "../src/bake/cloud";
import type { GameJson } from "../src/bake/files";
import { decodePicture } from "../src/bake/pictures";
import { CHUNK_POINTS, hashText, rgb } from "../src/points";
import { entity, material, mesh, texture } from "./fixtures/clouds";
import { readGlb } from "../src/glb";
import { PointMaker } from "../src/surface";

const templates = (): CloudTemplates => ({ texture: texture(), mesh: mesh(), entity: entity() });

const ring = new Uint8Array(fs.readFileSync(path.join("test", "fixtures", "models", "ring.glb")));
const look = { density: 40, tint: "#19f3ff" };

test("the bake's points are the editor's, at the object's size", async () => {
  const model = await modelSurface(ring, decodePicture);
  const points = objectPoints(model, { id: "obj_abc123", scale: 2, density: 100 }, look);
  const parts = readGlb(ring);
  const area = parts.reduce((s, p) => s + p.area, 0);
  assert.equal(points.count, Math.round(area * 4 * 100));
  // What the page does: the model's points in its own space, drawn at the object's size.
  const positions = new Float32Array(points.count * 3), colors = new Float32Array(points.count * 3);
  const maker = new PointMaker(parts, points.count, hashText("obj_abc123"), rgb(look.tint), positions, colors);
  while (maker.round());
  assert.deepEqual(points.positions, positions.map((v) => v * 2));
  assert.deepEqual(points.colors, colors);
  assert.deepEqual([points.capped, model.problems], [false, []]);
  // The model is read once for all the objects that show it: a second one gets the same points.
  assert.deepEqual(objectPoints(model, { id: "obj_abc123", scale: 2, density: 100 }, look), points);
  assert.equal(objectPoints(model, { id: "o", scale: 1000 }, look).capped, true);
});

test("a chunk's bytes are its points, each with a 1, repeated to its end when it is not full", () => {
  const values = Float32Array.from({ length: 9 }, (_, i) => i / 8);
  const out = new Float32Array(chunkBytes(values, 3).buffer);
  assert.equal(out.length, CHUNK_POINTS * 4);
  assert.deepEqual([...out.slice(0, 16)], [0, 0.125, 0.25, 1, 0.375, 0.5, 0.625, 1, 0.75, 0.875, 1, 1, 0, 0.125, 0.25, 1]);
  assert.deepEqual([...out.slice(-4)], [...out.slice(((CHUNK_POINTS - 1) % 3) * 4).slice(0, 4)]);
  assert.deepEqual([...new Float32Array(chunkBytes(values, 2, 0.25).buffer).slice(4, 8)], [1.5, 2, 2.5, 1]);
  for (const n of [0, 4, CHUNK_POINTS + 1]) assert.throws(() => chunkBytes(values, n), /A chunk has 1 to/);
});

test("a cloud is drawn for as many points as it has, 64 at a time", () => {
  assert.deepEqual([1, 64, 65, CHUNK_POINTS].map(instances), [1, 1, 2, 4096]);
});

test("a cloud texture holds the bytes and leaves its template alone", () => {
  const from = texture();
  const bytes = chunkBytes(Float32Array.from([1.5, -2.25, 1e-7]), 1);
  const out = textureJson(from, bytes);
  assert.deepEqual([...textureNumbers(out).slice(0, 5)], [1.5, -2.25, Math.fround(1e-7), 1, 1.5]);
  assert.deepEqual(from, texture());
  const small = texture();
  small.Data.RootChunk.renderTextureResource.renderResourceBlobPC.Data.header.sizeInfo.width = 256;
  assert.throws(() => textureJson(small, bytes), /not as this version of EDGEspace knows it \(another size\)/);
  assert.throws(() => textureJson(mesh(), bytes), /no pixels/);
});

test("the cloud mesh names our textures in its default look, in both copies, and nowhere else", () => {
  const from = mesh();
  const buffer = meshJson(from, "mod\\p.xbm", "mod\\c.xbm").Data.RootChunk.localMaterialBuffer;
  for (const m of [buffer.materials[1], buffer.rawData.Data.Files[1].RootChunk]) {
    assert.equal(m.values[0].WorldPosTex.DepotPath.$value, "mod\\p.xbm");
    assert.equal(m.values[2].WorldColorTex.DepotPath.$value, "mod\\c.xbm");
    assert.equal(m.values[1].ParticleSize, 0.5);
  }
  // A size of its own, once, in both copies.
  const sized = meshJson(from, "p", "c", 0.2).Data.RootChunk.localMaterialBuffer;
  for (const m of [sized.materials[1], sized.rawData.Data.Files[1].RootChunk]) assert.deepEqual(m.values.filter((v: GameJson) => v.ParticleSize !== undefined), [{ $type: "Float", ParticleSize: 0.2 }]);
  assert.deepEqual(buffer.materials[0], material(0));
  // Points far from V stand only below 0 (seen in the game), whether the game's material names it or not.
  const named = mesh();
  named.Data.RootChunk.localMaterialBuffer.materials[1].values.push({ $type: "Float", UnRevealTime: 0 });
  for (const m of [buffer.materials[1], buffer.rawData.Data.Files[1].RootChunk, meshJson(named, "p", "c").Data.RootChunk.localMaterialBuffer.materials[1]])
    assert.deepEqual(m.values.filter((v: GameJson) => v.UnRevealTime !== undefined), [{ $type: "Float", UnRevealTime: -10 }]);
  assert.deepEqual(from, mesh());
  const bare = mesh();
  bare.Data.RootChunk.localMaterialBuffer.materials[1].values.splice(2, 1);
  assert.throws(() => meshJson(bare, "p", "c"), /no textures/);
  const none = mesh();
  none.Data.RootChunk.appearances.pop();
  assert.throws(() => meshJson(none, "p", "c"), /no default look/);
});

test("the size the material gives a cloud is read from both its copies", () => {
  assert.equal(worldSize(mesh()), 0.25);
  const values = (m: GameJson) => m.Data.RootChunk.localMaterialBuffer.materials[1].values;
  const none = mesh(), two = mesh(), zero = mesh();
  values(none).pop();
  values(two)[3].WorldSize = 0.5;
  for (const m of [zero.Data.RootChunk.localMaterialBuffer.materials[1], zero.Data.RootChunk.localMaterialBuffer.rawData.Data.Files[1].RootChunk]) m.values[3].WorldSize = 0;
  for (const m of [none, two, zero]) assert.throws(() => worldSize(m), /no size in its material/);
});

test("the entity keeps the spawner and one cloud part a chunk, at its own place and size", () => {
  const root = entityJson(entity(), [{ mesh: "mod\\a_0.mesh", points: CHUNK_POINTS }, { mesh: "mod\\a_1.mesh", points: 100 }]).Data.RootChunk;
  assert.deepEqual(root.components.map((c: GameJson) => c.name.$value), ["spawner", "Cyberparticles04", "Cyberparticles03"]);
  assert.deepEqual(root.resolvedDependencies.map((d: GameJson) => d.DepotPath.$value), ["mod\\a_0.mesh", "mod\\a_1.mesh"]);
  const c = root.components[2];
  assert.equal(c.mesh.DepotPath.$value, "mod\\a_1.mesh");
  assert.deepEqual([root.components[1].numInstances * 64, c.numInstances], [CHUNK_POINTS, 2]);
  assert.deepEqual([c.parentTransform, c.meshAppearance.$value, c.localTransform.Position.z.Bits, c.localTransform.Orientation.r, c.visualScale.X], [null, "default", 0, 1, 1]);
  assert.throws(() => entityJson(entity(), []), /1 to 4/);
  assert.throws(() => entityJson(entity(), ["1", "2", "3", "4", "5"].map((mesh) => ({ mesh, points: 1 }))), /1 to 4/);
  const other = entity();
  other.Data.RootChunk.components.splice(2, 1);
  assert.throws(() => entityJson(other, [{ mesh: "m", points: 1 }]), /no Cyberparticles04/);
});

/** `count` points in a row along X, a metre apart from `from`, all of one colour. */
const row = (count: number, color: number, from = 0): Points => ({
  count, capped: false,
  positions: Float32Array.from({ length: count * 3 }, (_, i) => (i % 3 ? 0 : from + (i / 3) % 100)),
  colors: new Float32Array(count * 3).fill(color),
});
/** Packs these, and reads every point back from the files, from each entity down, as the game goes. */
function packed(list: { points: Points; position: [number, number, number]; yaw: number }[]) {
  const packer = new CloudPacker("Data Fortress", templates());
  const files = new Map<string, GameJson>();
  for (const o of list) for (const f of packer.add(o.points, o)) files.set(f.path, f.json());
  for (const f of packer.end()) files.set(f.path, f.json());
  const places: number[][] = [], colors: number[] = [];
  for (const c of packer.clouds) {
    for (const part of files.get(c.path).Data.RootChunk.components.slice(1)) {
      const m = files.get(part.mesh.DepotPath.$value).Data.RootChunk.localMaterialBuffer.materials[1];
      const at = textureNumbers(files.get(m.values[0].WorldPosTex.DepotPath.$value)), color = textureNumbers(files.get(m.values[2].WorldColorTex.DepotPath.$value));
      // The material multiplies a place by its WorldSize, 0.25 in the stand-in.
      for (let i = 0; i < part.numInstances * 64; i++) {
        places.push([0, 1, 2].map((a) => at[i * 4 + a] * 0.25));
        colors.push(color[i * 4]);
      }
    }
  }
  return { packer, files, places, colors };
}

test("objects share the chunks, each point where its object stands and turned as it is", () => {
  assert.deepEqual(chunkPaths("Data Fortress", 2), { mesh: "mod\\edgespace\\data_fortress\\points_2.mesh", position: "mod\\edgespace\\data_fortress\\points_2_position.xbm", color: "mod\\edgespace\\data_fortress\\points_2_color.xbm" });
  const { packer, files, places, colors } = packed([
    { points: row(64, 0.25), position: [10, 20, 30], yaw: 0 },
    { points: row(32, 0.5), position: [-5, 0, 1], yaw: 90 },
    { points: row(0, 1), position: [0, 0, 0], yaw: 0 },
  ]);
  // Two textures, a mesh and an entity for all of them.
  assert.deepEqual([...files.keys()].sort(), [cloudPath("Data Fortress", 0), ...Object.values(chunkPaths("Data Fortress", 0))].sort());
  assert.deepEqual([packer.points, packer.chunks, packer.clouds.length], [96, 1, 1]);
  // 96 points are two instances, so 32 are drawn a second time and no more.
  assert.equal(places.length, 128);
  assert.deepEqual([places[0], places[63]], [[10, 20, 30], [73, 20, 30]]);
  // A quarter turn, counter-clockwise from above: along X becomes along Y.
  assert.ok(Math.abs(places[95][0] + 5) < 1e-5 && Math.abs(places[95][1] - 31) < 1e-5 && places[95][2] === 1);
  assert.deepEqual([colors[63], colors[64], colors[95], colors[96]], [0.25, 0.5, 0.5, 0.25]);
  const { min, max } = packer.clouds[0].bounds;
  assert.ok(Math.abs(min[0] + 5) < 1e-5);
  assert.deepEqual([min[1], min[2], max[0], max[2]], [0, 1, 73, 30]);
  assert.deepEqual(packed([]).packer.clouds, []);
});

test("an object goes on into the next chunk, and a fifth chunk into a second entity with a box of its own", () => {
  const { packer, files, places, colors } = packed([
    { points: row(CHUNK_POINTS - 10, 0.25), position: [0, 0, 0], yaw: 0 },
    { points: row(CHUNK_POINTS * 3 + 10, 0.5), position: [0, 500, 0], yaw: 0 },
    { points: row(64, 0.75), position: [0, -900, 0], yaw: 0 },
  ]);
  assert.deepEqual([packer.chunks, packer.points, places.length], [5, CHUNK_POINTS * 4 + 64, CHUNK_POINTS * 4 + 64]);
  assert.deepEqual(packer.clouds.map((c) => c.points), [CHUNK_POINTS * 4, 64]);
  assert.deepEqual(packer.clouds.map((c) => [c.bounds.min[1], c.bounds.max[1]]), [[0, 500], [-900, -900]]);
  assert.equal(files.size, 5 * 3 + 2);
  // Every point once, in order.
  assert.deepEqual([colors[CHUNK_POINTS - 11], colors[CHUNK_POINTS - 10], colors[CHUNK_POINTS * 4 - 1], colors[CHUNK_POINTS * 4]], [0.25, 0.5, 0.5, 0.75]);
  assert.deepEqual(places[CHUNK_POINTS], [10, 500, 0]);
});

test("points of another size start a chunk of their own", () => {
  const packer = new CloudPacker("Data Fortress", templates()), files = new Map<string, GameJson>();
  const points = (count: number) => ({ count, positions: new Float32Array(count * 3), colors: new Float32Array(count * 3) }), here = { position: [0, 0, 0] as [number, number, number], yaw: 0 };
  for (const [n, size] of [[64, undefined], [64, undefined], [64, 0.1], [128, 0.1], [64, 0.2]] as const) for (const f of packer.add(points(n), here, size)) files.set(f.path, f.json());
  for (const f of packer.end()) files.set(f.path, f.json());
  assert.deepEqual([packer.chunks, packer.points, packer.clouds.length], [3, 384, 1]);
  const sizes = [0, 1, 2].map((n) => files.get(chunkPaths("Data Fortress", n).mesh)!.Data.RootChunk.localMaterialBuffer.materials[1].values.find((v: GameJson) => v.ParticleSize !== undefined).ParticleSize);
  assert.deepEqual(sizes, [0.5, 0.1, 0.2]);
});
