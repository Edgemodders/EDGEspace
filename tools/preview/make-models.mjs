// Makes the three small GLB models the tests and the preview use: a box, a pyramid and a ring,
// each about 2 m across, standing on the ground (glTF's Y is up), with vertex colours. They are
// our own data, made by this script and committed in test/fixtures/models/.
//
//   node tools/preview/make-models.mjs
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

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
