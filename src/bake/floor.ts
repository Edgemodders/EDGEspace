// The level's floor for the game: a black sheet out past the sky's foot, and the ground's lines
// over it as thin glowing strips. The lines are shapes and not a picture: a picture stretched over
// kilometres gave lines 23 m wide in the game, and one repeated drew nothing (the spike).
//
// The lines come in tiles about 1 km across, since the game places a mesh's corners in steps of its
// size (shape.ts). Tiles that look the same share one mesh.
import type { Ground, Vec2 } from "../model";
import type { Shape } from "./shape";

/** A tile's side, metres, where the spacing divides it; else the nearest that is a whole number of spacings, or less. */
const TILE = 1000;
/** The most lines a tile has in one direction: its corners must fit a mesh's piece. */
const MOST_LINES = 4000;
/** The most tiles a floor has. */
export const MOST_TILES = 1024;

/** A line's width near V, metres: closer lines are thinner, so a fine grid is not a sheet. The spike's widths: 5 cm at 2 m apart, 12 cm at 10 m, 30 cm at 50 m. */
export function lineWidth(spacing: number): number {
  return Math.min(0.03 * spacing ** 0.6, spacing * 0.4);
}

/**
 * Lines far from where V arrives are wider, and never closer together than `apart`: a line thinner
 * than a pixel fades and shimmers (the spike, 2026-12-21). `within` is metres from the arrival.
 */
const FAR = [
  { within: 1000, wider: 1, apart: 0 },
  { within: 2000, wider: 2, apart: 10 },
  { within: 4000, wider: 4, apart: 25 },
  { within: Infinity, wider: 8, apart: 50 },
];

/** The spacing, or every fifth line of it (as the editor drops far lines), and so on, until the lines are `apart`. */
function atLeast(spacing: number, apart: number): number {
  let s = spacing;
  while (s < apart) s *= 5;
  return s;
}

export interface LineTile {
  /** Which of the floor's meshes it shows. */
  mesh: number;
  /** Its middle, metres from the level's origin. */
  at: Vec2;
}
export interface Lines {
  meshes: Shape[];
  tiles: LineTile[];
  /** The spacing baked nearest V: the level's own, unless that would take too many tiles. */
  spacing: number;
}

/** A strip `width` wide along one axis (0 along X, 1 along Y) at `at` on the other, `half` metres either way from the middle. */
function strip(shape: Shape, axis: 0 | 1, at: number, half: number, width: number): void {
  const n = shape.positions.length / 3, w = width / 2;
  for (const [along, across] of [[-half, at - w], [half, at - w], [half, at + w], [-half, at + w]]) shape.positions.push(axis ? across : along, axis ? along : across, 0);
  shape.index.push(n, n + 1, n + 2, n, n + 2, n + 3);
}

/** The ground's lines: at every whole number of spacings from the level's origin, as the editor draws them, out to the ground's edges. */
export function groundLines(ground: Pick<Ground, "size" | "spacing">, arrival: Vec2 = [0, 0]): Lines {
  const half = [ground.size[0] / 2, ground.size[1] / 2];
  let spacing = ground.spacing, side = 0, counts = [0, 0], first = [0, 0];
  for (;;) {
    side = spacing * Math.max(1, Math.min(MOST_LINES, Math.floor(TILE / spacing + 1e-9)));
    first = half.map((h) => Math.floor(-h / side + 1e-9));
    counts = half.map((h, a) => Math.ceil(h / side - 1e-9) - first[a]);
    if (counts[0] * counts[1] <= MOST_TILES) break;
    spacing *= 5;
  }
  const meshes: Shape[] = [], tiles: LineTile[] = [], known = new Map<string, number>();
  for (let i = 0; i < counts[0]; i++) {
    for (let j = 0; j < counts[1]; j++) {
      const lo = [first[0] + i, first[1] + j].map((k, a) => Math.max(-half[a], k * side));
      const hi = [first[0] + i + 1, first[1] + j + 1].map((k, a) => Math.min(half[a], k * side));
      const mid: Vec2 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      const far = FAR.find((f) => Math.hypot(mid[0] - arrival[0], mid[1] - arrival[1]) < f.within)!;
      const s = atLeast(spacing, far.apart), width = Math.min(lineWidth(s) * far.wider, s * 0.4);
      // A tile has the lines on its west and south edges and leaves those on its east and north to
      // the next tile, but for the last tile of a row.
      const at = [0, 1].map((a) => {
        const out: number[] = [], slack = s * 1e-6;
        for (let k = Math.ceil((lo[a] - slack) / s); k * s < hi[a] - slack || (hi[a] === half[a] && k * s <= hi[a] + slack); k++) out.push(k * s - mid[a]);
        return out;
      });
      if (!at[0].length && !at[1].length) continue;
      const reach = [0, 1].map((a) => (hi[a] - lo[a]) / 2 + width / 2);
      const key = JSON.stringify([reach, width, at].flat(3).map((v) => Math.round(v * 1e4)).concat(at[0].length));
      let mesh = known.get(key);
      if (mesh === undefined) {
        const shape: Shape = { positions: [], index: [] };
        for (const x of at[0]) strip(shape, 1, x, reach[1], width);
        for (const y of at[1]) strip(shape, 0, y, reach[0], width);
        known.set(key, (mesh = meshes.push(shape) - 1));
      }
      tiles.push({ mesh, at: mid });
    }
  }
  return { meshes, tiles, spacing };
}
