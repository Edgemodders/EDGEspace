// Cyberspace spike: the horizon band as one ring carrying the whole gradient.
//   node tools/make_gradients.mjs
// Writes out/json/grad_<preset>_<a|b>.xbm.json (512 x 512 float; the gradient down the rows, the same
// in every column; "a" with the horizon in the first rows, "b" turned over, since how the importer
// lays v on the ring is not known) and out/json/band_grad.mesh.json (the band ring with looks
// "<preset>_<a|b>_ev<n>": metal_base, black but for its Emissive texture, the gradient).
//
// Why (2026-12-21): four soft rings did not blend. The see-through material (hud_markers_transparent)
// is not see-through here: the rings hid the stars, each ring's soft edge went dark (dark seams
// between bands), and it drew a jagged pattern along the top ring. One opaque ring with the whole
// gradient in its texture has no seams, and it fades to black at the top, into the black sky.
//
// Each preset: stops [degrees above the horizon, [r, g, b]] (0 to 1), the last one black at the
// ring's top. The ring spans 0 to `top` degrees, so a stop at d degrees sits at tan(d) / tan(top) of
// its height.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLooks, glow } from './mesh_looks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const out = path.join(root, 'out', 'json');
export const PRESETS = {
  // the owner's: deep purple, red, orange, yellow, each at its own height
  sunset: [[0, [1, 0.8, 0.25]], [3, [1, 0.45, 0.06]], [8, [0.85, 0.1, 0.04]], [16, [0.35, 0.04, 0.38]], [26, [0.06, 0.04, 0.2]], [34, [0, 0, 0]]],
  // a lower sun: red, magenta, purple, deep blue
  low: [[0, [0.9, 0.12, 0.05]], [4, [0.7, 0.05, 0.4]], [10, [0.35, 0.04, 0.38]], [18, [0.05, 0.05, 0.3]], [28, [0, 0, 0]]],
  dusk: [[0, [0.6, 0.05, 0.12]], [3, [0.35, 0.05, 0.35]], [9, [0.15, 0.05, 0.35]], [16, [0.04, 0.05, 0.25]], [26, [0, 0, 0]]],
  // the owner's example of a lower sunset: black, deep blue, purple
  blue: [[0, [0.35, 0.05, 0.4]], [6, [0.06, 0.06, 0.35]], [14, [0.02, 0.02, 0.12]], [22, [0, 0, 0]]],
  // yellow, orange, hot pink, purple
  synth: [[0, [1, 0.85, 0.3]], [2, [1, 0.45, 0.05]], [6, [1, 0.15, 0.5]], [14, [0.4, 0.05, 0.5]], [24, [0, 0, 0]]],
};
// To EV 12 (2026-12-21): at the site with the game's own sun and sky, at night, the game's exposure
// is far darker than the darkness's fixed camera, and EV 3 showed nothing.
export const GRAD_EVS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const SIZE = 512;
const tpl = JSON.parse(fs.readFileSync(path.join(root, 'tools', 'game-json', 'q110_0_position.xbm.json'), 'utf8'));
const smooth = (t) => t * t * (3 - 2 * t);
const tanD = (d) => Math.tan((d * Math.PI) / 180);
function colourAt(stops, f, top) {
  // f: 0 at the ring's foot, 1 at its top; turned into degrees through the tangent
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
const looks = [];
for (const [name, stops] of Object.entries(PRESETS)) {
  const top = stops[stops.length - 1][0];
  for (const turn of ['a', 'b']) {
    const data = new Float32Array(SIZE * SIZE * 4);
    for (let row = 0; row < SIZE; row++) {
      const f = turn === 'a' ? row / (SIZE - 1) : 1 - row / (SIZE - 1);
      const [r, g, b] = colourAt(stops, f, top);
      for (let c = 0; c < SIZE; c++) data.set([r, g, b, 1], (row * SIZE + c) * 4);
    }
    const j = structuredClone(tpl);
    j.Data.RootChunk.renderTextureResource.renderResourceBlobPC.Data.textureData.Bytes = Buffer.from(data.buffer).toString('base64');
    fs.writeFileSync(path.join(out, `grad_${name}_${turn}.xbm.json`), JSON.stringify(j));
    for (const ev of GRAD_EVS) {
      const m = glow([255, 255, 255], ev);
      m.values = m.values.map((v) => (v.Emissive ? { ...v, Emissive: { ...v.Emissive, DepotPath: { ...v.Emissive.DepotPath, $value: `mod\\cyberspike\\grad_${name}_${turn}.xbm` } } } : v));
      looks.push([`${name}_${turn}_ev${ev}`, m]);
    }
  }
  console.log(`grad_${name}: 0 to ${top} degrees, both ways up`);
}
looks.sort((a, b) => (a[0] === 'sunset_a_ev3' ? -1 : b[0] === 'sunset_a_ev3' ? 1 : 0));
const ring = JSON.parse(fs.readFileSync(path.join(out, 'band_ring.raw.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'band_grad.mesh.json'), JSON.stringify(setLooks(ring, looks)));
console.log(`band_grad: ${looks.length} looks`);
