// Cyberspace spike: give an imported mesh's first material a plain glow (metal_base with a white
// Emissive texture, a colour and a strength), black otherwise.
//   node tools/glow_material.mjs <mesh json in> <mesh json out> [r g b] [EV]
import fs from 'node:fs';

const [inFile, outFile, r = '40', g = '200', b = '255', ev = '3'] = process.argv.slice(2);
const mesh = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const root = mesh.Data.RootChunk;
const list = root.localMaterialBuffer?.materials?.length ? root.localMaterialBuffer.materials : root.preloadLocalMaterialInstances;
const first = list[0].Data ?? list[0];
console.log('first material:', first.baseMaterial.DepotPath.$value, '| bounds', JSON.stringify(root.boundingBox.Min), JSON.stringify(root.boundingBox.Max));
first.values = [
  { $type: 'Vector4', BaseColorScale: { $type: 'Vector4', W: 0, X: 0, Y: 0, Z: 0 } },
  { $type: 'Color', EmissiveColor: { $type: 'Color', Alpha: 255, Blue: Number(b), Green: Number(g), Red: Number(r) } },
  { $type: 'Float', EmissiveEV: Number(ev) },
  { $type: 'rRef:ITexture', Emissive: { DepotPath: { $type: 'ResourcePath', $storage: 'string', $value: 'engine\\textures\\editor\\white.xbm' }, Flags: 'Default' } },
];
fs.writeFileSync(outFile, JSON.stringify(mesh));
console.log(`glow ${r}, ${g}, ${b} at EV ${ev} -> ${outFile}`);
