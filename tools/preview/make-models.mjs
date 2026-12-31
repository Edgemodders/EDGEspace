// Makes the small GLB models the tests and the preview use: a box, a pyramid, a ring, a ramp and
// stairs with vertex colours, and two crates with a picture, each about 2 m across, standing on the ground (glTF's Y is
// up). They are our own data, made by this script and committed in test/fixtures/models/.
//
//   node tools/preview/make-models.mjs
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "fixtures", "models");

/** A colour by height, from `low` at y 0 to `high` at the top. */
const shade = (y, top, low, high) => low.map((v, i) => v + (high[i] - v) * Math.min(1, Math.max(0, y / top)));

/** Writes one mesh as a binary glTF: positions, normals, colours and 16-bit indices. */
function writeGlb(name, positions, normals, colors, indices) {
  const count = positions.length / 3;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], positions[i]);
    max[i % 3] = Math.max(max[i % 3], positions[i]);
  }
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
  const parts = [f32(positions), f32(normals), f32(colors), Buffer.from(new Uint16Array(indices).buffer)];
  const pad = (b, fill) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]) : b);
  const views = [];
  let offset = 0;
  const padded = parts.map((p, i) => {
    const b = pad(p, 0);
    views.push({ buffer: 0, byteOffset: offset, byteLength: p.length, target: i === 3 ? 34963 : 34962 });
    offset += b.length;
    return b;
  });
  const bin = Buffer.concat(padded);
  const gltf = {
    asset: { version: "2.0", generator: "EDGEspace tools/preview/make-models.mjs" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: `${name}_material`, pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.8 } }],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: "VEC3", min, max },
      { bufferView: 1, componentType: 5126, count, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count, type: "VEC3" },
      { bufferView: 3, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
    bufferViews: views,
    buffers: [{ byteLength: bin.length }],
  };
  const json = pad(Buffer.from(JSON.stringify(gltf), "utf8"), 0x20);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunk = (type, data) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(data.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, data]);
  };
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `${name}.glb`), Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
  console.log(`${name}.glb: ${count} vertices, ${indices.length / 3} triangles`);
}

/** Flat-shaded faces from corner lists: each face gets its own vertices and one normal. */
function faces(list, top, low, high) {
  const positions = [], normals = [], colors = [], indices = [];
  for (const face of list) {
    const [a, b, c] = face;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    const at = positions.length / 3;
    for (const p of face) {
      positions.push(...p);
      normals.push(n[0] / len, n[1] / len, n[2] / len);
      colors.push(...shade(p[1], top, low, high));
    }
    for (let i = 1; i + 1 < face.length; i++) indices.push(at, at + i, at + i + 1);
  }
  return [positions, normals, colors, indices];
}

/** The same with a picture (a PNG's bytes) and each corner's place on it, and no vertex colours. */
function writePictured(name, positions, normals, uvs, indices, png) {
  const f32 = (a) => Buffer.from(new Float32Array(a).buffer), count = positions.length / 3;
  const views = [], parts = [f32(positions), f32(normals), f32(uvs), Buffer.from(new Uint16Array(indices).buffer), png];
  let offset = 0;
  const bin = Buffer.concat(parts.map((p) => {
    views.push({ buffer: 0, byteOffset: offset, byteLength: p.length });
    const b = Buffer.concat([p, Buffer.alloc((4 - (p.length % 4)) % 4)]);
    offset += b.length;
    return b;
  }));
  const range = (f) => [0, 1, 2].map((a) => f(...positions.filter((_, i) => i % 3 === a)));
  const gltf = {
    asset: { version: "2.0", generator: "EDGEspace tools/preview/make-models.mjs" }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    materials: [{ name: `${name}_material`, pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.8 } }],
    textures: [{ source: 0 }], images: [{ bufferView: 4, mimeType: "image/png" }],
    accessors: [
      { bufferView: 0, componentType: 5126, count, type: "VEC3", min: range(Math.min), max: range(Math.max) }, { bufferView: 1, componentType: 5126, count, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count, type: "VEC2" }, { bufferView: 3, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
    bufferViews: views, buffers: [{ byteLength: bin.length }],
  };
  const text = Buffer.from(JSON.stringify(gltf)), json = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)]);
  const u32 = (...v) => Buffer.from(new Uint32Array(v).buffer);
  fs.writeFileSync(path.join(out, `${name}.glb`), Buffer.concat([u32(0x46546c67, 2, 28 + json.length + bin.length, json.length, 0x4e4f534a), json, u32(bin.length, 0x004e4942), bin]));
  console.log(`${name}.glb: ${count} vertices, ${indices.length / 3} triangles, a picture of ${png.length} bytes`);
}

