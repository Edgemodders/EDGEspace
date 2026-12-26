// Cyberspace spike: a floor grid as geometry, written as a GLB for WolvenKit's importer.
//   node tools/make_grid_glb.mjs <out.glb> [across metres] [spacing metres] [line width metres] [tile]
//
// Why geometry: a grid texture stretched over 12 km gave lines 23 m wide, and repeating a small
// texture with metal_base's LayerTile showed nothing at all (2026-12-18). A line here is a thin
// quad, so its width and spacing are what the numbers say.
//
// Why tiles (2026-12-21): the game keeps a mesh's positions as 16-bit numbers scaled to the mesh's
// half size (PT_Short4N, one quantizationScale for the whole mesh), so a mesh 12 km across has a
// step of 6000 / 32767 = 0.18 m: 5 cm lines snapped to nothing or to 18 cm, and their places
// snapped too (the owner saw lines bunched round larger cells). With "tile" the GLB is one tile
// (1 km by default, a step of 1.5 cm) and the app lays as many as it needs. A tile owns the lines at
// its west and south edges and not those at its east and north, so tiles side by side make one even
// grid. Every line runs past the tile's edge by the line width (H), so the mesh's half size is the
// same on both axes and known, and every corner is put on a multiple of the step H / 32767, so
// nothing moves when the game stores it.
//
// The GLB has what the importer asks for: positions, normals, tangents, one UV set and a vertex
// colour. glTF is Y up; the lines lie in its XZ plane, and each quad is written with both
// windings so it shows whichever way the importer turns it.
import fs from 'node:fs';

const [outFile, acrossArg, spacingArg, widthArg, mode] = process.argv.slice(2);
const across = Number(acrossArg ?? 12000);
const spacing = Number(spacingArg ?? 50);
const tile = mode === 'tile';
const wanted = Number(widthArg ?? 0.3);
const half = across / 2;
const H = tile ? half + wanted : half; // the mesh's half size on both axes
const step = H / 32767;
const snap = (v) => Math.round(v / step) * step;
const width = tile ? Math.max(1, Math.round(wanted / step)) * step : wanted;
const n = Math.round(across / spacing);

const pos = [], nor = [], tan = [], uv = [], col = [], idx = [];
function quad(x0, z0, x1, z1) {
  if (tile) [x0, z0, x1, z1] = [x0, z0, x1, z1].map(snap);
  const base = pos.length / 3;
  for (const [x, z, u, v] of [[x0, z0, 0, 0], [x1, z0, 1, 0], [x1, z1, 1, 1], [x0, z1, 0, 1]]) {
    pos.push(x, 0, z);
    nor.push(0, 1, 0);
    tan.push(1, 0, 0, 1);
    uv.push(u, v);
    col.push(1, 1, 1, 1);
  }
  idx.push(base, base + 2, base + 1, base, base + 3, base + 2); // up
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3); // and down
}
const last = tile ? n - 1 : n; // a tile leaves its east and north edges to the next tile
for (let i = 0; i <= last; i++) {
  const at = -half + i * spacing;
  if (tile) {
    // a tile's line starts at its grid place and runs one width east or north of it
    quad(-H, at, H, at + width); // a line along X
    quad(at, -H, at + width, H); // a line along Z
  } else {
    const w = width / 2;
    quad(-half, at - w, half, at + w);
    quad(at - w, -half, at + w, half);
  }
}

const f32 = (a) => Buffer.from(new Float32Array(a).buffer);
const parts = [f32(pos), f32(nor), f32(tan), f32(uv), f32(col), Buffer.from(new Uint32Array(idx).buffer)];
const views = [];
let offset = 0;
for (const p of parts) {
  views.push({ buffer: 0, byteOffset: offset, byteLength: p.length });
  offset += p.length;
}
const count = pos.length / 3;
let min = [Infinity, 0, Infinity];
let max = [-Infinity, 0, -Infinity];
for (let i = 0; i < pos.length; i += 3) {
  min = [Math.min(min[0], pos[i]), 0, Math.min(min[2], pos[i + 2])];
  max = [Math.max(max[0], pos[i]), 0, Math.max(max[2], pos[i + 2])];
}
const gltf = {
  asset: { version: '2.0', generator: 'CyberspaceSpike make_grid_glb' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'grid' }],
  materials: [{ name: 'lambert1' }],
  meshes: [{ name: 'grid', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TANGENT: 2, TEXCOORD_0: 3, COLOR_0: 4 }, indices: 5, material: 0, mode: 4 }] }],
  buffers: [{ byteLength: offset }],
  bufferViews: views.map((v, i) => ({ ...v, target: i === 5 ? 34963 : 34962 })),
  accessors: [
    { bufferView: 0, componentType: 5126, count, type: 'VEC3', min, max },
    { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count, type: 'VEC4' },
    { bufferView: 3, componentType: 5126, count, type: 'VEC2' },
    { bufferView: 4, componentType: 5126, count, type: 'VEC4' },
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
fs.writeFileSync(outFile, Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
console.log(`${2 * (last + 1)} lines, ${spacing} m apart and ${width.toFixed(4)} m wide, over ${across} m${tile ? ` (a tile, half size ${H}, step ${step.toFixed(5)} m)` : ''}: ${count} vertices, ${idx.length / 3} triangles; bounds ${min[0].toFixed(3)}..${max[0].toFixed(3)} -> ${outFile}`);
