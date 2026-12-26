// Cyberspace spike: the horizon band as rings the app lays and colours live.
//   node tools/make_bands.mjs
// Writes:
// - source/raw/mod/cyberspike/band_ring.glb: an open ring 1000 m in radius and 1 m tall (64 sides,
//   faces both ways, v 0 at the foot and 1 at the top). The app scales it to sit inside the dome
//   and stretches it between two heights.
// - out/json/band_ramp.xbm.json: 512 x 512 float, a soft bell from the foot to the top (0 at both
//   edges, 1 in the middle, the same in every column), so overlapping rings blend into a gradient.
//   A bell is the same either way up, so how the importer turns the texture does not matter.
// Then: import the ring with plane_black.mesh as its template, cr2w to JSON, tools/band_looks.mjs,
// back to the mesh; the ramp with cr2w_from_json.
//
// The owner, 2026-12-21: the one thing missing is changing the colour or gradient of the sunset and
// dusk band at the horizon (purple to red to orange to yellow, a height for each).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const R = 1000;
const SIDES = 64;

const pos = [], nor = [], tan = [], uv = [], col = [], idx = [];
for (let i = 0; i <= SIDES; i++) {
  const a = (i / SIDES) * 2 * Math.PI;
  const x = R * Math.cos(a);
  const z = R * Math.sin(a);
  for (const y of [0, 1]) {
    pos.push(x, y, z); // glTF: Y up
    nor.push(-Math.cos(a), 0, -Math.sin(a)); // facing the middle
    tan.push(-Math.sin(a), 0, Math.cos(a), 1);
    uv.push(i / SIDES, y);
    col.push(1, 1, 1, 1);
  }
}
for (let i = 0; i < SIDES; i++) {
  const a = i * 2;
  const b = a + 1;
  const c = a + 2;
  const d = a + 3;
  idx.push(a, c, b, b, c, d); // one way
  idx.push(a, b, c, b, d, c); // and the other
}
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
  asset: { version: '2.0', generator: 'CyberspaceSpike make_bands' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'band' }],
  materials: [{ name: 'lambert1' }],
  meshes: [{ name: 'band', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TANGENT: 2, TEXCOORD_0: 3, COLOR_0: 4 }, indices: 5, material: 0, mode: 4 }] }],
  buffers: [{ byteLength: offset }],
  bufferViews: views.map((v, i) => ({ ...v, target: i === 5 ? 34963 : 34962 })),
  accessors: [
    { bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: [-R, 0, -R], max: [R, 1, R] },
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
  const h = Buffer.alloc(8);
  h.writeUInt32LE(data.length, 0);
  h.writeUInt32LE(type, 4);
  return Buffer.concat([h, data]);
};
const glb = path.join(root, 'source', 'raw', 'mod', 'cyberspike', 'band_ring.glb');
fs.writeFileSync(glb, Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
console.log(`ring: ${SIDES} sides, ${n} vertices -> ${glb}`);

// the ramp: a bell over the rows, the same in every column
const SIZE = 512;
const tpl = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'game-json', 'q110_0_position.xbm.json'), 'utf8'));
const data = new Float32Array(SIZE * SIZE * 4);
for (let row = 0; row < SIZE; row++) {
  const t = row / (SIZE - 1);
  const v = Math.sin(Math.PI * t) ** 2;
  for (let c = 0; c < SIZE; c++) data.set([v, v, v, 1], (row * SIZE + c) * 4);
}
tpl.Data.RootChunk.renderTextureResource.renderResourceBlobPC.Data.textureData.Bytes = Buffer.from(data.buffer).toString('base64');
const ramp = path.join(root, 'out', 'json', 'band_ramp.xbm.json');
fs.writeFileSync(ramp, JSON.stringify(tpl));
console.log(`ramp: a bell over ${SIZE} rows -> ${ramp}`);
