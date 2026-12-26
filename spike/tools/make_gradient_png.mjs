// Cyberspace spike: the band's gradients as ordinary colour pictures (PNG, 8 bits a channel), for
// REDbridge's project.import with the "color" texture setup.
//   node tools/make_gradient_png.mjs
// Writes source/raw/mod/cyberspike/grad_<preset>_<a|b>.png, 16 x 512, the gradient down the rows.
//
// Why (2026-12-21): the band drawn from the float gradients (TEXG_Generic_Data, TRF_HDRFloat) came out
// a soft warm white, while colours set on the material itself (the grid, the sun) show fully: likely
// metal_base read the data texture for its brightness only. A colour texture is the test.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = path.join(here, '..', 'source', 'raw', 'mod', 'cyberspike');
// the same presets as tools/make_gradients.mjs
const PRESETS = {
  sunset: [[0, [1, 0.8, 0.25]], [3, [1, 0.45, 0.06]], [8, [0.85, 0.1, 0.04]], [16, [0.35, 0.04, 0.38]], [26, [0.06, 0.04, 0.2]], [34, [0, 0, 0]]],
  low: [[0, [0.9, 0.12, 0.05]], [4, [0.7, 0.05, 0.4]], [10, [0.35, 0.04, 0.38]], [18, [0.05, 0.05, 0.3]], [28, [0, 0, 0]]],
  dusk: [[0, [0.6, 0.05, 0.12]], [3, [0.35, 0.05, 0.35]], [9, [0.15, 0.05, 0.35]], [16, [0.04, 0.05, 0.25]], [26, [0, 0, 0]]],
  blue: [[0, [0.35, 0.05, 0.4]], [6, [0.06, 0.06, 0.35]], [14, [0.02, 0.02, 0.12]], [22, [0, 0, 0]]],
  synth: [[0, [1, 0.85, 0.3]], [2, [1, 0.45, 0.05]], [6, [1, 0.15, 0.5]], [14, [0.4, 0.05, 0.5]], [24, [0, 0, 0]]],
};
const W = 16;
const H = 512;
const smooth = (t) => t * t * (3 - 2 * t);
const tanD = (d) => Math.tan((d * Math.PI) / 180);
function colourAt(stops, f, top) {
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
// sRGB encoding: a colour texture is read back to linear by the game
const toSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(rows) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const rawData = Buffer.concat(rows.map((rgb) => Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: W }, () => rgb).flat())])));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(rawData)), chunk('IEND', Buffer.alloc(0))]);
}
for (const [name, stops] of Object.entries(PRESETS)) {
  const top = stops[stops.length - 1][0];
  for (const turn of ['a', 'b']) {
    const rows = [];
    for (let row = 0; row < H; row++) {
      const f = turn === 'a' ? row / (H - 1) : 1 - row / (H - 1);
      rows.push(colourAt(stops, f, top).map(toSrgb));
    }
    const file = path.join(raw, `grad_${name}_${turn}.png`);
    fs.writeFileSync(file, png(rows));
    console.log(file);
  }
}
