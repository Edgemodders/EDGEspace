// A model as a solid object for the game (docs/design.md, B3): its own triangles, wearing a picture
// that glows by itself. Nothing lights an object in the level's darkness, so the light the editor
// shows it in (src/light.ts) is painted into the picture. Pure.
//
// A piece with a picture of its own keeps it, with the light put over it. One without gets a
// picture made here: a cell of 2 by 2 pixels for each triangle, whose corners stand on the middles
// of three of them, so the game's own blending between pixels gives every place its exact colour.
import type { Vec3 } from "../model";
import { lightOn, sunLight, type SunLight } from "../light";
import type { Sun } from "../model";
import { srgbToLinear, triangleCount, type Pixels, type SurfacePart } from "../surface";
import { MOST_CORNERS, type Shape } from "./shape";

/** With its points on it too, a solid's surface lies this far under theirs, metres: a point is a small card, and the solid would cut through it. */
export const UNDER_POINTS = 0.02;
/** The light on a model is made for its turn to the nearest of these, degrees, so many copies share a few pictures. */
export const LIGHT_STEP = 15;
/** The game keeps a place on a picture as a 16-bit float: exact to half a pixel up to this size. */
export const MOST_SIDE = 1024;
/** REDbridge's importer takes this many pieces a mesh. */
const MOST_PIECES = 99;
const PIECE_TRIANGLES = Math.floor(MOST_CORNERS / 3);

/** A picture to write: its pixels, the screen's bytes, and whether it is made of cells, which must be kept as they are. */
export interface SolidPicture {
  pixels: Pixels;
  exact: boolean;
}
export interface SolidShape extends Shape {
  /** Which of the pictures it wears. */
  picture: number;
}
export interface Solid {
  shapes: SolidShape[];
  pictures: SolidPicture[];
  triangles: number;
}

const byte = (v: number): number => Math.round(255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));

/** The turn whose light an object wears, degrees, 0 to 360. */
export const lightTurn = (yaw: number): number => ((((Math.round(yaw / LIGHT_STEP) * LIGHT_STEP) % 360) + 360) % 360);

/** The sun's light as a model turned `yaw` degrees counter-clockwise sees it. */
function turnedSun(sun: Sun, yaw: number): SunLight {
  const light = sunLight(sun), a = (-yaw * Math.PI) / 180, [x, y, z] = light.to;
  return { ...light, to: [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z] };
}

interface Corners {
  /** x, y, z a corner, three corners a triangle. */
  positions: Float32Array;
  normals: Float32Array;
  /** The part each corner came from, and its number there: for its colour and its place on the picture. */
  source: Uint32Array;
}

/** A part's triangles that have an area, corner by corner, facing outwards, a two-sided one twice. */
function cornersOf(part: SurfacePart): Corners {
  const { positions: p, normals: own, index } = part;
  const positions: number[] = [], normals: number[] = [], source: number[] = [];
  for (let t = 0; t < triangleCount(part); t++) {
    const c = [0, 1, 2].map((k) => (index ? index[t * 3 + k] : t * 3 + k));
    const e = [1, 2].map((k) => [0, 1, 2].map((a) => p[c[k] * 3 + a] - p[c[0] * 3 + a]));
    const flat = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]];
    const long = Math.hypot(...flat);
    if (!(long > 0)) continue;
    for (const side of part.twoSided ? [1, -1] : [1]) {
      for (const k of side > 0 ? [0, 1, 2] : [0, 2, 1]) {
        for (let a = 0; a < 3; a++) {
          positions.push(p[c[k] * 3 + a]);
          normals.push(side * (own ? own[c[k] * 3 + a] : flat[a] / long));
        }
        source.push(c[k]);
      }
    }
  }
  return { positions: Float32Array.from(positions), normals: Float32Array.from(normals), source: Uint32Array.from(source) };
}

