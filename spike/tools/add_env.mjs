// Darkness spike, step 2: add a trigger area with an environment to each site of the baked sector.
// The pattern is one of the game's own nodes (Phantom Liberty's exterior_-9_-10_0_2, entry 1885: a
// worldTriggerAreaNode with one worldEnvAreaNotifier), kept in out/raw/env_trigger_node.json.
//   node tools/add_env.mjs <pattern json> <sector base json> <sector out json>
//
// What is changed in each copy: the environment file, the area (a box of HALF by HALF by TALL
// around the site, written into the outline's cooked buffer: a count, four points of x, y, z, 1,
// and the height above them), no settings of the notifier's own (the pattern's would overrule the
// file's camera), the place and the streaming values of the entry, and handle ids of its own.
import * as fs from 'node:fs';
import { SITES } from './bake_dark.mjs';

// Second try (2026-12-18): the first areas, 4.4 km square, were in the world (the node registry
// listed them, streamed) but applied nothing, by day at either site. V could not walk in or out of
// them (the ground is smaller), and only the cooked buffer carried the shape. Now: a box V can
// walk across (300 m either way, from 50 m under the ground to 250 m over it), the same shape in
// the outline's own points and height too, and a third area that is the game's pattern as it
// is (its shape, its file, its own camera settings), 600 m east of the dark site, as the control.
// Third try (the same day): the control applied (its own camera settings blew the sky out the
// moment V stood in its box), the two sites still did not. The control carries settings of its
// own in the notifier; the sites had none and relied on the file alone. Now each site carries
// its file's settings in the notifier as well.
const INLINE = {
  game: 'out/raw/24h_cyberspace_v002.envparam.json',
  dark: 'out/json/dark.envparam.json',
  sunlit: 'out/json/sunlit.envparam.json',
  sunturned: 'out/json/sunturned.envparam.json',
};
const HALF = 300;
const LOW = -50;
const HIGH = 250;

const [patternFile, baseFile, outFile] = process.argv.slice(2);
const pattern = JSON.parse(fs.readFileSync(patternFile, 'utf8')).json;
const sector = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
const r = sector.Data.RootChunk;
const RANGE = 6000;
// Fifth try: V stood inside either way, so the shape was not it. What still differs from the
// control: the priority (20 against 6; the weather's own priority stops at 7), the blend times and
// the prefab hash. Now 7, and the game site is left as close to the control as can be.
const PRIORITY = 7;

let nextId = 1000;
const fresh = (v) => {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(fresh);
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = k === 'HandleId' ? String(nextId++) : fresh(x);
  return out;
};

function outlineBuffer() {
  const b = Buffer.alloc(4 + 4 * 16 + 4);
  b.writeUInt32LE(4, 0);
  const corners = [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]];
  corners.forEach(([x, y], i) => {
    const o = 4 + i * 16;
    b.writeFloatLE(x, o);
    b.writeFloatLE(y, o + 4);
    b.writeFloatLE(LOW, o + 8);
    b.writeFloatLE(1, o + 12);
  });
  b.writeFloatLE(HIGH - LOW, 68);
  return b.toString('base64');
}

