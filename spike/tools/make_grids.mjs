// Cyberspace spike: the floor grid at several spacings, one 1 km tile each, for the app's choice.
//   node tools/make_grids.mjs
// Writes source/raw/mod/cyberspike/grid_<spacing>.glb, each a 1 km tile (make_grid_glb.mjs "tile":
// a mesh 12 km across stores its corners in steps of 18 cm, a 1 km tile in steps of 1.5 cm). Then
// for each: REDbridge's project.import with plane_black.mesh as its template, cr2w to JSON,
// tools/grid_appearances.mjs, JSON back to the mesh, and pack. The app lays the tiles side by side.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = path.join(here, '..', 'source', 'raw', 'mod', 'cyberspike');
export const TILE = 1000;
// spacing in metres, line width in metres: closer lines are thinner, so a fine grid is not a sheet.
export const GRIDS = [
  [2, 0.05],
  [5, 0.08],
  [10, 0.12],
  [25, 0.2],
  [50, 0.3],
];
// Far tiles get wider lines (the owner, 2026-12-21: the lines should not dim with distance). The
// glow does not fall off; a far line thinner than a pixel is blended with the black floor and looks
// dim. Width classes: grid_<s> as above, grid_<s>_w1 to _w3 at 2, 4 and 8 times (at most 0.4 of the
// spacing). The app picks a class by each tile's distance from the middle.
export const WIDER = [1, 2, 4, 8];
for (const [spacing, width] of GRIDS) {
  WIDER.forEach((k, cls) => {
    const out = path.join(raw, cls ? `grid_${spacing}_w${cls}.glb` : `grid_${spacing}.glb`);
    const w = Math.min(width * k, spacing * 0.4);
    execFileSync(process.execPath, [path.join(here, 'make_grid_glb.mjs'), out, String(TILE), String(spacing), String(w), 'tile'], { stdio: 'inherit' });
  });
}