/** Moves every corner `by` metres inwards. Corners that stand on one spot stay together, so no gap opens at an edge. */
function sink(all: Corners[], by: number): void {
  const key = (p: Float32Array, i: number) => `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)},${Math.round(p[i + 2] * 1e4)}`;
  const faces = new Map<string, Vec3[]>();
  for (const { positions, normals } of all) {
    for (let i = 0; i < positions.length; i += 3) {
      const k = key(positions, i), n: Vec3 = [normals[i], normals[i + 1], normals[i + 2]], at = faces.get(k);
      if (!at) faces.set(k, [n]);
      // Each way it faces counts once, however many triangles meet there.
      else if (!at.some((m) => m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.99)) at.push(n);
    }
  }
  for (const { positions } of all) {
    for (let i = 0; i < positions.length; i += 3) {
      const at = faces.get(key(positions, i));
      if (!at) continue;
      const sum = [0, 1, 2].map((a) => at.reduce((s, n) => s + n[a], 0)), long = Math.hypot(...sum);
      // Faces that look opposite ways, as a two-sided sheet's do: it has no inside.
      if (long < 0.1) continue;
      for (let a = 0; a < 3; a++) positions[i + a] -= (sum[a] / long) * by;
    }
  }
}

/** Pixels for `cells` cells of 2 by 2: a power of two each way. */
export function cellSides(cells: number): [number, number] {
  let width = 4, height = 4;
  while ((width / 2) * (height / 2) < cells) {
    if (width <= height) width *= 2;
    else height *= 2;
  }
  return [width, height];
}

/** Triangles with a colour at each corner, `colors` linear, as one piece with a picture of its own. */
function cellPiece(positions: Float32Array, normals: Float32Array, colors: Float32Array, picture: number): { shape: SolidShape; picture: SolidPicture } {
  const count = positions.length / 9, bytes = Uint8Array.from(colors, byte);
  // Triangles of the same colours share a cell: a plain box needs six.
  const cells = new Map<string, number>(), cellOf: number[] = [], firstOf: number[] = [];
  // The cell's fourth pixel is what makes the blending even: the two others less the first. The
  // first is the corner that keeps it nearest to what a pixel can hold.
  const past = (t: number, first: number): number => {
    let sum = 0;
    for (let a = 0; a < 3; a++) {
      const v = bytes[t * 9 + ((first + 1) % 3) * 3 + a] + bytes[t * 9 + ((first + 2) % 3) * 3 + a] - bytes[t * 9 + first * 3 + a];
      sum += Math.max(0, v - 255, -v);
    }
    return sum;
  };
  for (let t = 0; t < count; t++) {
    const k = bytes.subarray(t * 9, t * 9 + 9).join();
    if (!cells.has(k)) cells.set(k, cells.size);
    cellOf.push(cells.get(k)!);
    firstOf.push([0, 1, 2].reduce((best, f) => (past(t, f) < past(t, best) ? f : best), 0));
  }
  const [width, height] = cellSides(cells.size), across = width / 2;
  if (width > MOST_SIDE || height > MOST_SIDE) throw new Error("A piece of a solid has too many triangles for its picture");
  const data = new Uint8Array(width * height * 4).fill(255);
  const uvs = new Float32Array(count * 6);
  for (let t = 0; t < count; t++) {
    const cx = (cellOf[t] % across) * 2, cy = Math.floor(cellOf[t] / across) * 2;
    const corner = [0, 1, 2].map((k) => (firstOf[t] + k) % 3);
    corner.forEach((k, i) => uvs.set([(cx + (i === 1 ? 1.5 : 0.5)) / width, (cy + (i === 2 ? 1.5 : 0.5)) / height], t * 6 + k * 2));
    const at = (x: number, y: number) => ((cy + y) * width + cx + x) * 4;
    for (let a = 0; a < 3; a++) {
      const [c0, c1, c2] = corner.map((k) => bytes[t * 9 + k * 3 + a]);
      data[at(0, 0) + a] = c0;
      data[at(1, 0) + a] = c1;
      data[at(0, 1) + a] = c2;
      data[at(1, 1) + a] = Math.min(255, Math.max(0, c1 + c2 - c0));
    }
  }
  return { shape: { positions: [...positions], normals: [...normals], uvs: [...uvs], index: Array.from({ length: count * 3 }, (_, i) => i), oneSided: true, picture }, picture: { pixels: { data, width, height }, exact: true } };
}

/** The power of two nearest to `n`, from 4 to the most a picture may have. */
const evenSide = (n: number): number => Math.min(MOST_SIDE, Math.max(4, 2 ** Math.round(Math.log2(n))));

