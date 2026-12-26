// Cyberspace spike: the level's look for the app's 0.8.0 controls: three baked skies, our own sun and
// its haze.
//   node tools/make_look.mjs
// Reads out/raw/hemisphere.mesh.json, out/raw/emissive_sphere.mesh.json and the float texture
// template tools/game-json/q110_0_position.xbm.json; writes JSON into out/json, to be turned into
// game files with cr2w_from_json under source/archive/mod/cyberspike:
//
// - sky_sunset, sky_dusk, sky_midnight (.xbm): 512 x 512 float, the horizon in the first rows (as
//   sky B, which showed the right way up on 2026-12-18), a turn of the dome along the columns. Each
//   has an afterglow where the sun is, at column SUN_AT; the app turns the dome to put it under the
//   sun (which way the columns run round the dome is not known: the app has a turn to set it).
// - sky_<kind>_<b>.mesh for b in 0 to 6: the game's sky hemisphere on metal_base with the sky as its
//   Emissive texture at EmissiveEV 0 to 6, each step double the last (the owner, 2026-12-21: EV -10
//   to 0 were black and EV 2 a white band; colours are now at most 1 per channel).
//   The hemisphere keeps its material in
//   preloadLocalMaterialInstances, so one mesh per brightness rather than appearances).
// - sun.mesh: the game's 1 m glowing sphere with looks "<colour>_ev<n>".
// - haze.mesh: the same sphere with additive see-through looks "<colour>_<faint|medium|strong>", for
//   shells around the sun.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setLooks, glow, additive, COLOURS } from './mesh_looks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const out = path.join(root, 'out', 'json');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const write = (name, j) => fs.writeFileSync(path.join(out, name), JSON.stringify(j));

