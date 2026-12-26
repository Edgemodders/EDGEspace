// Cyberspace spike: give an imported star shell its brightness looks "white_ev<n>" and "blue_ev<n>".
//   node tools/star_looks.mjs <mesh json in> <mesh json out>
import fs from 'node:fs';
import { setLooks, glow } from './mesh_looks.mjs';

const [inFile, outFile] = process.argv.slice(2);
const TINTS = { white: [235, 240, 255], blue: [170, 200, 255], warm: [255, 230, 190] };
const looks = [];
for (const [name, rgb] of Object.entries(TINTS)) for (const ev of [-2, 0, 2, 4, 6]) looks.push([`${name}_ev${ev}`, glow(rgb, ev)]);
looks.sort((a, b) => (a[0] === 'white_ev2' ? -1 : b[0] === 'white_ev2' ? 1 : 0));
fs.writeFileSync(outFile, JSON.stringify(setLooks(JSON.parse(fs.readFileSync(inFile, 'utf8')), looks)));
console.log(`${looks.length} looks -> ${outFile}`);