/** The light over a picture: for each of its pixels the light on the surface that shows it, the mean where several do. */
export function lightMap(corners: Pick<Corners, "positions" | "normals">, uvs: Float32Array, width: number, height: number, sun: SunLight): Float32Array {
  const sums = new Float32Array(width * height * 3), counts = new Float32Array(width * height);
  // A surface over which the picture repeats many times lies on all of it.
  const all: [number, number, number, number] = [0, 0, 0, 0];
  const whole: [number, number, number, number] = [0, 0, 0, 0];
  for (let t = 0; t * 9 < corners.positions.length; t++) {
    const u = [0, 1, 2].map((k) => uvs[t * 6 + k * 2] * width - 0.5), v = [0, 1, 2].map((k) => uvs[t * 6 + k * 2 + 1] * height - 0.5);
    const lit = [0, 1, 2].map((k) => {
      const i = t * 9 + k * 3, n: Vec3 = [corners.normals[i], corners.normals[i + 1], corners.normals[i + 2]], long = Math.hypot(...n) || 1;
      return lightOn(n.map((x) => x / long) as Vec3, sun);
    });
    const p = corners.positions, o = t * 9;
    const e = [3, 6].map((k) => [0, 1, 2].map((a) => p[o + k + a] - p[o + a]));
    const area = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2;
    for (let a = 0; a < 3; a++) all[a] += (area * (lit[0][a] + lit[1][a] + lit[2][a])) / 3;
    all[3] += area;
    const low = [Math.min(...u), Math.min(...v)], high = [Math.max(...u), Math.max(...v)];
    if (high[0] - low[0] > 2 * width || high[1] - low[1] > 2 * height) {
      for (let a = 0; a < 3; a++) whole[a] += (lit[0][a] + lit[1][a] + lit[2][a]) / 3;
      whole[3]++;
      continue;
    }
    const det = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0]);
    if (!det) continue;
    for (let y = Math.ceil(low[1]); y <= high[1]; y++) {
      for (let x = Math.ceil(low[0]); x <= high[0]; x++) {
        const b = ((x - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (y - v[0])) / det, c = ((u[1] - u[0]) * (y - v[0]) - (x - u[0]) * (v[1] - v[0])) / det;
        if (b < 0 || c < 0 || b + c > 1) continue;
        // A picture repeats past its edges.
        const to = (((y % height) + height) % height) * width + (((x % width) + width) % width);
        for (let a = 0; a < 3; a++) sums[to * 3 + a] += lit[0][a] * (1 - b - c) + lit[1][a] * b + lit[2][a] * c;
        counts[to]++;
      }
    }
  }
  const mean = [0, 1, 2].map((a) => (all[3] ? all[a] / all[3] : 1));
  if (whole[3]) {
    for (let i = 0; i < counts.length; i++) {
      for (let a = 0; a < 3; a++) sums[i * 3 + a] += whole[a];
      counts[i] += whole[3];
    }
  }
  // Pixels beside a surface take its light, so no other shows at its edge; those far from any, the mean.
  for (let pass = 0; pass < 4; pass++) {
    const had = counts.slice();
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (had[i]) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = ((y + dy + height) % height) * width + ((x + dx + width) % width);
          if (!had[j]) continue;
          for (let a = 0; a < 3; a++) sums[i * 3 + a] += sums[j * 3 + a] / had[j];
          counts[i]++;
        }
      }
    }
  }
  for (let i = 0; i < counts.length; i++) for (let a = 0; a < 3; a++) sums[i * 3 + a] = counts[i] ? sums[i * 3 + a] / counts[i] : mean[a];
  return sums;
}

/** A picture's colour at a place on it, 0 to 1 each way, blended between its pixels; linear. */
function colorAt(picture: Pixels, u: number, v: number, out: number[]): void {
  const x = u * picture.width - 0.5, y = v * picture.height - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  out[0] = out[1] = out[2] = 0;
  for (const [dx, dy, w] of [[0, 0, (1 - fx) * (1 - fy)], [1, 0, fx * (1 - fy)], [0, 1, (1 - fx) * fy], [1, 1, fx * fy]]) {
    if (!w) continue;
    const at = ((((y0 + dy) % picture.height) + picture.height) % picture.height) * picture.width + ((((x0 + dx) % picture.width) + picture.width) % picture.width);
    for (let a = 0; a < 3; a++) out[a] += w * LINEAR[picture.data[at * 4 + a]];
  }
}
const LINEAR = Array.from({ length: 256 }, (_, i) => srgbToLinear(i / 255));

