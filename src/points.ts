// The numbers behind a level's points: how many a surface gets, how many chunks that is in the
// game, how many of them the editor draws from afar, and where the sun stands. No three.js and no
// VS Code here, so the editor's page, the tests and a later bake share one answer.
import type { Sun, Vec3 } from "./model";

/** The most corners a piece of a mesh may have in the game: its triangles name them by 16-bit numbers. */
export const MOST_CORNERS = 65535;

/** The game keeps a point cloud in chunks of one 512 x 512 texture each: 262,144 points. */
export const CHUNK_POINTS = 262144;
/** Past this many chunks in a level the editor's count turns to its warning colour. */
export const WARN_CHUNKS = 8;
/** The most one object gets: 4 chunks. */
export const MOST_OBJECT_POINTS = 4 * CHUNK_POINTS;

/**
 * How many points a surface of `area` square metres gets at `density` points a square metre,
 * held to one object's most. `capped` says the surface asked for more.
 */
export function pointCount(area: number, density: number): { count: number; capped: boolean } {
  if (!(area > 0) || !(density > 0)) return { count: 0, capped: false };
  const wanted = Math.max(1, Math.round(area * density));
  return { count: Math.min(wanted, MOST_OBJECT_POINTS), capped: wanted > MOST_OBJECT_POINTS };
}

/** How many of the game's chunks `points` points fill. */
export function chunkCount(points: number): number {
  return points > 0 ? Math.ceil(points / CHUNK_POINTS) : 0;
}

const n = (v: number) => v.toLocaleString("en-US");

/** The status strip's words: "41,204 points, 1 chunk of 262,144". `chunks`: when points of several sizes, a chunk each, take more. */
export function countText(points: number, chunks = chunkCount(points)): string {
  return `${n(points)} point${points === 1 ? "" : "s"}, ${chunks} chunk${chunks === 1 ? "" : "s"} of ${n(CHUNK_POINTS)}`;
}

/** A distance in words: "85 m", "1.24 km". */
export function distanceText(metres: number): string {
  if (metres < 1000) return `${Math.round(metres)} m`;
  return `${(metres / 1000).toFixed(metres < 10000 ? 2 : 1)} km`;
}

/** Within this distance of the camera an object is drawn with all its points, metres. */
export const FULL_POINTS_WITHIN = 400;
/** The fewest points a far object is drawn with (or all it has, when it has fewer). */
export const FEWEST_DRAWN = 4000;

/**
 * How many of an object's points the editor draws when the camera is `distance` metres from it
 * (from its surface: `radius` is taken off). All of them near; fewer with distance, never under
 * FEWEST_DRAWN. The points are in random order, so the first so many are an even thinning.
 */
export function drawnPoints(count: number, distance: number, radius = 0): number {
  const d = Math.max(0, distance - radius);
  if (d <= FULL_POINTS_WITHIN) return count;
  const share = (FULL_POINTS_WITHIN / d) ** 1.5;
  return Math.min(count, Math.max(FEWEST_DRAWN, Math.round(count * share)));
}

/** The direction to the sun, a unit vector: azimuth is a compass bearing (0 at +Y, 90 at +X), elevation is up from the horizon. */
export function sunDirection(sun: Pick<Sun, "azimuth" | "elevation">): Vec3 {
  const az = (sun.azimuth * Math.PI) / 180, el = (sun.elevation * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
}

/** The sun's disc, metres across, at `distance`, for `size` degrees across the sky. */
export function sunDiameter(size: number, distance: number): number {
  return 2 * distance * Math.tan((Math.min(size, 170) * Math.PI) / 360);
}

/** A number from a text, the same each time: seeds an object's points by its id. */
export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A seeded source of numbers from 0 up to 1 (mulberry32): the same seed gives the same points. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `#rrggbb` as three numbers from 0 to 1. */
export function rgb(color: string): Vec3 {
  const v = parseInt(color.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
