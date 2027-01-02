// The Blackwall at a level's edges, as points: the game's own does not show outside its scene, so
// ours is a cloud (docs/design.md, B5). Each side can have a look of its own. The style of glyphs is
// no cloud: glyphs.ts has it. Pure.
import { MOST_OBJECT_POINTS, hashText, seeded } from "./points";
import type { Vec2, Vec3, WallStyle } from "./model";

/** How tall it is, metres. The editor's is too. */
export const WALL_HEIGHT = 45;
/** Its colour, linear, as the editor's. */
export const WALL_RED = [1, 0.1, 0.16];
/** Points a square metre at most, while the whole wall stays within what one object may have. */
const DENSITY = 4;
/** One share of the points stands along its foot and its top. */
const RIMS = 0.12;
/** Dots and columns are this far apart, metres. */
const STEP = 3;
/** A dot's radius, metres. */
const DOT = 0.6;

/** The styles that are points. */
export type PointStyle = Exclude<WallStyle, "glyphs">;
export interface WallSide {
  /** `columns`: lines of uneven height. `dots`: rows of round spots, each row shifted by half. */
  pattern: PointStyle;
  /** Times the colour. */
  glow: number;
  /** How large its points are, as the material's `ParticleSize`. Larger ones stand farther apart. */
  size: number;
}
/** How thick the solid behind it is, metres. */
const THICK = 4;

/** The two looks, as test B6 showed them on its sides 3 and 4. */
export const WALLS: Record<PointStyle, WallSide> = { columns: { pattern: "columns", glow: 1.5, size: 0.2 }, dots: { pattern: "dots", glow: 3, size: 0.1 } };
/** How wide the game draws a point, metres, for its `size` (from test B6's pictures). */
export const drawnWidth = (size: number): number => 2 * size;
/** The sides in order: +Y, +X, -Y, -X. One without a look has no points. */
export type WallSides = (WallSide | undefined)[];
/** How tall each of so many columns is, a share of the wall's height. */
export const columnHeights = (columns: number, random: () => number): number[] => Array.from({ length: columns }, () => 0.55 + 0.45 * random());
/** The same look on all four; no points in the style of glyphs. */
export const allSides = (style: WallStyle): WallSides => new Array(4).fill(style === "glyphs" ? undefined : WALLS[style]);

/** The points of the sides that have points of one size. */
export interface WallPoints {
  size: number;
  count: number;
  /** x, y, z a point, metres from the level's middle. */
  positions: Float32Array;
  /** Red, green, blue a point, linear. */
  colors: Float32Array;
}

/** One of the solid boxes that stop V at the wall: its top's middle, its turn, and its size, metres. */
export interface WallBox {
  position: Vec3;
  yaw: number;
  box: Vec3;
}

/** What stops V: boxes whose inner faces are the wall, none longer than `most`. */
export function wallBoxes([sx, sy]: Vec2, most: number): WallBox[] {
  return [0, 1, 2, 3].flatMap((side) => {
    const [long, out] = side % 2 ? [sy, sx / 2] : [sx, sy / 2], n = Math.ceil(long / most), by = long / n, off = (side < 2 ? 1 : -1) * (out + THICK / 2);
    return Array.from({ length: n }, (_, i): WallBox => {
      const along = (i + 0.5) * by - long / 2;
      return { position: side % 2 ? [off, along, WALL_HEIGHT] : [along, off, WALL_HEIGHT], yaw: side % 2 ? 90 : 0, box: [by, THICK, WALL_HEIGHT] };
    });
  });
}

/** The wall round a ground of this size, a cloud for each size of point. The same ground gives the same points. */
export function wallPoints([sx, sy]: Vec2, sides: WallSides): WallPoints[] {
  const lengths = [sx, sy, sx, sy], random = seeded(hashText(`wall ${sx} ${sy}`));
  // In a column, points stand four times their `size` apart, little more than their width in the game.
  const wanted = sides.map((s, i) => (s ? lengths[i] * WALL_HEIGHT * Math.min(DENSITY, 1 / (4 * s.size * STEP)) : 0));
  const share = Math.min(1, MOST_OBJECT_POINTS / wanted.reduce((a, b) => a + b, 0)), counts = wanted.map((n) => Math.floor(n * share));
  return [...new Set(sides.flatMap((s) => (s ? [s.size] : [])))].map((size): WallPoints => {
    const count = counts.reduce((sum, n, i) => sum + (sides[i]?.size === size ? n : 0), 0);
    const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    let at = 0;
    sides.forEach((look, side) => {
      if (look?.size !== size) return;
      const long = lengths[side], n = counts[side], rims = Math.round(n * RIMS), columns = Math.ceil(long / STEP);
      const tall = columnHeights(columns, random), all = tall.reduce((a, b) => a + b, 0);
      let column = 0, before = 0;
      for (let i = 0; i < n; i++, at += 3) {
        let along = random() * long, up = random() * WALL_HEIGHT;
        if (i < rims) {
          // Its foot and its top, as even as the columns.
          along = ((i >> 1) + random() * 0.5) * ((2 * long) / rims);
          up = (i % 2 ? WALL_HEIGHT - 0.3 : 0) + 0.3 * random();
        } else if (look.pattern === "columns") {
          // All columns end to end, and the points one after another along them: no column has a gap.
          const place = ((i - rims + random() * 0.5) / (n - rims)) * all;
          while (column < columns - 1 && place > before + tall[column]) before += tall[column++];
          along = (column + 0.5) * STEP + 0.12 * (random() - 0.5);
          up = Math.min(tall[column], Math.max(0, place - before)) * WALL_HEIGHT;
        } else {
          const row = Math.floor(up / STEP), m = Math.floor(along / STEP), a = random() * 2 * Math.PI, r = DOT * Math.sqrt(random());
          along = (m + (row % 2 ? 0.75 : 0.25)) * STEP + r * Math.cos(a);
          up = (row + 0.5) * STEP + r * Math.sin(a);
        }
        along = Math.min(long, Math.max(0, along)) - long / 2;
        const [x, y] = [[along, sy / 2], [sx / 2, along], [along, -sy / 2], [-sx / 2, along]][side];
        positions.set([x, y, up], at);
        for (let a = 0; a < 3; a++) colors[at + a] = WALL_RED[a] * look.glow;
      }
    });
    return { size, count, positions, colors };
  });
}
