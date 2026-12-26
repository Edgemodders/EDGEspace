// A level's spot in the world (the owner, 2026-12-26): the world loads by place, so each level needs
// a place of its own, far from Night City and from every other level. The bake chooses it and keeps
// it in the level's file. Pure.
import type { LevelFile, Vec3 } from "../model";
import { SPOT_REACH } from "../model";
import { hashText } from "../points";
import { solidSize } from "./ground";

/** Where V can be in and round Night City, metres, on the generous side: read from the game's world on 2026-12-26. */
const CITY = { min: [-5500, -7100], max: [7300, 5000], top: 600 };
/** Slots of a grid over the western sea and higher. V has stood on ground of ours at 3,000 m; the higher slots are not tried. */
const WEST = [-7000, -10500, -14000];
const ALONG = [-14000, -10500, -7000, -3500, 0, 3500, 7000, 10500, 14000];
const HEIGHTS = [3000, 6500, 10000, 13500];

/** How near its spot V must be for the world to load the level, metres: anywhere on its ground. */
export function loadRange(level: Pick<LevelFile, "ground">): number {
  const [x, y] = solidSize(level);
  return Math.ceil(Math.hypot(x / 2, y / 2) + 150);
}

export interface TakenSpot {
  name: string;
  at: Vec3;
  range: number;
}

const away = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The level that would load together with one at this spot: V on the one must never be in reach of the other. */
const clash = (at: Vec3, range: number, taken: TakenSpot[]): TakenSpot | undefined => taken.find((t) => away(at, t.at) < range + t.range);

/** Whether a level of this size can stand here: all of it in the world, and out of reach of V in Night City. */
function fits(level: Pick<LevelFile, "ground">, at: Vec3, range: number): boolean {
  const half = level.ground.size.map((s) => s / 2);
  if (Math.abs(at[0]) + half[0] > SPOT_REACH || Math.abs(at[1]) + half[1] > SPOT_REACH) return false;
  const gap = [0, 1].map((i) => Math.max(CITY.min[i] - at[i], at[i] - CITY.max[i], 0));
  return Math.hypot(gap[0], gap[1], Math.max(at[2] - CITY.top, 0)) > range;
}

/**
 * The level's spot: the one its file has, while it still fits and no other level is there; else the
 * first free slot, lowest first, starting at one that comes from the level's id, so two authors'
 * levels seldom choose the same. `moved` says why a spot it had was left.
 */
export function chooseSpot(level: LevelFile, taken: TakenSpot[]): { spot: Vec3; range: number; moved?: string } {
  const range = loadRange(level);
  let moved: string | undefined;
  if (level.spot) {
    const other = clash(level.spot, range, taken);
    if (!other && fits(level, level.spot, range)) return { spot: level.spot, range };
    moved = other ? `${other.name} is too near the spot it had` : "it no longer fits at the spot it had";
  }
  for (const z of HEIGHTS) {
    const slots = WEST.flatMap((x) => ALONG.map((y): Vec3 => [x, y, z])).filter((at) => fits(level, at, range));
    const start = slots.length ? hashText(level.id) % slots.length : 0;
    const spot = [...slots.slice(start), ...slots.slice(0, start)].find((at) => !clash(at, range, taken));
    if (spot) return { spot, range, moved };
  }
  throw new Error("There is no free spot in the world for this level beside the project's other levels. A smaller ground, or fewer levels in one project, makes room.");
}