// A crate, 2 x 2 x 2 m, with a picture: each side its own colour with a white F on it, upright and
// readable from outside, so a picture that is turned over or mirrored shows at once.
{
  const p = (x, y, z) => [x, y, z];
  // Each side's corners from its lower left, seen from outside.
  const sides = [
    [p(-1, 0, 1), p(1, 0, 1), p(1, 2, 1), p(-1, 2, 1)],
    [p(1, 0, -1), p(-1, 0, -1), p(-1, 2, -1), p(1, 2, -1)],
    [p(1, 0, 1), p(1, 0, -1), p(1, 2, -1), p(1, 2, 1)],
    [p(-1, 0, -1), p(-1, 0, 1), p(-1, 2, 1), p(-1, 2, -1)],
    [p(-1, 2, 1), p(1, 2, 1), p(1, 2, -1), p(-1, 2, -1)],
    [p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)],
  ];
  const colors = [[230, 60, 50], [40, 130, 230], [240, 170, 30], [60, 190, 90], [150, 80, 220], [120, 120, 120]];
  const SIDE = 128, png = new PNG({ width: 4 * SIDE, height: 2 * SIDE });
  png.data.fill(255);
  const [positions, normals, , indices] = faces(sides, 2, [1, 1, 1], [1, 1, 1]), uvs = [];
  sides.forEach((_, i) => {
    const cx = i % 4, cy = Math.floor(i / 4);
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const edge = Math.min(x, y, SIDE - 1 - x, SIDE - 1 - y) < 6;
        const letter = (x >= 40 && x < 54 && y >= 26 && y < 102) || (x >= 40 && x < 90 && y >= 26 && y < 40) || (x >= 40 && x < 78 && y >= 56 && y < 70);
        const c = letter ? [255, 255, 255] : edge ? colors[i].map((v) => v >> 1) : colors[i], at = ((cy * SIDE + y) * png.width + cx * SIDE + x) * 4;
        png.data.set(c, at);
      }
    }
    // glTF counts a picture's rows from the top.
    for (const [u, v] of [[0, 1], [1, 1], [1, 0], [0, 0]]) uvs.push((cx + u) / 4, (cy + v) / 2);
  });
  writePictured("crate", positions, normals, uvs, indices, PNG.sync.write(png));

  // The same crate with one small picture, twice across and twice up each side: four letters a side.
  const one = new PNG({ width: SIDE, height: SIDE });
  PNG.bitblt(png, one, SIDE, 0, SIDE, SIDE, 0, 0);
  writePictured("tiles", positions, normals, sides.flatMap(() => [0, 2, 2, 2, 2, 0, 0, 0]), indices, PNG.sync.write(one));
}

// A box, 2 x 2 x 2 m, cyan at its foot and magenta at its top.
{
  const p = (x, y, z) => [x, y, z];
  writeGlb("box", ...faces([
    [p(-1, 0, 1), p(1, 0, 1), p(1, 2, 1), p(-1, 2, 1)],
    [p(1, 0, -1), p(-1, 0, -1), p(-1, 2, -1), p(1, 2, -1)],
    [p(1, 0, 1), p(1, 0, -1), p(1, 2, -1), p(1, 2, 1)],
    [p(-1, 0, -1), p(-1, 0, 1), p(-1, 2, 1), p(-1, 2, -1)],
    [p(-1, 2, 1), p(1, 2, 1), p(1, 2, -1), p(-1, 2, -1)],
    [p(-1, 0, -1), p(1, 0, -1), p(1, 0, 1), p(-1, 0, 1)],
  ], 2, [0.1, 0.9, 1.0], [1.0, 0.2, 0.8]));
}

