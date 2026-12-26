import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import * as THREE from "three";
import * as jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { decodePicture } from "../src/bake/pictures";
import { readGlb } from "../src/glb";
import type { Vec3 } from "../src/model";
import { PointMaker, areaSums, loadPictures, shrink, srgbToLinear, triangleAt, type SurfacePart } from "../src/surface";

const models = path.join("test", "fixtures", "models");

/** A GLB from its JSON and the bytes of its views, in order. */
function glb(json: Record<string, unknown>, views: { data: ArrayBufferView; stride?: number }[]): Uint8Array {
  const pad = (b: Buffer, fill = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);
  let offset = 0;
  const bufferViews: unknown[] = [];
  const bin = Buffer.concat(views.map((v) => {
    const b = Buffer.from(v.data.buffer, v.data.byteOffset, v.data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: b.length, ...(v.stride ? { byteStride: v.stride } : {}) });
    const out = pad(b);
    offset += out.length;
    return out;
  }));
  const text = pad(Buffer.from(JSON.stringify({ asset: { version: "2.0" }, scene: 0, bufferViews, buffers: [{ byteLength: bin.length }], ...json })), 0x20);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + bin.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  mid.writeUInt32LE(bin.length, 0);
  mid.writeUInt32LE(0x004e4942, 4);
  return new Uint8Array(Buffer.concat([head, text, mid, bin]));
}

/** What three makes of the same file: each mesh's corners in the model's space, Z up, triangle by triangle. */
async function byThree(file: Uint8Array): Promise<{ corners: number[]; colors?: number[] }[]> {
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
  const result = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, "");
  const root = new THREE.Group();
  result.scene.rotation.x = Math.PI / 2;
  root.add(result.scene);
  root.updateMatrixWorld(true);
  const out: { corners: number[]; colors?: number[] }[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute("position"), col = mesh.geometry.getAttribute("color"), index = mesh.geometry.getIndex();
    const corners: number[] = [], colors: number[] = [];
    for (let i = 0; i < (index ? index.count : pos.count); i++) {
      const at = index ? index.getX(i) : i;
      corners.push(...new THREE.Vector3().fromBufferAttribute(pos, at).applyMatrix4(mesh.matrixWorld).toArray());
      if (col) colors.push(col.getX(at), col.getY(at), col.getZ(at));
    }
    out.push({ corners, ...(col ? { colors } : {}) });
  });
  return out;
}

function sameAsThree(parts: SurfacePart[], three: { corners: number[]; colors?: number[] }[]): void {
  assert.equal(parts.length, three.length);
  parts.forEach((p, k) => {
    const order = p.index ?? Uint32Array.from({ length: p.positions.length / 3 }, (_, i) => i);
    assert.equal(order.length * 3, three[k].corners.length);
    assert.equal(!!p.colors, !!three[k].colors);
    order.forEach((at, i) => {
      for (let j = 0; j < 3; j++) {
        assert.ok(Math.abs(p.positions[at * 3 + j] - three[k].corners[i * 3 + j]) < 1e-4, `part ${k}, corner ${i}`);
        if (p.colors) assert.ok(Math.abs(p.colors[at * 3 + j] - three[k].colors![i * 3 + j]) < 1e-6);
      }
    });
  });
}

const quad = Float32Array.from([0, 0, 0, 2, 0, 0, 0, 2, 0, 2, 2, 0]);

test("a GLB's surface is what three's loader makes of it: the test models", async () => {
  for (const name of ["box.glb", "pyramid.glb", "ring.glb"]) {
    const file = new Uint8Array(fs.readFileSync(path.join(models, name)));
    sameAsThree(readGlb(file), await byThree(file));
  }
});

test("a GLB's surface is what three's loader makes of it: nested and turned nodes, strips, fans, packed numbers", async () => {
  // Corners as whole numbers from -1 to 1, 8 bytes apart, and colours as bytes, with alpha.
  const packed = Int16Array.from([0, 0, 0, 0, 32767, 0, 0, 0, 0, 32767, 0, 0, 32767, 32767, -32767, 0]);
  const file = glb({
    extensionsUsed: ["KHR_mesh_quantization"],
    scenes: [{ nodes: [0, 3] }],
    nodes: [
      { translation: [3, 1, -2], rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], children: [1, 2] },
      { mesh: 0, scale: [1, 2, 3] },
      { mesh: 1, matrix: [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 5, 6, 7, 1] },
      { mesh: 2, rotation: [0.5, 0.5, 0.5, 0.5] },
    ],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 5 }, { attributes: { POSITION: 0 }, indices: 2 }] },
      { primitives: [{ attributes: { POSITION: 0 }, mode: 6 }, { attributes: { POSITION: 0 }, mode: 1 }] },
      { primitives: [{ attributes: { POSITION: 3, COLOR_0: 4 }, indices: 2 }] },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [0, 0, 0], max: [2, 2, 0] },
      { bufferView: 1, componentType: 5121, count: 4, type: "SCALAR" },
      { bufferView: 2, componentType: 5125, count: 6, type: "SCALAR" },
      { bufferView: 3, componentType: 5122, normalized: true, count: 4, type: "VEC3", min: [0, 0, -1], max: [1, 1, 0] },
      { bufferView: 4, componentType: 5121, normalized: true, count: 4, type: "VEC4" },
    ],
  }, [
    { data: quad },
    { data: Uint8Array.from([0, 1, 2, 3]) },
    { data: Uint32Array.from([0, 1, 2, 2, 1, 3]) },
    { data: packed, stride: 8 },
    { data: Uint8Array.from([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 51, 102, 153, 255]) },
  ]);
  const parts = readGlb(file);
  assert.equal(parts.length, 4, "the lines are left out");
  sameAsThree(parts, await byThree(file));
});