// ---- the skies -----------------------------------------------------------------------------------
const SIZE = 512;
const SUN_AT = 0.25;
let seed = 5150;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function starField(count) {
  const m = new Map();
  for (let i = 0; i < count; i++) m.set(Math.floor(rand() * SIZE) + Math.floor(rand() * SIZE) * SIZE, 0.25 + rand() * 1.35);
  return m;
}
const smooth = (t) => t * t * (3 - 2 * t);
// stops: [[height, [r, g, b]], ...] from the horizon (0) up to the top (1), blended smoothly.
function band(stops, h) {
  for (let i = 1; i < stops.length; i++) {
    if (h <= stops[i][0]) {
      const [h0, c0] = stops[i - 1];
      const [h1, c1] = stops[i];
      const t = smooth((h - h0) / (h1 - h0));
      return c0.map((v, k) => v + (c1[k] - v) * t);
    }
  }
  return stops[stops.length - 1][1];
}
// Colours stay at or under 1 in every channel (2026-12-21: with channels over 1 the band went white
// as soon as it was bright enough to see, under the darkness's fixed camera), and the hues are kept
// pure, so a brighter EV makes them brighter, not whiter.
const SKIES = {
  // Midnight blue overhead; deep purple, red, orange and yellow down to the horizon; warmer where the sun is.
  sunset: {
    stops: [[0, [1, 0.8, 0.25]], [0.03, [1, 0.45, 0.06]], [0.08, [0.85, 0.1, 0.04]], [0.16, [0.3, 0.03, 0.32]], [0.32, [0.025, 0.02, 0.09]], [1, [0.004, 0.005, 0.02]]],
    bloom: 1,
    stars: [0, 0.55, 0.35], // stars are geometry now (tools/make_stars.mjs): baked ones streaked
  },
  // A lower sunset: black and deep blue overhead, purple, a thin red at the horizon.
  dusk: {
    stops: [[0, [0.6, 0.1, 0.05]], [0.04, [0.35, 0.05, 0.32]], [0.12, [0.05, 0.04, 0.25]], [0.32, [0.01, 0.012, 0.05]], [1, [0.002, 0.003, 0.01]]],
    bloom: 0.5,
    stars: [0, 0.25, 0.6],
  },
  // Near black with a navy glow low down, and many stars.
  midnight: {
    stops: [[0, [0.03, 0.05, 0.14]], [0.08, [0.01, 0.015, 0.05]], [1, [0.002, 0.003, 0.01]]],
    bloom: 0,
    stars: [0, 0.08, 1],
  },
};
const tpl = read('tools/game-json/q110_0_position.xbm.json');
for (const [kind, s] of Object.entries(SKIES)) {
  const [count, from, strength] = s.stars;
  const stars = starField(count);
  const data = new Float32Array(SIZE * SIZE * 4);
  for (let row = 0; row < SIZE; row++) {
    const h = row / (SIZE - 1);
    for (let col = 0; col < SIZE; col++) {
      const u = col / SIZE;
      let [r, g, b] = band(s.stops, h);
      if (s.bloom) {
        const du = Math.min(Math.abs(u - SUN_AT), 1 - Math.abs(u - SUN_AT));
        const near = Math.exp(-((du / 0.08) ** 2)) * Math.exp(-h / 0.2);
        // toward a warm sun colour, never past 1
        const t = Math.min(1, 0.6 * s.bloom * near);
        r += (1 - r) * t;
        g += (0.6 - g) * t * (g < 0.6 ? 1 : 0);
        b += (0.2 - b) * t * (b < 0.2 ? 1 : 0);
      }
      const star = stars.get(col + row * SIZE);
      if (star && h > from) {
        const v = star * strength;
        r += v; g += v; b += v * 1.1;
      }
      data.set([r, g, b, 1], (row * SIZE + col) * 4);
    }
  }
  const j = structuredClone(tpl);
  j.Data.RootChunk.renderTextureResource.renderResourceBlobPC.Data.textureData.Bytes = Buffer.from(data.buffer).toString('base64');
  write(`sky_${kind}.xbm.json`, j);
  // EV 0 to 6 in steps of 1 (each double the last): on 2026-12-21 every step below EV 2 was black
  // and EV 2 was the first to show, in steps of 2.
  // to EV 12: at the game's own sun site, at night, the exposure is far darker (2026-12-21)
  for (const [tag, ev] of Array.from({ length: 13 }, (_, i) => [String(i), i])) {
    const dome = read('out/raw/hemisphere.mesh.json');
    const mat = dome.Data.RootChunk.preloadLocalMaterialInstances[0].Data;
    mat.baseMaterial.DepotPath.$value = 'engine\\materials\\metal_base.remt';
    mat.values = glow([255, 255, 255], ev).values.map((v) => (v.Emissive ? { ...v, Emissive: { ...v.Emissive, DepotPath: { ...v.Emissive.DepotPath, $value: `mod\\cyberspike\\sky_${kind}.xbm` } } } : v));
    write(`sky_${kind}_${tag}.mesh.json`, dome);
  }
  console.log(`sky_${kind}: texture and 13 domes`);
}

// ---- the sun and its haze --------------------------------------------------------------------------
export const SUN_EVS = [2, 5, 8, 11];
const sunLooks = [];
for (const [name, rgb] of Object.entries(COLOURS)) for (const ev of SUN_EVS) sunLooks.push([`${name}_ev${ev}`, glow(rgb, ev)]);
sunLooks.sort((a, b) => (a[0] === 'yellow_ev8' ? -1 : b[0] === 'yellow_ev8' ? 1 : 0));
write('sun.mesh.json', setLooks(read('out/raw/emissive_sphere.mesh.json'), sunLooks));
console.log(`sun: ${sunLooks.length} looks`);

const HAZE = { faint: 0.05, medium: 0.15, strong: 0.4 };
const hazeLooks = [];
for (const [name, rgb] of Object.entries(COLOURS)) for (const [k, m] of Object.entries(HAZE)) hazeLooks.push([`${name}_${k}`, additive(rgb, m)]);
write('haze.mesh.json', setLooks(read('out/raw/emissive_sphere.mesh.json'), hazeLooks));
console.log(`haze: ${hazeLooks.length} looks`);
