import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { chunkBytes, cloudFiles, cloudPaths, entityJson, meshJson, objectPoints, textureJson, textureNumbers, worldSize, type CloudTemplates } from "../src/bake/cloud";
import type { GameJson } from "../src/bake/files";
import { decodePicture } from "../src/bake/pictures";
import { CHUNK_POINTS, hashText, rgb } from "../src/points";
import { readGlb } from "../src/glb";
import { PointMaker } from "../src/surface";

// Stand-ins for the game's files: written here by hand with only what the bake looks at, nothing
// copied from the game. tools/bake/check-cloud.mjs runs the same code on the real ones.
const name = (v: string) => ({ $type: "CName", $storage: "string", $value: v });
const ref = (v: string) => ({ DepotPath: { $type: "ResourcePath", $storage: "string", $value: v }, Flags: "Default" });
const file = (root: GameJson): GameJson => ({ Header: {}, Data: { Version: 195, RootChunk: root, EmbeddedFiles: [] } });

const texture = (): GameJson =>
  file({
    $type: "CBitmapTexture", width: 512, height: 512, setup: { rawFormat: "TRF_HDRFloat", compression: "TCM_None" },
    renderTextureResource: { renderResourceBlobPC: { HandleId: "0", Data: { header: { sizeInfo: { width: 512, height: 512 }, textureInfo: { textureDataSize: 4194304 } }, textureData: { Bytes: "" } } } },
  });
const material = (n: number) => ({ $type: "CMaterialInstance", values: [{ $type: "rRef:ITexture", WorldPosTex: ref(`their\\pos${n}.xbm`) }, { $type: "Float", ParticleSize: 0.5 }, { $type: "rRef:ITexture", WorldColorTex: ref(`their\\col${n}.xbm`) }, { $type: "Float", WorldSize: 0.25 }] });
const mesh = (): GameJson =>
  file({
    $type: "CMesh",
    appearances: [{ HandleId: "0", Data: { name: name("other"), chunkMaterials: [name("m0")] } }, { HandleId: "1", Data: { name: name("default"), chunkMaterials: [name("m1")] } }],
    materialEntries: [{ index: 0, isLocalInstance: 1, name: name("m0") }, { index: 1, isLocalInstance: 1, name: name("m1") }],
    localMaterialBuffer: { materials: [material(0), material(1)], rawData: { Data: { Files: [{ RootChunk: material(0) }, { RootChunk: material(1) }] } } },
  });
const part = (n: string): GameJson => ({
  $type: "entMeshComponent", id: `id ${n}`, name: name(n), mesh: ref("their\\soup.mesh"), meshAppearance: name("theirs"), numInstances: 1500, parentTransform: { HandleRefId: "2" },
  localTransform: { Position: { x: { Bits: 5 }, y: { Bits: 6 }, z: { Bits: 7 } }, Orientation: { $type: "Quaternion", i: 0, j: 0, k: 1, r: 0 } }, visualScale: { $type: "Vector3", X: 3, Y: 3, Z: 3 },
});
const entity = (): GameJson =>
  file({
    $type: "entEntityTemplate",
    components: [part("a wall"), { $type: "entEffectSpawnerComponent", name: name("spawner") }, ...["04", "03", "02", "07", "01"].map((n) => part(`Cyberparticles${n}`))],
    resolvedDependencies: [ref("their\\soup.mesh")],
  });
const templates = (): CloudTemplates => ({ texture: texture(), mesh: mesh(), entity: entity() });

const ring = new Uint8Array(fs.readFileSync(path.join("test", "fixtures", "models", "ring.glb")));
const look = { density: 40, tint: "#19f3ff" };

test("the bake's points are the editor's, at the object's size", async () => {
  const points = await objectPoints(ring, { id: "obj_abc123", scale: 2, density: 100 }, look, decodePicture);
  const parts = readGlb(ring);
  const area = parts.reduce((s, p) => s + p.area, 0);
  assert.equal(points.count, Math.round(area * 4 * 100));
  // What the page does: the model's points in its own space, drawn at the object's size.
  const positions = new Float32Array(points.count * 3), colors = new Float32Array(points.count * 3);
  const maker = new PointMaker(parts, points.count, hashText("obj_abc123"), rgb(look.tint), positions, colors);
  while (maker.round());
  assert.deepEqual(points.positions, positions.map((v) => v * 2));
  assert.deepEqual(points.colors, colors);
  assert.deepEqual([points.capped, points.problems], [false, []]);
  assert.equal((await objectPoints(ring, { id: "o", scale: 1000 }, look, decodePicture)).capped, true);
});