test("Y up becomes Z up, and areas are the model's own after its nodes' sizes", () => {
  const file = glb({
    scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, scale: [1, 3, 1] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.1, 0.2, 0.3, 1] } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: "VEC3" }, { bufferView: 1, componentType: 5123, count: 6, type: "SCALAR" }],
  }, [{ data: quad }, { data: Uint16Array.from([0, 1, 2, 2, 1, 3]) }]);
  const [part] = readGlb(file);
  assert.equal(part.area, 12);
  assert.deepEqual([...part.positions.slice(9)].map((v) => v + 0), [2, 0, 6]);
  assert.deepEqual(part.base, [0.1, 0.2, 0.3]);
});

test("a file that is no GLB, is cut short or is packed says so", () => {
  assert.throws(() => readGlb(new Uint8Array(40)), /not a GLB/);
  const whole = new Uint8Array(fs.readFileSync(path.join(models, "box.glb")));
  assert.throws(() => readGlb(whole.subarray(0, whole.length - 40)), /cut short/);
  const base = { scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }], accessors: [{ bufferView: 0, componentType: 5126, count: 4, type: "VEC3" }] };
  assert.throws(() => readGlb(glb({ ...base, meshes: [{ primitives: [{ attributes: { POSITION: 0 }, extensions: { KHR_draco_mesh_compression: {} } }] }] }, [{ data: quad }])), /Draco/);
  assert.throws(() => readGlb(glb({ ...base, accessors: [{ bufferView: 0, componentType: 5126, count: 5, type: "VEC3" }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }] }, [{ data: quad }])), /cut short/);
});

/** Runs a maker to its end. */
function make(parts: SurfacePart[], count: number, seed: number, own: Vec3 = [1, 1, 1]): { positions: Float32Array; colors: Float32Array } {
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const maker = new PointMaker(parts, count, seed, own, positions, colors);
  while (maker.round());
  assert.equal(maker.done, count);
  return { positions, colors };
}
/** A square on the ground, `side` metres, from (x, 0). */
function square(x: number, side: number, more: Partial<SurfacePart> = {}): SurfacePart {
  const part: SurfacePart = { positions: Float32Array.from([x, 0, 0, x + side, 0, 0, x, side, 0, x + side, side, 0]), index: Uint32Array.from([0, 1, 2, 2, 1, 3]), base: [1, 1, 1], area: side * side, ...more };
  return part;
}

test("points spread evenly by area, the same each time, in an even mix", () => {
  const parts = () => [square(0, 1), square(10, 3)];
  const a = make(parts(), 20000, 7), b = make(parts(), 20000, 7), c = make(parts(), 20000, 8);
  assert.deepEqual(a.positions, b.positions);
  assert.notDeepEqual(a.positions, c.positions);
  const inSmall = (n: number) => Array.from({ length: n }, (_, i) => a.positions[i * 3] <= 1).filter(Boolean).length;
  assert.equal(inSmall(20000), 2000, "a tenth of the area, a tenth of the points");
  assert.ok(Math.abs(inSmall(10000) - 1000) < 450, "and about so in the first half");
  // Each quarter of the large square has about a quarter of its points.
  let low = 0;
  for (let i = 0; i < 20000; i++) if (a.positions[i * 3] > 10 && a.positions[i * 3] < 11.5 && a.positions[i * 3 + 1] < 1.5) low++;
  assert.ok(Math.abs(low - 4500) < 300, `${low}`);
  for (let i = 0; i < 20000; i++) assert.equal(a.positions[i * 3 + 2], 0);
});

test("a triangle without area gets no point, and a surface without area gives none", () => {
  const part = square(0, 1, { index: Uint32Array.from([0, 0, 0, 0, 1, 2, 1, 1, 2, 2, 1, 3, 3, 3, 3]) });
  const sums = areaSums(part);
  assert.deepEqual([...sums], [0, 0.5, 0.5, 1, 1]);
  assert.equal(triangleAt(sums, 0), 1);
  assert.equal(triangleAt(sums, 0.5), 3);
  assert.equal(triangleAt(sums, 0.999), 3);
  const none = new PointMaker([], 0, 1, [1, 1, 1], new Float32Array(0), new Float32Array(0));
  assert.equal(none.round(), false);
});

