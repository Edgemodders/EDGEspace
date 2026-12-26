// The environments' last steps, after make_env.py and bake_dark.mjs: the trigger areas into the
// baked sector (add_env.mjs), the JSON into game files, the archive packed, and all of it read back.
//   node tools/build_env.mjs
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SITES } from './bake_dark.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);
const core = await import(pathToFileURL('E:/Modding/Cyberpunk 2077/EDGEbuilder/dist/core.mjs').href);
const bridge = new core.BridgeClient('E:/Modding/Cyberpunk 2077/REDbridge/src/REDbridge/bin/Release/net10.0/REDbridge.exe', 'E:/SteamLibrary/steamapps/common/Cyberpunk 2077');
const sector = at('source', 'archive', 'edgebuilder', 'cyberspike_dark', 'cyberspike_dark.streamingsector');
const base = at('out', 'json', 'cyberspike_dark.base.json');
const env = at('out', 'json', 'cyberspike_dark.env.json');
const packed = at('packed', 'archive', 'pc', 'mod');
const read = async (file) => {
  const out = at('out', 'json', 'readback.json');
  await bridge.call('cr2w.fileToJson', { file, outFile: out });
  return JSON.parse(fs.readFileSync(out, 'utf8')).Data.RootChunk;
};
bridge.start();
try {
  await bridge.call('cr2w.fileToJson', { file: sector, outFile: base });
  if (JSON.parse(fs.readFileSync(base, 'utf8')).Data.RootChunk.nodes.length !== SITES.length) throw new Error('the sector already has its areas: run bake_dark.mjs first');
  console.log(execFileSync(process.execPath, [at('tools', 'add_env.mjs'), at('out', 'raw', 'env_trigger_node.json'), base, env], { encoding: 'utf8', cwd: root }).trim());
  await bridge.call('cr2w.fromJson', { jsonFile: env, outFile: sector });
  for (const s of SITES) {
    const own = /^mod\\cyberspike\\(\w+)\.envparam$/.exec(s.env)?.[1];
    if (own) await bridge.call('cr2w.fromJson', { jsonFile: at('out', 'json', `${own}.envparam.json`), outFile: at('source', 'archive', 'mod', 'cyberspike', `${own}.envparam`) });
  }
  const r = await bridge.call('project.pack', { dir: at('source', 'archive'), outDir: packed, modName: 'zzz_cyberspace_spike' });
  console.log('packed', JSON.stringify(r).slice(0, 300));
  // read back: each area's file, priority, place and the sun it carries
  const back = await read(sector);
  const sun = (areas) => {
    const l = areas.map((h) => h.Data ?? h).find((d) => d.$type === 'LightAreaSettings');
    const v = l.sunColor.Elements.map((e) => e.Value.Alpha);
    return `sun strength ${Math.min(...v)} to ${Math.max(...v)} in ${v.length} points, turn ${l.sunRotationOffset?.Elements?.[0]?.Value ?? 'none'}`;
  };
  back.nodes.forEach((h, i) => {
    if (h.Data.$type !== 'worldTriggerAreaNode') return;
    const n = h.Data.notifiers[0].Data;
    const e = back.nodeData.Data.find((x) => Number(x.nodeIdx) === i);
    const areas = n.params.areaParameters;
    const p = e.transform.position;
    console.log(`${h.Data.debugName.$value}: ${n.env.DepotPath.$value}, priority ${n.priority}, at ${p.X} ${p.Y} ${p.Z}, ${areas.some((a) => (a.Data ?? a).$type === 'LightAreaSettings') ? sun(areas) : 'no light settings'}`);
  });
  for (const s of SITES.filter((x) => x.env.startsWith('mod'))) {
    const f = await read(at('source', 'archive', ...s.env.split('\\')));
    console.log(`${s.env}: ${sun(f.renderAreaSettings.areaParameters)}`);
  }
} catch (e) {
  console.error(String(e?.message ?? e));
  process.exitCode = 1;
} finally {
  bridge.stop();
}
