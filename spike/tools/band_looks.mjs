// Cyberspace spike: the band ring's looks, "<mode>_<colour>_<strength>".
//   node tools/band_looks.mjs <mesh json in> <mesh json out>
// mode "add": the game's hud_markers_transparent.mt, see-through and additive (as the sun's haze),
//   so overlapping rings blend; unverified that it adds.
// mode "solid": metal_base, black but for its Emissive texture, the ramp: opaque, so a ring in
//   front hides what is behind, but certain to show.
// Both carry mod\cyberspike\band_ramp.xbm (a soft bell from foot to top).
import fs from 'node:fs';
import { setLooks } from './mesh_looks.mjs';

const [inFile, outFile] = process.argv.slice(2);
export const BAND_COLOURS = {
  yellow: [255, 215, 70],
  gold: [255, 170, 30],
  orange: [255, 110, 20],
  red: [235, 30, 20],
  crimson: [170, 10, 40],
  magenta: [230, 30, 150],
  pink: [255, 110, 170],
  purple: [120, 30, 200],
  violet: [70, 20, 140],
  deepblue: [20, 30, 140],
  blue: [40, 90, 230],
  cyan: [30, 200, 240],
};
const ref = (p) => ({ DepotPath: { $type: 'ResourcePath', $storage: 'string', $value: p }, Flags: 'Default' });
const cname = (v) => ({ $type: 'CName', $storage: 'string', $value: v });
const color = ([r, g, b]) => ({ $type: 'Color', Alpha: 255, Blue: b, Green: g, Red: r });
const inst = (base, values) => ({ $type: 'CMaterialInstance', audioTag: cname('None'), baseMaterial: ref(base), cookingPlatform: 'PLATFORM_None', enableMask: 0, metadata: null, resourceVersion: 4, values });
const RAMP = 'mod\\cyberspike\\band_ramp.xbm';
const add = (rgb, mult) =>
  inst('base\\fx\\shaders\\hud_markers_transparent.mt', [
    { $type: 'Float', AdditiveAlphaBlend: 1 },
    { $type: 'rRef:ITexture', Diffuse: ref(RAMP) },
    { $type: 'Color', Color: color(rgb) },
    { $type: 'Color', Second_Color: color(rgb) },
    { $type: 'Float', ColorMultiplier: mult },
  ]);
const solid = (rgb, ev) =>
  inst('engine\\materials\\metal_base.remt', [
    { $type: 'Vector4', BaseColorScale: { $type: 'Vector4', W: 0, X: 0, Y: 0, Z: 0 } },
    { $type: 'Color', EmissiveColor: color(rgb) },
    { $type: 'Float', EmissiveEV: ev },
    { $type: 'rRef:ITexture', Emissive: ref(RAMP) },
  ]);
const STRENGTHS = { faint: [0.2, 1], medium: [0.6, 3], strong: [1.8, 5] };
const looks = [];
for (const [name, rgb] of Object.entries(BAND_COLOURS)) {
  for (const [s, [mult, ev]] of Object.entries(STRENGTHS)) {
    looks.push([`add_${name}_${s}`, add(rgb, mult)]);
    looks.push([`solid_${name}_${s}`, solid(rgb, ev)]);
  }
}
fs.writeFileSync(outFile, JSON.stringify(setLooks(JSON.parse(fs.readFileSync(inFile, 'utf8')), looks)));
console.log(`${looks.length} looks -> ${outFile}`);
