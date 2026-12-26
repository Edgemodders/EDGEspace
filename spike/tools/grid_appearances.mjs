// Cyberspace spike: give an imported grid mesh one glowing material per colour and strength, each its
// own appearance ("<colour>_ev<n>"), so the app picks the grid's look with meshAppearance.
//   node tools/grid_appearances.mjs <mesh json in> <mesh json out>
import fs from 'node:fs';
import { setLooks, glow, COLOURS } from './mesh_looks.mjs';

const [inFile, outFile] = process.argv.slice(2);
export const GRID_EVS = [0, 1, 3, 5, 7];
const looks = [];
for (const [name, rgb] of Object.entries(COLOURS)) for (const ev of GRID_EVS) looks.push([`${name}_ev${ev}`, glow(rgb, ev)]);
// "default" is cyan at EV 3.
looks.sort((a, b) => (a[0] === 'cyan_ev3' ? -1 : b[0] === 'cyan_ev3' ? 1 : 0));
const mesh = setLooks(JSON.parse(fs.readFileSync(inFile, 'utf8')), looks);
fs.writeFileSync(outFile, JSON.stringify(mesh));
console.log(`${looks.length} looks -> ${outFile}`);
