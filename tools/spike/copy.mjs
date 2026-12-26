// Copies the Cyberspace spike's own source files from the working folder into spike/, by a list
// of what may come: our app, our script, our tools and the notes. Nothing taken from the game is
// on the list (tools/game-json, out, packed, source), and a file that is not plain text, or is
// too large for one of ours, stops the copy.
//   node tools/spike/copy.mjs [<the spike's folder>]           copy
//   node tools/spike/copy.mjs --check [<the spike's folder>]   say what differs, change nothing
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const check = args.includes('--check');
const from = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(repo, '..', 'Projects', 'CyberspaceSpike'));
const to = path.join(repo, 'spike');

const LIST = [
  { dir: '.', name: /^README\.md$/, as: 'NOTES.md' },
  { dir: 'apps/jackin-spike', name: /^(mod\.mjs|rednode-app\.json)$/ },
  { dir: 'scripts/JackInSpike', name: /^JackInSpike\.reds$/ },
  { dir: 'source/scenes', name: /^cyberspike_dark\.scene\.json$/ },
  { dir: 'tools', name: /\.(mjs|py|ps1)$/ },
];
const MOST = 300_000;

if (!fs.existsSync(from)) {
  console.error(`No spike folder at ${from}.`);
  process.exit(1);
}
const wanted = new Map();
for (const { dir, name, as } of LIST) {
  for (const e of fs.readdirSync(path.join(from, dir), { withFileTypes: true })) {
    if (!e.isFile() || !name.test(e.name)) continue;
    const file = path.join(from, dir, e.name);
    const bytes = fs.readFileSync(file);
    if (bytes.length > MOST || bytes.includes(0)) {
      console.error(`Stopped, nothing copied: ${file} is not plain text of our own size (${bytes.length} bytes).`);
      process.exit(1);
    }
    wanted.set(path.posix.join(dir, as ?? e.name), bytes.toString('utf8').replace(/\r\n/g, '\n'));
  }
}
let changed = 0;
for (const [rel, text] of wanted) {
  const file = path.join(to, rel);
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) continue;
  changed++;
  console.log(`${check ? 'differs' : 'copied'}: ${rel}`);
  if (check) continue;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
console.log(`${wanted.size} files, ${changed} ${check ? 'differ' : 'copied'}.`);
if (check && changed) process.exitCode = 1;
