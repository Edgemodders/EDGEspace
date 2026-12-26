// Cyberspace spike: a car as a point cloud and as a wireframe of glowing lines (2026-12-21).
//   node tools/make_car.mjs <car glb>
// The car: the Archer Hella's whole-car proxy mesh (base\vehicles\appearances\standard\proxy\
// archer_hella__basic_poor_1_2\...mesh), exported to GLB by REDbridge into out/car (outside the
// spike's archive). Writes:
// - out/json/car_position.xbm.json and car_color.xbm.json: 512 x 512 float, one pixel a point, in
//   metres local to the car's entity, Z up (as tools/make.py's cloud): 70% spread over the car's
//   surface by area, 30% along its feature edges, so the outline reads.
// - out/json/car_cloud.mesh.json: the game's cyberparticles triangle soup with its material pointed
//   at those two textures (WorldPosTex, WorldColorTex), as cloud.mesh.
// - source/raw/mod/cyberspike/car_wire.glb: the car's feature edges (an edge between faces that
//   turn more than 25 degrees, or an open edge) as thin glowing lines: two crossed quads each, so a
//   line shows from any side. In the GLB's own axes, so the import puts it back where it was.
//
// The owner's question: can a car use the cyberspace point cloud shader and still work like a car?
// The car's driving comes from its physics, not its meshes, so the cloud rides on the car as a
// component and the car's own meshes are hidden.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
// name: the files' prefix, "car" (the Archer Hella) or "bike" (Jackie's Arch, 2026-12-21)
const [glbFile, name = 'car'] = process.argv.slice(2);

// ---- read the GLB ---------------------------------------------------------------------------------
const glb = fs.readFileSync(glbFile);
const jsonLen = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString('utf8'));
const binStart = 20 + jsonLen + 8;
const bin = glb.subarray(binStart);
function accessor(i) {
  const a = gltf.accessors[i];
  const v = gltf.bufferViews[a.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const size = { 5126: 4, 5125: 4, 5123: 2, 5121: 1 }[a.componentType];
  const stride = v.byteStride ?? comps * size;
  const out = new Array(a.count * comps);
  for (let n = 0; n < a.count; n++) {
    for (let c = 0; c < comps; c++) {
      const p = off + n * stride + c * size;
      out[n * comps + c] = a.componentType === 5126 ? bin.readFloatLE(p) : a.componentType === 5125 ? bin.readUInt32LE(p) : a.componentType === 5123 ? bin.readUInt16LE(p) : bin.readUInt8(p);
    }
  }
  return out;
}
// node transforms: translation, rotation, scale (WolvenKit writes plain ones)
function nodeMatrix(node) {
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const r = [
    1 - 2 * (qy * qy + qz * qz), 2 * (qx * qy - qz * qw), 2 * (qx * qz + qy * qw),
    2 * (qx * qy + qz * qw), 1 - 2 * (qx * qx + qz * qz), 2 * (qy * qz - qx * qw),
    2 * (qx * qz - qy * qw), 2 * (qy * qz + qx * qw), 1 - 2 * (qx * qx + qy * qy),
  ];
  return (p) => [r[0] * p[0] * sx + r[1] * p[1] * sy + r[2] * p[2] * sz + tx, r[3] * p[0] * sx + r[4] * p[1] * sy + r[5] * p[2] * sz + ty, r[6] * p[0] * sx + r[7] * p[1] * sy + r[8] * p[2] * sz + tz];
}
const verts = []; // GLB axes
const tris = [];
for (const node of gltf.nodes) {
  if (node.mesh === undefined) continue;
  const xf = nodeMatrix(node);
  for (const prim of gltf.meshes[node.mesh].primitives) {
    if ((prim.mode ?? 4) !== 4) continue;
    const pos = accessor(prim.attributes.POSITION);
    const base = verts.length;
    for (let i = 0; i < pos.length; i += 3) verts.push(xf([pos[i], pos[i + 1], pos[i + 2]]));
    const idx = prim.indices !== undefined ? accessor(prim.indices) : [...Array(pos.length / 3).keys()];
    for (let i = 0; i < idx.length; i += 3) tris.push([base + idx[i], base + idx[i + 1], base + idx[i + 2]]);
  }
}
// GLB is Y up; the game's axes from WolvenKit's export: game (x, y, z) = (gx, -gz, gy)
const toGame = (p) => [p[0], -p[2], p[1]];
let lo = [Infinity, Infinity, Infinity];
let hi = [-Infinity, -Infinity, -Infinity];
for (const v of verts.map(toGame)) for (let k = 0; k < 3; k++) (lo[k] = Math.min(lo[k], v[k])), (hi[k] = Math.max(hi[k], v[k]));
console.log(`${verts.length} vertices, ${tris.length} triangles; game bounds ${lo.map((v) => v.toFixed(2))} to ${hi.map((v) => v.toFixed(2))}`);

// ---- the feature edges ----------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// weld by position (exports split vertices at seams), so edges between faces are found
const key = (p) => p.map((v) => Math.round(v * 1000)).join(',');
const weld = new Map();
const wid = verts.map((p) => { const k = key(p); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
const wpos = [];
verts.forEach((p, i) => (wpos[wid[i]] = p));
const faceN = tris.map(([a, b, c]) => norm(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a]))));
const edges = new Map(); // "i,j" -> faces
tris.forEach(([a, b, c], f) => {
  for (const [p, q] of [[a, b], [b, c], [c, a]]) {
    const [i, j] = [wid[p], wid[q]].sort((x, y) => x - y);
    if (i === j) continue;
    const k = `${i},${j}`;
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k).push(f);
  }
});
const COS = Math.cos((25 * Math.PI) / 180);
const feature = [];
for (const [k, fs2] of edges) {
  const [i, j] = k.split(',').map(Number);
  const keep = fs2.length === 1 || fs2.some((f) => fs2.some((g) => faceN[f][0] * faceN[g][0] + faceN[f][1] * faceN[g][1] + faceN[f][2] * faceN[g][2] < COS));
  if (keep) feature.push([wpos[i], wpos[j]]);
}
console.log(`${edges.size} edges, ${feature.length} feature edges`);