const patternNode = pattern.node.Data ?? pattern.node;
for (const site of SITES) {
  const node = fresh(structuredClone(patternNode));
  node.debugName = { $type: 'CName', $storage: 'string', $value: `cyberspike_env_${site.id}` };
  if (site.id !== 'game') node.sourcePrefabHash = '0';
  // Fourth try: with the settings inline the sites still applied nothing, so the shape I wrote is
  // the suspect. The pattern's own outline is kept as it is (about 53.6 by 40.5 m, 5.6 m tall) and
  // made large by the entry's scale below: 20 times across, 50 times up.
  void outlineBuffer;
  const n = node.notifiers[0].Data;
  n.env.DepotPath = { $type: 'ResourcePath', $storage: 'string', $value: site.env };
  n.priority = site.id === 'game' ? 6 : PRIORITY;
  if (site.id !== 'game') {
    n.blendTimeIn = 1;
    n.blendTimeOut = 1;
  }
  n.horizontalFadeDistance = 0;
  n.verticalFadeDistance = 0;
  const file = JSON.parse(fs.readFileSync(new URL('../' + INLINE[site.id], import.meta.url), 'utf8'));
  n.params.areaParameters = fresh(file.Data.RootChunk.renderAreaSettings.areaParameters);
  const handle = String(nextId++);
  const nodeIdx = r.nodes.length;
  r.nodes.push({ HandleId: handle, Data: node });

  const e = structuredClone(pattern.entry);
  const place = { $type: 'Vector3', X: site.at[0], Y: site.at[1], Z: site.at[2] };
  e.nodeIdx = String(nodeIdx);
  e.dataGroup = 'Base';
  e.globalNodeId = { $type: 'worldGlobalNodeID', hash: '0' };
  e.patchedNode = { $type: 'NodeRef', $storage: 'uint64', $value: '0' };
  e.proxyMeshId = { $type: 'worldGlobalNodeID', hash: '0' };
  e.preboostStreamingRefPoint = { ...place };
  e.streamingRefPoint = { ...place };
  e.secondaryRefPointPosition = { ...place };
  e.streamingDistance = RANGE;
  e.secondaryRefPointDistance = RANGE - 100;
  e.transform = {
    $type: 'Transform',
    orientation: { $type: 'Quaternion', i: 0, j: 0, k: 0, r: 1 },
    position: { $type: 'Vector4', W: 0, X: site.at[0], Y: site.at[1], Z: site.at[2] },
  };
  e.scale = { $type: 'Vector3', X: 20, Y: 20, Z: 50 };
  r.nodeData.Data.push(e);
  console.log(`site ${site.id}: node ${nodeIdx}, ${site.env}, a box ${2 * HALF} m square from ${LOW} to ${HIGH} m, priority ${PRIORITY}`);
}
// The control: the game's own node as it is, moved.
{
  const node = fresh(structuredClone(patternNode));
  node.debugName = { $type: 'CName', $storage: 'string', $value: 'cyberspike_env_pattern' };
  const handle = String(nextId++);
  const nodeIdx = r.nodes.length;
  r.nodes.push({ HandleId: handle, Data: node });
  const at = [-6400, 1000, 3000];
  const e = structuredClone(pattern.entry);
  const place = { $type: 'Vector3', X: at[0], Y: at[1], Z: at[2] };
  e.nodeIdx = String(nodeIdx);
  e.dataGroup = 'Base';
  e.patchedNode = { $type: 'NodeRef', $storage: 'uint64', $value: '0' };
  e.preboostStreamingRefPoint = { ...place };
  e.streamingRefPoint = { ...place };
  e.secondaryRefPointPosition = { ...place };
  e.streamingDistance = RANGE;
  e.secondaryRefPointDistance = RANGE - 100;
  e.transform = { $type: 'Transform', orientation: { $type: 'Quaternion', i: 0, j: 0, k: 0, r: 1 }, position: { $type: 'Vector4', W: 0, X: at[0], Y: at[1], Z: at[2] } };
  r.nodeData.Data.push(e);
  console.log(`the control: node ${nodeIdx}, the game's pattern as it is at ${at.join(', ')} (its box runs from -18 to 35.5 m east and -23 to 17.5 m north of that, 5.6 m tall)`);
}
// The baked nodes' own handle ids must stay clear of the new ones.
const ids = [];
JSON.stringify(r, (k, v) => (k === 'HandleId' ? (ids.push(v), v) : v));
if (new Set(ids).size !== ids.length) throw new Error('handle ids clash: ' + ids.join(','));
fs.writeFileSync(outFile, JSON.stringify(sector));
console.log(`the sector has ${r.nodes.length} nodes and ${r.nodeData.Data.length} entries; handle ids ${ids.join(' ')}`);
