// Cyberspace spike: the horizon band as one ring of 48 stacked strips, each its own colour.
//   node tools/make_band_strips.mjs            writes source/raw/mod/cyberspike/band_strips.glb
//   node tools/make_band_strips.mjs <in> <out> gives an imported mesh's JSON its looks
//
// Why (2026-12-21): metal_base takes its glow's colour only from EmissiveColor; its Emissive texture
// is read for brightness only. A gradient in the texture came out a soft warm white, as a float data
// texture and again as a colour (sRGB) texture, while every colour set in EmissiveColor (grid, sun,
// lines) shows fully. So the gradient is made of strips, each with the gradient's colour at its height
// in EmissiveColor.
//
// The ring: 1000 m in radius, 1 m tall, 64 sides, faces both ways; strip i (0 at the foot) is its
// own submesh, from i/48 to (i+1)/48 of the height. The app stretches it from just under the horizon
// to the band's top. Looks: one appearance per preset and brightness, "<preset>_ev<n>", whose 48
// chunk materials are "<preset>_s<i>_ev<n>".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { glow } from './mesh_looks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
export const STRIPS = 48;
export const BAND_EVS = [1, 2, 3, 4, 5, 6, 7, 8];
// the same presets as tools/make_gradients.mjs: [degrees above the horizon, [r, g, b]] (0 to 1)
export const PRESETS = {
  sunset: [[0, [1, 0.8, 0.25]], [3, [1, 0.45, 0.06]], [8, [0.85, 0.1, 0.04]], [16, [0.35, 0.04, 0.38]], [26, [0.06, 0.04, 0.2]], [34, [0, 0, 0]]],
  low: [[0, [0.9, 0.12, 0.05]], [4, [0.7, 0.05, 0.4]], [10, [0.35, 0.04, 0.38]], [18, [0.05, 0.05, 0.3]], [28, [0, 0, 0]]],
  dusk: [[0, [0.6, 0.05, 0.12]], [3, [0.35, 0.05, 0.35]], [9, [0.15, 0.05, 0.35]], [16, [0.04, 0.05, 0.25]], [26, [0, 0, 0]]],
  blue: [[0, [0.35, 0.05, 0.4]], [6, [0.06, 0.06, 0.35]], [14, [0.02, 0.02, 0.12]], [22, [0, 0, 0]]],
  synth: [[0, [1, 0.85, 0.3]], [2, [1, 0.45, 0.05]], [6, [1, 0.15, 0.5]], [14, [0.4, 0.05, 0.5]], [24, [0, 0, 0]]],
};
const smooth = (t) => t * t * (3 - 2 * t);
const tanD = (d) => Math.tan((d * Math.PI) / 180);
function colourAt(stops, f) {
  const top = stops[stops.length - 1][0];
  const d = (Math.atan(f * tanD(top)) * 180) / Math.PI;
  for (let i = 1; i < stops.length; i++) {
    if (d <= stops[i][0]) {
      const [d0, c0] = stops[i - 1];
      const [d1, c1] = stops[i];
      const t = smooth((d - d0) / (d1 - d0));
      return c0.map((v, k) => v + (c1[k] - v) * t);
    }
  }
  return [0, 0, 0];
}
// EmissiveColor is an 8-bit colour; written sRGB-encoded, as a colour picker gives it (unverified
// that the game reads it so; the grid's and sun's colours were written the same way and look right)
const toSrgb = (v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));

