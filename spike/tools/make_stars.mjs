// Cyberspace spike: stars as geometry, a shell of small glowing squares, each facing the middle.
//   node tools/make_stars.mjs
// Writes source/raw/mod/cyberspike/stars_sparse.glb and stars_dense.glb, 1000 m in radius (the app
// scales them to sit inside the sky dome). Then import with plane_black.mesh as the template, and
// tools/star_looks.mjs for the brightness looks.
//
// Why (2026-12-21): stars baked into the dome's 512 x 512 sky came out as blurred streaks (each
// pixel spans 0.7 degrees round the sky and 0.18 degrees up it, then filtered). A star here is a
// square 0.05 to 0.14 degrees across, so it stays sharp. One mesh 1000 m in radius stores its corners
// in 3 cm steps, fine for squares about a metre across.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = path.join(here, '..', 'source', 'raw', 'mod', 'cyberspike');
const R = 1000;
let seed = 2077;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);

function build(file, count, lowest) {
  const pos = [], nor = [], tan = [], uv = [], col = [], idx = [];
  const sinLow = Math.sin((lowest * Math.PI) / 180);
  for (let s = 0; s < count; s++) {
    // even over the sky above `lowest` degrees: the sine of the height uniform
    const up = sinLow + (1 - sinLow) * rand();
    const turn = rand() * 2 * Math.PI;
    const flat = Math.sqrt(1 - up * up);
    // the star's direction d, and two directions a and b across it
    const d = [flat * Math.cos(turn), up, flat * Math.sin(turn)]; // glTF: Y up
    const a = [-Math.sin(turn), 0, Math.cos(turn)];
    const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
    // most stars small, a few larger: the size stands in for brightness
    const deg = 0.05 + 0.09 * rand() ** 3;
    const h = (R * Math.tan((deg * Math.PI) / 180)) / 2;
    const c = d.map((v) => v * R);
    const base = pos.length / 3;
    for (const [i, j, u, v] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      pos.push(c[0] + h * (i * a[0] + j * b[0]), c[1] + h * (i * a[1] + j * b[1]), c[2] + h * (i * a[2] + j * b[2]));
      nor.push(-d[0], -d[1], -d[2]);
      tan.push(a[0], a[1], a[2], 1);
      uv.push(u, v);
      col.push(1, 1, 1, 1);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  // a bounding box the same on every side, so the stored steps are known and even
  const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);
  const parts = [f32(pos), f32(nor), f32(tan), f32(uv), f32(col), Buffer.from(new Uint32Array(idx).buffer)];
  const views = [];
  let offset = 0;
  for (const p of parts) {
    views.push({ buffer: 0, byteOffset: offset, byteLength: p.length });
    offset += p.length;
  }
  const n = pos.length / 3;
  const gltf = {
    asset: { version: '2.0', generator: 'CyberspaceSpike make_stars' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'stars' }],
    materials: [{ name: 'lambert1' }],
    meshes: [{ name: 'stars', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TANGENT: 2, TEXCOORD_0: 3, COLOR_0: 4 }, indices: 5, material: 0, mode: 4 }] }],
    buffers: [{ byteLength: offset }],
    bufferViews: views.map((v, i) => ({ ...v, target: i === 5 ? 34963 : 34962 })),
    accessors: [
      { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: [-R - 5, -5, -R - 5], max: [R + 5, R + 5, R + 5] },
      { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: n, type: 'VEC4' },
      { bufferView: 3, componentType: 5126, count: n, type: 'VEC2' },
      { bufferView: 4, componentType: 5126, count: n, type: 'VEC4' },
      { bufferView: 5, componentType: 5125, count: idx.length, type: 'SCALAR' },
    ],
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(parts);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunk = (type, data) => {
    const hd = Buffer.alloc(8);
    hd.writeUInt32LE(data.length, 0);
    hd.writeUInt32LE(type, 4);
    return Buffer.concat([hd, data]);
  };
  fs.writeFileSync(file, Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
  console.log(`${count} stars above ${lowest} degrees, ${n} vertices -> ${file}`);
}
build(path.join(raw, 'stars_sparse.glb'), 1500, 12);
build(path.join(raw, 'stars_dense.glb'), 5000, 3);