test("a point's colour: the vertex colours, else the picture, else the base colour, else the object's own", async () => {
  const at = (r: { colors: Float32Array }) => [...r.colors.slice(0, 3)].map((v) => Number(v.toFixed(4)));
  const vertex = Float32Array.from([0.2, 0.4, 0.6, 0.2, 0.4, 0.6, 0.2, 0.4, 0.6, 0.2, 0.4, 0.6]);
  const uvs = Float32Array.from([0, 0, 1, 0, 0, 1, 1, 1]);
  const pixels = { data: Uint8Array.from([188, 0, 255, 255]), width: 1, height: 1 };
  assert.deepEqual(at(make([square(0, 1, { colors: vertex, uvs, pixels, base: [0.5, 0.5, 0.5] })], 10, 1)), [0.2, 0.4, 0.6]);
  assert.deepEqual(at(make([square(0, 1, { uvs, pixels, base: [0.5, 1, 1] })], 10, 1)), [Number((srgbToLinear(188 / 255) / 2).toFixed(4)), 0, 1]);
  assert.deepEqual(at(make([square(0, 1, { uvs, pixels: null, base: [0.5, 0.25, 1] })], 10, 1)), [0.5, 0.25, 1]);
  assert.deepEqual(at(make([square(0, 1)], 10, 1, [1, 0, 0])), [1, 0, 0]);

  // Left half red, right half blue: every point has the colour of its place, past the picture's edge too.
  const two = { data: Uint8Array.from([255, 0, 0, 255, 0, 0, 255, 255]), width: 2, height: 1 };
  const r = make([square(0, 1, { uvs: uvs.map((v, i) => (i % 2 ? v : v + 3)), pixels: two })], 500, 3);
  for (let i = 0; i < 500; i++) assert.equal(r.colors[i * 3], r.positions[i * 3] < 0.5 ? 1 : 0);
});

test("a model's pictures: PNG and JPEG read, each once, and one that cannot be read is told", async () => {
  const png = new PNG({ width: 2, height: 1 });
  png.data = Buffer.from([255, 0, 0, 255, 0, 0, 255, 255]);
  const gray = Buffer.alloc(16 * 16 * 4, 128);
  const asPng = { bytes: new Uint8Array(PNG.sync.write(png)), mime: "image/png" };
  const asJpeg = { bytes: new Uint8Array(jpeg.encode({ data: gray, width: 16, height: 16 }, 90).data), mime: "image/jpeg" };
  const bad = { bytes: Uint8Array.from([82, 73, 70, 70]), mime: "image/webp" };
  const uvs = new Float32Array(8);
  const parts = [asPng, asPng, asJpeg, bad, undefined].map((picture) => square(0, 1, { uvs, picture }));
  let reads = 0;
  const problems = await loadPictures(parts, (f) => (reads++, decodePicture(f)));
  assert.equal(reads, 3);
  assert.deepEqual([...parts[0].pixels!.data], [255, 0, 0, 255, 0, 0, 255, 255]);
  assert.equal(parts[1].pixels, parts[0].pixels);
  assert.ok(Math.abs(parts[2].pixels!.data[0] - 128) <= 2);
  assert.equal(parts[3].pixels, null);
  assert.equal(parts[4].pixels, undefined);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /image\/webp.*only PNG and JPEG/);
});

test("a large picture is made smaller by a whole number, as the mean", () => {
  const data = new Uint8Array(4 * 2 * 4);
  for (let i = 0; i < 8; i++) data.set([i * 10, 100, 0, 255], i * 4);
  const small = shrink({ data, width: 4, height: 2 }, 2);
  assert.deepEqual([small.width, small.height], [2, 1]);
  assert.deepEqual([...small.data], [25, 100, 0, 255, 45, 100, 0, 255]);
  const same = { data, width: 4, height: 2 };
  assert.equal(shrink(same, 4), same);
});

test("a picture in a GLB, moved and sized by its texture, reaches the points", () => {
  const png = new PNG({ width: 1, height: 1 });
  png.data = Buffer.from([10, 20, 30, 255]);
  const file = glb({
    scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_1: 1 }, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0, texCoord: 1, extensions: { KHR_texture_transform: { offset: [0.5, 0.25], scale: [2, 4] } } } } }],
    textures: [{ source: 0 }], images: [{ bufferView: 2, mimeType: "image/png" }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3" }, { bufferView: 1, componentType: 5126, count: 3, type: "VEC2" }],
  }, [{ data: quad.slice(0, 9) }, { data: Float32Array.from([0, 0, 1, 0, 0, 1]) }, { data: new Uint8Array(PNG.sync.write(png)) }]);
  const [part] = readGlb(file);
  assert.equal(part.picture!.mime, "image/png");
  assert.deepEqual([...part.uvs!], [0.5, 0.25, 2.5, 0.25, 0.5, 4.25]);
});