// ---- the points -----------------------------------------------------------------------------------
const N = 512 * 512;
let seed = 2077;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const area = tris.map(([a, b, c]) => len(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a]))) / 2);
const cumA = [];
area.reduce((s, x, i) => (cumA[i] = s + x), 0);
const totalA = cumA[cumA.length - 1];
const elen = feature.map(([a, b]) => len(sub(b, a)));
const cumE = [];
elen.reduce((s, x, i) => (cumE[i] = s + x), 0);
const totalE = cumE[cumE.length - 1] || 1;
const pick = (cum, total) => { const t = rand() * total; let lo2 = 0, hi2 = cum.length - 1; while (lo2 < hi2) { const m = (lo2 + hi2) >> 1; if (cum[m] < t) lo2 = m + 1; else hi2 = m; } return lo2; };
const posData = new Float32Array(N * 4);
const colData = new Float32Array(N * 4);
const SURFACE = Math.round(N * 0.7);
for (let n = 0; n < N; n++) {
  let p;
  let c;
  if (n < SURFACE || !feature.length) {
    const [a, b, cc] = tris[pick(cumA, totalA)].map((i) => verts[i]);
    let u = rand(), v = rand();
    if (u + v > 1) (u = 1 - u), (v = 1 - v);
    p = [0, 1, 2].map((k) => a[k] + u * (b[k] - a[k]) + v * (cc[k] - a[k]));
    const s = 0.6 + 0.4 * rand();
    c = [0.05 * s, 0.55 * s, 0.9 * s]; // the cyan of the room's floor
  } else {
    const [a, b] = feature[pick(cumE, totalE)];
    const t = rand();
    p = [0, 1, 2].map((k) => a[k] + t * (b[k] - a[k]));
    c = [0.85, 0.9, 1]; // the outline near white
  }
  const g = toGame(p);
  posData.set([g[0], g[1], g[2], 1], n * 4);
  colData.set([c[0], c[1], c[2], 1], n * 4);
}
const tpl = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'game-json', 'q110_0_position.xbm.json'), 'utf8'));
for (const [file, data] of [[`${name}_position`, posData], [`${name}_color`, colData]]) {
  const j = structuredClone(tpl);
  j.Data.RootChunk.renderTextureResource.renderResourceBlobPC.Data.textureData.Bytes = Buffer.from(data.buffer).toString('base64');
  fs.writeFileSync(path.join(root, 'out', 'json', `${file}.xbm.json`), JSON.stringify(j));
}
const soup = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'game-json', 'cyberparticles_triangle_soup.mesh.json'), 'utf8'));
const m0 = soup.Data.RootChunk.localMaterialBuffer.materials[0];
const done = [];
for (const kv of m0.values) {
  if (kv.WorldPosTex) (kv.WorldPosTex.DepotPath.$value = `mod\\cyberspike\\${name}_position.xbm`), done.push('WorldPosTex');
  if (kv.WorldColorTex) (kv.WorldColorTex.DepotPath.$value = `mod\\cyberspike\\${name}_color.xbm`), done.push('WorldColorTex');
}
fs.writeFileSync(path.join(root, 'out', 'json', `${name}_cloud.mesh.json`), JSON.stringify(soup));
console.log(`points ${N} (${SURFACE} on the surface), patched ${done.join(', ')}`);

