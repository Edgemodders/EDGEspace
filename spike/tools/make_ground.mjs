// Cyberspace spike: a solid, unseen ground for a landscape. One box collider, SIZE metres square,
// its top at the entity's origin, in a mesh carried by an entity as a physical mesh component.
// After the Hong Kong map project's makeground.mjs: the collision setup is copied from a solid
// prop made by EDGEfab, which holds V in the game; a box needs no cooked collision data.
// Usage: node make_ground.mjs <any .mesh.json> <solid prop .mesh.json> <solid prop .ent.json> <out dir>
import fs from 'node:fs';
import path from 'node:path';

const [carrierFile, propMeshFile, propEntFile, outDir] = process.argv.slice(2);
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const MESH = 'mod\\cyberspike\\ground.mesh';
const SIZE = 4000; // metres, each side
const THICK = 4; // metres, below the surface
const MATERIAL = 'metal.physmat'; // footsteps and bullet hits follow it

// Handle ids of the copied part are moved clear of the mesh's own.
function shift(v, by) {
  if (!v || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => shift(x, by));
  const out = {};
  for (const [k, x] of Object.entries(v)) out[k] = k === 'HandleId' || k === 'HandleRefId' ? String(Number(x) + by) : shift(x, by);
  return out;
}

const mesh = read(carrierFile);
const params = shift(read(propMeshFile).Data.RootChunk.parameters, 1000);
let holder = null;
JSON.stringify(params, (k, v) => {
  if (k === 'collisionShapes' && Array.isArray(v) && v.some((s) => s.Data && s.Data.$type === 'physicsColliderBox')) holder = v;
  return v;
});
if (!holder || holder.length !== 1) throw new Error('expected one collision shape in the prop mesh');
const shape = holder[0];
shape.Data.material = { $type: 'CName', $storage: 'string', $value: MATERIAL };
shape.Data.halfExtents = { $type: 'Vector3', X: SIZE / 2, Y: SIZE / 2, Z: THICK / 2 };
shape.Data.localToBody.position = { $type: 'Vector4', W: 0, X: 0, Y: 0, Z: -THICK / 2 };
mesh.Data.RootChunk.parameters = params;
fs.writeFileSync(path.join(outDir, 'ground.mesh.json'), JSON.stringify(mesh));

const ent = read(propEntFile);
let comps = 0;
JSON.stringify(ent, (k, v) => {
  if (v && v.$type === 'entPhysicalMeshComponent') {
    v.mesh.DepotPath = { $type: 'ResourcePath', $storage: 'string', $value: MESH };
    v.name = { $type: 'CName', $storage: 'string', $value: 'cyberspike_ground' };
    v.chunkMask = '0'; // unseen: the level's own pieces are what shows
    v.castShadows = 'Never';
    v.castLocalShadows = 'Never';
    v.castRayTracedGlobalShadows = 'Never';
    comps++;
  }
  return v;
});
const r = ent.Data.RootChunk;
for (const key of ['resolvedDependencies', 'inplaceResources']) {
  for (const dep of r[key] || []) if (dep.DepotPath && String(dep.DepotPath.$value).endsWith('.mesh')) dep.DepotPath = { $type: 'ResourcePath', $storage: 'string', $value: MESH };
}
fs.writeFileSync(path.join(outDir, 'ground.ent.json'), JSON.stringify(ent));
console.log('one box of', SIZE, 'by', SIZE, 'm,', THICK, 'm thick | physical mesh components', comps);
