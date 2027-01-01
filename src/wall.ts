// The Blackwall at a level's edges, as points: the game's own does not show outside its scene, so
// ours is a cloud (docs/design.md, B5). Each side can have a look of its own. Pure.
import { MOST_OBJECT_POINTS, hashText, seeded } from "./points";
import type { Vec2, Vec3 } from "./model";

/** How tall it is, metres. The editor's is too. */
export const WALL_HEIGHT = 45;
/** Its colour, linear, as the editor's. */
const RED = [1, 0.1, 0.16];
/** Points a square metre, while the whole wall stays within what one object may have. */
const DENSITY = 4;
/** One share of the points stands along its foot and its top. */
const RIMS = 0.12;
/** Dots and columns are this far apart, metres. */
const STEP = 3;
/** A dot's radius, metres. */
const DOT = 0.6;

/** `dots`: rows of round spots, each row shifted by half, as in the editor. `columns`: lines of uneven height. `even`: the same everywhere. */
export type WallPattern = "dots" | "columns" | "even";
export interface WallSide {
  pattern: WallPattern;
  /** Times the colour. */
  glow: number;
}
/** How thick the solid behind it is, metres. */
const THICK = 4;

/** What Bake Level makes. */
export const WALL: WallSide = { pattern: "dots", glow: 1 };
/** The sides in order: +Y, +X, -Y, -X. */
export type WallSides = [WallSide, WallSide, WallSide, WallSide];

export interface WallPoints {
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

/** The wall round a ground of this size. The same ground gives the same points. */
export function wallPoints([sx, sy]: Vec2, sides: WallSides = [WALL, WALL, WALL, WALL]): WallPoints {
  const lengths = [sx, sy, sx, sy], area = 2 * (sx + sy) * WALL_HEIGHT;
  const per = Math.min(DENSITY, MOST_OBJECT_POINTS / area);
  const counts = lengths.map((l) => Math.floor(l * WALL_HEIGHT * per)), count = counts.reduce((a, b) => a + b, 0);
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3), random = seeded(hashText(`wall ${sx} ${sy}`));
  let at = 0;
  lengths.forEach((long, side) => {
    const { pattern, glow } = sides[side], tall = Array.from({ length: Math.ceil(long / STEP) }, () => 0.55 + 0.45 * random());
    for (let i = 0; i < counts[side]; i++, at += 3) {
      let along = random() * long, up = random() * WALL_HEIGHT;
      if (random() < RIMS) up = (random() < 0.5 ? 0 : WALL_HEIGHT - 0.3) + 0.3 * random();
      else if (pattern === "columns") {
        const n = Math.floor(along / STEP);
        along = (n + 0.5) * STEP + 0.12 * (random() - 0.5);
        up *= tall[n];
      } else if (pattern === "dots") {
        const row = Math.floor(up / STEP), n = Math.floor(along / STEP), a = random() * 2 * Math.PI, r = DOT * Math.sqrt(random());
        along = (n + (row % 2 ? 0.75 : 0.25)) * STEP + r * Math.cos(a);
        up = (row + 0.5) * STEP + r * Math.sin(a);
      }
      along = Math.min(long, Math.max(0, along)) - long / 2;
      const [x, y] = [[along, sy / 2], [sx / 2, along], [along, -sy / 2], [-sx / 2, along]][side];
      positions[at] = x;
      positions[at + 1] = y;
      positions[at + 2] = up;
      for (let a = 0; a < 3; a++) colors[at + a] = RED[a] * glow;
    }
  });
  return { count, positions, colors };
}