test("a chunk's bytes are its points, each with a 1, filled up from the object's first point when it is not full", () => {
  const n = CHUNK_POINTS + 3;
  const values = Float32Array.from({ length: n * 3 }, (_, i) => i / 8);
  const read = (chunk: number) => new Float32Array(chunkBytes(values, chunk).buffer);
  const first = read(0), second = read(1);
  assert.equal(first.length, CHUNK_POINTS * 4);
  assert.deepEqual([...first.slice(0, 8)], [0, 0.125, 0.25, 1, 0.375, 0.5, 0.625, 1]);
  assert.equal(first[(CHUNK_POINTS - 1) * 4], ((CHUNK_POINTS - 1) * 3) / 8);
  const at = (i: number) => [...second.slice(i * 4, i * 4 + 3)];
  assert.deepEqual(at(0), [...values.slice(CHUNK_POINTS * 3, CHUNK_POINTS * 3 + 3)]);
  assert.deepEqual(at(3), [0, 0.125, 0.25]);
  assert.deepEqual(at(CHUNK_POINTS - 1), [...values.slice((CHUNK_POINTS - 4) * 3, (CHUNK_POINTS - 3) * 3)]);
  assert.deepEqual([...new Float32Array(chunkBytes(values, 0, 0.25).buffer).slice(4, 8)], [1.5, 2, 2.5, 1]);
  assert.throws(() => chunkBytes(values, 2), /no chunk 2/);
});

test("a cloud texture holds the bytes and leaves its template alone", () => {
  const from = texture();
  const bytes = chunkBytes(Float32Array.from([1.5, -2.25, 1e-7]), 0);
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
  assert.deepEqual(buffer.materials[0], material(0));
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
  const root = entityJson(entity(), ["mod\\a_0.mesh", "mod\\a_1.mesh"]).Data.RootChunk;
  assert.deepEqual(root.components.map((c: GameJson) => c.name.$value), ["spawner", "Cyberparticles04", "Cyberparticles03"]);
  assert.deepEqual(root.resolvedDependencies.map((d: GameJson) => d.DepotPath.$value), ["mod\\a_0.mesh", "mod\\a_1.mesh"]);
  const c = root.components[2];
  assert.equal(c.mesh.DepotPath.$value, "mod\\a_1.mesh");
  assert.equal(c.numInstances * 64, CHUNK_POINTS);
  assert.deepEqual([c.parentTransform, c.meshAppearance.$value, c.localTransform.Position.z.Bits, c.localTransform.Orientation.r, c.visualScale.X], [null, "default", 0, 1, 1]);
  assert.throws(() => entityJson(entity(), []), /1 to 4/);
  assert.throws(() => entityJson(entity(), ["1", "2", "3", "4", "5"]), /1 to 4/);
  const other = entity();
  other.Data.RootChunk.components.splice(2, 1);
  assert.throws(() => entityJson(other, ["m"]), /no Cyberparticles04/);
});

test("a cloud's files: two textures and a mesh a chunk, and one entity, that name each other", async () => {
  assert.deepEqual(cloudPaths("Data Fortress", "obj_1", 5), {
    entity: "mod\\edgespace\\data_fortress\\obj_1.ent",
    chunks: [{ mesh: "mod\\edgespace\\data_fortress\\obj_1_0.mesh", position: "mod\\edgespace\\data_fortress\\obj_1_0_position.xbm", color: "mod\\edgespace\\data_fortress\\obj_1_0_color.xbm" }],
  });
  const count = CHUNK_POINTS + 10;
  const points = { count, positions: new Float32Array(count * 3).fill(2), colors: new Float32Array(count * 3).fill(0.5), capped: false, problems: [] };
  const files = cloudFiles("lvl", "obj_1", points, templates());
  assert.equal(files.length, 7);
  const byPath = new Map(files.map((f) => [f.path, f.json()]));
  const ent = byPath.get("mod\\edgespace\\lvl\\obj_1.ent");
  for (const c of ent.Data.RootChunk.components.slice(1)) {
    const m = byPath.get(c.mesh.DepotPath.$value).Data.RootChunk.localMaterialBuffer.materials[1];
    assert.equal(textureNumbers(byPath.get(m.values[0].WorldPosTex.DepotPath.$value))[0], 8, "a place is divided by the material's WorldSize");
    assert.equal(textureNumbers(byPath.get(m.values[2].WorldColorTex.DepotPath.$value))[0], 0.5);
  }
  assert.deepEqual(cloudFiles("lvl", "obj_1", { ...points, count: 0 }, templates()), []);
});