// ---- the wireframe --------------------------------------------------------------------------------
// At four widths (the owner, 2026-12-21: a setting for the lines' thickness): <name>_wire_06, _12,
// _wire (2.4 cm, the first) and _48, in millimetres times ten.
for (const [W, suffix] of [[0.003, '_wire_06'], [0.006, '_wire_12'], [0.012, '_wire'], [0.024, '_wire_48']]) writeWire(W, suffix);
function writeWire(W, suffix) {
const pos = [], nor = [], tan = [], uv = [], col = [], idx = [];
function quad(a, b, off) {
  const base = pos.length / 3;
  for (const [p, u, v] of [[sub(a, off), 0, 0], [sub(b, off), 1, 0], [[b[0] + off[0], b[1] + off[1], b[2] + off[2]], 1, 1], [[a[0] + off[0], a[1] + off[1], a[2] + off[2]], 0, 1]]) {
    pos.push(...p);
    nor.push(0, 1, 0);
    tan.push(1, 0, 0, 1);
    uv.push(u, v);
    col.push(1, 1, 1, 1);
  }
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
}
for (const [a, b] of feature) {
  const d = norm(sub(b, a));
  const helper = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const s1 = norm(cross(d, helper));
  const s2 = norm(cross(d, s1));
  quad(a, b, s1.map((v) => v * W));
  quad(a, b, s2.map((v) => v * W));
}
const f32 = (arr) => Buffer.from(new Float32Array(arr).buffer);
const parts = [f32(pos), f32(nor), f32(tan), f32(uv), f32(col), Buffer.from(new Uint32Array(idx).buffer)];
const views = [];
let offset = 0;
for (const p of parts) {
  views.push({ buffer: 0, byteOffset: offset, byteLength: p.length });
  offset += p.length;
}
const count = pos.length / 3;
const mn = [0, 1, 2].map((k) => Math.min(...pos.filter((_, i) => i % 3 === k)));
const mx = [0, 1, 2].map((k) => Math.max(...pos.filter((_, i) => i % 3 === k)));
const out = {
  asset: { version: '2.0', generator: 'CyberspaceSpike make_car' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [{ mesh: 0, name: 'wire' }],
  materials: [{ name: 'lambert1' }],
  meshes: [{ name: 'wire', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TANGENT: 2, TEXCOORD_0: 3, COLOR_0: 4 }, indices: 5, material: 0, mode: 4 }] }],
  buffers: [{ byteLength: offset }],
  bufferViews: views.map((v, i) => ({ ...v, target: i === 5 ? 34963 : 34962 })),
  accessors: [
    { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: mn, max: mx },
    { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
    { bufferView: 2, componentType: 5126, count, type: 'VEC4' },
    { bufferView: 3, componentType: 5126, count, type: 'VEC2' },
    { bufferView: 4, componentType: 5126, count, type: 'VEC4' },
    { bufferView: 5, componentType: 5125, count: idx.length, type: 'SCALAR' },
  ],
};
let js = Buffer.from(JSON.stringify(out));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const body = Buffer.concat(parts);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
const chunkOf = (type, data) => { const h = Buffer.alloc(8); h.writeUInt32LE(data.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, data]); };
const wireFile = path.join(root, 'source', 'raw', 'mod', 'cyberspike', `${name}${suffix}.glb`);
fs.writeFileSync(wireFile, Buffer.concat([header, chunkOf(0x4e4f534a, js), chunkOf(0x004e4942, body)]));
console.log(`wireframe: ${feature.length} lines ${(W * 200).toFixed(1)} cm wide, ${count} vertices -> ${wireFile}`);
}