/** A part's picture with its base colour and the light on it. */
function litPicture(part: SurfacePart, corners: Corners, uvs: Float32Array, sun: SunLight): Pixels {
  const from = part.pixels!, width = evenSide(from.width), height = evenSide(from.height);
  const light = lightMap(corners, uvs, width, height, sun), data = new Uint8Array(width * height * 4).fill(255), c = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      colorAt(from, (x + 0.5) / width, (y + 0.5) / height, c);
      const i = y * width + x;
      for (let a = 0; a < 3; a++) data[i * 4 + a] = byte(c[a] * part.base[a] * light[i * 3 + a]);
    }
  }
  return { data, width, height };
}

/**
 * A model as a solid, in its own space and at its own size. `yaw` is the turn its light is made
 * for, and `under` how far its surface is moved inwards, in the model's own metres.
 */
export function solidOf(parts: SurfacePart[], sun: Sun, yaw = 0, under = 0): Solid {
  const light = turnedSun(sun, yaw), all = parts.map(cornersOf);
  const triangles = all.reduce((sum, c) => sum + c.source.length / 3, 0);
  if (triangles > (MOST_PIECES - parts.length) * PIECE_TRIANGLES) throw new Error(`it has ${triangles.toLocaleString("en-US")} triangles, too many for a solid; show it as points, or make it simpler`);
  if (under) sink(all, under);
  const shapes: SolidShape[] = [], pictures: SolidPicture[] = [];
  // The parts without a picture go together, whatever materials they had.
  const plain: { corners: Corners; colors: Float32Array }[] = [];
  parts.forEach((part, i) => {
    const corners = all[i], n = corners.source.length;
    if (!n) return;
    if (!part.colors && part.pixels && part.uvs) {
      const uvs = new Float32Array(n * 2);
      corners.source.forEach((s, k) => uvs.set([part.uvs![s * 2], part.uvs![s * 2 + 1]], k * 2));
      const picture = pictures.push({ pixels: litPicture(part, corners, uvs, light), exact: false }) - 1;
      for (let at = 0; at < n; at += PIECE_TRIANGLES * 3) {
        const to = Math.min(n, at + PIECE_TRIANGLES * 3);
        shapes.push({ positions: [...corners.positions.subarray(at * 3, to * 3)], normals: [...corners.normals.subarray(at * 3, to * 3)], uvs: [...uvs.subarray(at * 2, to * 2)], index: Array.from({ length: to - at }, (_, k) => k), oneSided: true, picture });
      }
      return;
    }
    const colors = new Float32Array(n * 3);
    corners.source.forEach((s, k) => {
      const lit = lightOn([corners.normals[k * 3], corners.normals[k * 3 + 1], corners.normals[k * 3 + 2]], light);
      for (let a = 0; a < 3; a++) colors[k * 3 + a] = lit[a] * (part.colors ? part.colors[s * 3 + a] : part.base[a]);
    });
    plain.push({ corners, colors });
  });
  const whole = plain.reduce((sum, p) => sum + p.colors.length, 0);
  const positions = new Float32Array(whole), normals = new Float32Array(whole), colors = new Float32Array(whole);
  let put = 0;
  for (const p of plain) {
    positions.set(p.corners.positions, put);
    normals.set(p.corners.normals, put);
    colors.set(p.colors, put);
    put += p.colors.length;
  }
  for (let at = 0; at < whole; at += PIECE_TRIANGLES * 9) {
    const to = Math.min(whole, at + PIECE_TRIANGLES * 9);
    const made = cellPiece(positions.subarray(at, to), normals.subarray(at, to), colors.subarray(at, to), pictures.length);
    pictures.push(made.picture);
    shapes.push(made.shape);
  }
  return { shapes, pictures, triangles };
}
