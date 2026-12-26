// Darkness spike, step 1: bake a sector of our own through REDbridge's sector.build (as the Hong
// Kong roads project does). It holds the solid ground at each site; add_env.mjs then adds the
// trigger areas that carry the environments.
//   node tools/bake_dark.mjs
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const core = await import(pathToFileURL('E:/Modding/Cyberpunk 2077/EDGEbuilder/dist/core.mjs').href);
const exe = 'E:/Modding/Cyberpunk 2077/REDbridge/src/REDbridge/bin/Release/net10.0/REDbridge.exe';
const game = 'E:/SteamLibrary/steamapps/common/Cyberpunk 2077';

export const NAME = 'cyberspike_dark';
// Two sites high over the western sea, 6 km apart: the game's own cyberspace environment, and ours.
export const SITES = [
  { id: 'game', at: [-7000, -5000, 3000], env: 'base\\weather\\24h_basic\\24h_cyberspace_v002.envparam' },
  { id: 'dark', at: [-7000, 1000, 3000], env: 'mod\\cyberspike\\dark.envparam' },
  // 2026-12-25: our darkness with the game's directional light on, in an orange of our own; the
  // second with the sun's turn set to 90 (make_env.py --sun, --turn).
  { id: 'sunlit', at: [-7000, 5000, 3000], env: 'mod\\cyberspike\\sunlit.envparam' },
  { id: 'sunturned', at: [-7000, -2000, 3000], env: 'mod\\cyberspike\\sunturned.envparam' },
];
export const HALF = 2200; // each site's area, half its side, metres
export const TALL = 1500; // and half its height

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const scene = {
    format: 1, name: NAME, game: '2.5', groups: [],
    objects: SITES.map((s) => ({
      id: `ground_${s.id}`, kind: 'entity', resource: 'mod\\cyberspike\\ground.ent', appearance: 'default',
      bounds: { min: [-2000, -2000, -4], max: [2000, 2000, 0] },
      transform: { position: s.at, rotation: [0, 0, 0, 1], scale: [1, 1, 1] },
      streaming: { primary: 6000, secondary: 5900 },
    })),
  };
  fs.mkdirSync(path.join(root, 'source', 'scenes'), { recursive: true });
  fs.writeFileSync(path.join(root, 'source', 'scenes', `${NAME}.scene.json`), JSON.stringify(scene, null, 2));
  const bridge = new core.BridgeClient(exe, game);
  bridge.start();
  try {
    const built = await bridge.call('sector.build', { project: root, scene });
    console.log('nodes', built.nodes, '| warnings', built.warnings.length, built.warnings.join(' / '), '|', built.sectorPath);
  } catch (e) {
    console.error(String(e?.message ?? e));
    process.exitCode = 1;
  } finally {
    bridge.stop();
  }
}