// A pyramid, 2 x 2 m at its foot and 2 m tall, yellow at its foot and red at its tip.
{
  const tip = [0, 2, 0];
  const b = [[-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 0, -1]];
  writeGlb("pyramid", ...faces([
    [b[0], b[1], tip],
    [b[1], b[2], tip],
    [b[2], b[3], tip],
    [b[3], b[0], tip],
    [b[3], b[2], b[1], b[0]],
  ], 2, [1.0, 0.9, 0.1], [1.0, 0.2, 0.2]));
}

// Two to walk on, green at the foot and yellow at the top, closed all round. A ramp 2 m wide that
// rises 1 m over 4 m, away from you (glTF's -Z), and stairs of ten steps, each 0.2 m high and 0.3 m
// deep: 2 m up over 3 m.
{
  const p = (x, y, z) => [x, y, z], colors = [[0.2, 0.9, 0.4], [1.0, 0.9, 0.2]];
  writeGlb("ramp", ...faces([
    [p(-1, 0, 2), p(1, 0, 2), p(1, 1, -2), p(-1, 1, -2)],
    [p(1, 0, -2), p(-1, 0, -2), p(-1, 1, -2), p(1, 1, -2)],
    [p(1, 0, 2), p(1, 0, -2), p(1, 1, -2)],
    [p(-1, 0, -2), p(-1, 0, 2), p(-1, 1, -2)],
    [p(-1, 0, -2), p(1, 0, -2), p(1, 0, 2), p(-1, 0, 2)],
  ], 1, ...colors));
  const steps = 10, rise = 0.2, deep = 0.3, front = (steps * deep) / 2, list = [];
  for (let i = 0; i < steps; i++) {
    const y = i * rise, z = front - i * deep;
    list.push([p(-1, y, z), p(1, y, z), p(1, y + rise, z), p(-1, y + rise, z)], [p(-1, y + rise, z), p(1, y + rise, z), p(1, y + rise, z - deep), p(-1, y + rise, z - deep)]);
    // Each side in pieces that meet corner to corner.
    for (let j = 0; j <= i; j++) {
      const a = j * rise, b = a + rise;
      list.push([p(1, a, z), p(1, a, z - deep), p(1, b, z - deep), p(1, b, z)], [p(-1, a, z - deep), p(-1, a, z), p(-1, b, z), p(-1, b, z - deep)]);
    }
    list.push([p(1, y, -front), p(-1, y, -front), p(-1, y + rise, -front), p(1, y + rise, -front)], [p(-1, 0, z - deep), p(1, 0, z - deep), p(1, 0, z), p(-1, 0, z)]);
  }
  writeGlb("stairs", ...faces(list, steps * rise, ...colors));
}

// A ring standing upright, 2.5 m across, green to blue round it.
{
  const R = 1, r = 0.25, around = 32, across = 12;
  const positions = [], normals = [], colors = [], indices = [];
  for (let i = 0; i <= around; i++) {
    const a = (i / around) * Math.PI * 2;
    for (let j = 0; j <= across; j++) {
      const t = (j / across) * Math.PI * 2;
      const cx = Math.cos(a) * R, cy = Math.sin(a) * R;
      const nx = Math.cos(a) * Math.cos(t), ny = Math.sin(a) * Math.cos(t), nz = Math.sin(t);
      positions.push(cx + nx * r, cy + ny * r + R + r, nz * r);
      normals.push(nx, ny, nz);
      const k = 0.5 + 0.5 * Math.sin(a);
      colors.push(0.2 + 0.2 * k, 1.0 - 0.6 * k, 0.5 + 0.5 * k);
    }
  }
  for (let i = 0; i < around; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j, b = a + across + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  writeGlb("ring", positions, normals, colors, indices);
}