const [inFile, outFile] = process.argv.slice(2);
if (!inFile) {
  // ---- the GLB: 48 primitives, one per strip ----
  const R = 1000;
  const SIDES = 64;
  const prims = [];
  const buffers = [];
  let offset = 0;
  const views = [];
  const accessors = [];
  const push = (buf, target, acc) => {
    views.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, target });
    buffers.push(buf);
    offset += buf.length;
    accessors.push({ bufferView: views.length - 1, ...acc });
    return accessors.length - 1;
  };
  const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);
  for (let s = 0; s < STRIPS; s++) {
    const y0 = s / STRIPS;
    const y1 = (s + 1) / STRIPS;
    const pos = [], nor = [], tan = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * 2 * Math.PI;
      for (const y of [y0, y1]) {
        pos.push(R * Math.cos(a), y, R * Math.sin(a));
        nor.push(-Math.cos(a), 0, -Math.sin(a));
        tan.push(-Math.sin(a), 0, Math.cos(a), 1);
        uv.push(i / SIDES, y);
        col.push(1, 1, 1, 1);
      }
    }
    for (let i = 0; i < SIDES; i++) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3, a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const n = pos.length / 3;
    const attributes = {
      POSITION: push(f32(pos), 34962, { componentType: 5126, count: n, type: 'VEC3', min: [-R, y0, -R], max: [R, y1, R] }),
      NORMAL: push(f32(nor), 34962, { componentType: 5126, count: n, type: 'VEC3' }),
      TANGENT: push(f32(tan), 34962, { componentType: 5126, count: n, type: 'VEC4' }),
      TEXCOORD_0: push(f32(uv), 34962, { componentType: 5126, count: n, type: 'VEC2' }),
      COLOR_0: push(f32(col), 34962, { componentType: 5126, count: n, type: 'VEC4' }),
    };
    const indices = push(Buffer.from(new Uint32Array(idx).buffer), 34963, { componentType: 5125, count: idx.length, type: 'SCALAR' });
    prims.push({ attributes, indices, material: s, mode: 4 });
  }
  // one node and mesh per strip, named as WolvenKit names submeshes (submesh_00_LOD_1): with all 48
  // as primitives of one mesh, the importer read only the first (2026-12-21)
  const sub = (s) => `submesh_${String(s).padStart(2, '0')}_LOD_1`;
  const gltf = {
    asset: { version: '2.0', generator: 'CyberspaceSpike make_band_strips' },
    scene: 0,
    scenes: [{ nodes: prims.map((_, s) => s) }],
    nodes: prims.map((_, s) => ({ mesh: s, name: sub(s) })),
    materials: Array.from({ length: STRIPS }, (_, s) => ({ name: `s${s}` })),
    meshes: prims.map((p, s) => ({ name: sub(s), primitives: [p] })),
    buffers: [{ byteLength: offset }],
    bufferViews: views,
    accessors,
  };
  let json = Buffer.from(JSON.stringify(gltf));
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat(buffers);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const chunk = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
  const file = path.join(root, 'source', 'raw', 'mod', 'cyberspike', 'band_strips.glb');
  fs.writeFileSync(file, Buffer.concat([header, chunk(0x4e4f534a, json), chunk(0x004e4942, bin)]));
  console.log(`${STRIPS} strips -> ${file}`);
} else {
  // ---- the looks: per preset and brightness, 48 chunk materials ----
  const mesh = JSON.parse(fs.readFileSync(inFile, 'utf8'));
  const root2 = mesh.Data.RootChunk;
  const cname = (v) => ({ $type: 'CName', $storage: 'string', $value: v });
  const mats = [];
  const names = [];
  const apps = [];
  for (const [preset, stops] of Object.entries(PRESETS)) {
    const colours = Array.from({ length: STRIPS }, (_, s) => colourAt(stops, (s + 0.5) / STRIPS).map(toSrgb));
    for (const ev of BAND_EVS) {
      const chunk = [];
      colours.forEach((rgb, s) => {
        const n = `${preset}_s${s}_ev${ev}`;
        mats.push(glow(rgb, ev));
        names.push(n);
        chunk.push(n);
      });
      apps.push([`${preset}_ev${ev}`, chunk]);
    }
  }
  const buf = root2.localMaterialBuffer;
  buf.materials = mats;
  if (buf.rawData?.Data?.Files) buf.rawData.Data.Files = mats.map((m) => ({ Version: 195, BuildVersion: 0, RootChunk: m, EmbeddedFiles: [] }));
  root2.materialEntries = names.map((n, i) => ({ $type: 'CMeshMaterialEntry', index: i, isLocalInstance: 1, name: cname(n) }));
  const appearance = (id, name, chunk) => ({ HandleId: String(1000 + id), Data: { $type: 'meshMeshAppearance', chunkMaterials: chunk.map(cname), name: cname(name), tags: [] } });
  const first = apps.find(([n]) => n === 'sunset_ev3');
  root2.appearances = [appearance(0, 'default', first[1]), ...apps.map(([n, c], i) => appearance(i + 1, n, c))];
  root2.preloadLocalMaterialInstances = [];
  root2.localMaterialInstances = [];
  fs.writeFileSync(outFile, JSON.stringify(mesh));
  console.log(`${mats.length} strip materials, ${apps.length} looks (submeshes in the mesh: ${root2.renderResourceBlob?.Data?.header?.renderChunkInfos?.length})`);
}
