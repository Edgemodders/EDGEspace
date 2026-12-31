// Turning a model's surface into points: so many for each square metre, spread evenly by area, each
// with a colour from the model's vertex colours, else its picture or base colour, else the colour
// the object gives. No three.js, no page and no VS Code here: the editor draws the points this
// makes, and the bake writes the same ones for the game (docs/design.md, "The bake").
import type { Vec3 } from "./model";
import { seeded } from "./points";

/** A picture's pixels, RGBA, 4 bytes each, rows from the top. */
export interface Pixels {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

/** A picture as the model file holds it (PNG, JPEG or another), not decoded. */
export interface PictureFile {
  bytes: Uint8Array;
  mime: string;
}

/** One piece of a model with one material: triangles in the model's own space, metres, Z up. */
export interface SurfacePart {
  /** Three numbers a corner. */
  positions: Float32Array;
  /** Three corners a triangle; left out when the corners stand in that order already. */
  index?: Uint32Array;
  /** Vertex colours, linear, three numbers a corner. */
  colors?: Float32Array;
  /** Which way each corner faces, three numbers, 1 long: only when they were asked for and the model has them. */
  normals?: Float32Array;
  /** Seen from behind too. */
  twoSided?: boolean;
  /** Where on the picture each corner is, two numbers, from the picture's top left. */
  uvs?: Float32Array;
  /** The material's base colour, linear. Plain white is a material that names none. */
  base: Vec3;
  picture?: PictureFile;
  /** The picture's pixels, once `loadPictures` has read them; null when it could not. */
  pixels?: Pixels | null;
  /** Square metres. */
  area: number;
  /** The area up to and with each triangle: made on first use. */
  sums?: Float64Array;
}

/** A picture larger than this, either way, is made smaller before its colours are read. */
export const MOST_PICTURE = 1024;

// Colours are kept linear, as a model's vertex colours and base colours are, and as the game's
// colour texture is. A picture's bytes and a `#rrggbb` are the screen's.
export const srgbToLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

export function triangleCount(part: Pick<SurfacePart, "positions" | "index">): number {
  return Math.floor((part.index ? part.index.length : part.positions.length / 3) / 3);
}

/** The area up to and with each triangle, square metres. */
export function areaSums(part: Pick<SurfacePart, "positions" | "index">): Float64Array {
  const { positions: p, index } = part;
  const sums = new Float64Array(triangleCount(part));
  let sum = 0;
  for (let t = 0; t < sums.length; t++) {
    const a = 3 * (index ? index[t * 3] : t * 3), b = 3 * (index ? index[t * 3 + 1] : t * 3 + 1), c = 3 * (index ? index[t * 3 + 2] : t * 3 + 2);
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    if (area > 0) sum += area;
    sums[t] = sum;
  }
  return sums;
}

/** The first triangle whose sum is past `at`: a triangle without area is never the answer. */
export function triangleAt(sums: Float64Array, at: number): number {
  let lo = 0, hi = sums.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sums[mid] > at) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

/** Makes a picture smaller by a whole number, each new pixel the mean of the ones it covers. */
export function shrink(picture: Pixels, most = MOST_PICTURE): Pixels {
  const by = Math.ceil(Math.max(picture.width, picture.height) / most);
  if (by <= 1) return picture;
  const width = Math.ceil(picture.width / by), height = Math.ceil(picture.height / by);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const y1 = Math.min(picture.height, (y + 1) * by);
    for (let x = 0; x < width; x++) {
      const x1 = Math.min(picture.width, (x + 1) * by);
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let sy = y * by; sy < y1; sy++) {
        for (let sx = x * by; sx < x1; sx++) {
          const at = (sy * picture.width + sx) * 4;
          r += picture.data[at];
          g += picture.data[at + 1];
          b += picture.data[at + 2];
          a += picture.data[at + 3];
          n++;
        }
      }
      const o = (y * width + x) * 4;
      data[o] = Math.round(r / n);
      data[o + 1] = Math.round(g / n);
      data[o + 2] = Math.round(b / n);
      data[o + 3] = Math.round(a / n);
    }
  }
  return { data, width, height };
}

/**
 * Reads the pictures the parts take their colours from, each file once. `decode` is the page's
 * canvas or the bake's own decoders. Answers what could not be read, a line each; those parts use
 * their base colour.
 */
export async function loadPictures(parts: SurfacePart[], decode: (file: PictureFile) => Promise<Pixels>): Promise<string[]> {
  const read = new Map<PictureFile, Pixels | null>();
  const problems: string[] = [];
  for (const part of parts) {
    // Vertex colours come first, so a picture under them is never looked at.
    if (!part.picture || !part.uvs || part.colors || part.pixels !== undefined) continue;
    let pixels = read.get(part.picture);
    if (pixels === undefined) {
      try {
        pixels = shrink(await decode(part.picture));
      } catch (err) {
        pixels = null;
        problems.push(`A picture in the model (${part.picture.mime || "of no named kind"}) could not be read: ${(err as Error)?.message ?? err}`);
      }
      read.set(part.picture, pixels);
    }
    part.pixels = pixels;
  }
  return problems;
}

/** A round of the point maker makes about this many points. */
const ROUND = 4096;

/**
 * Fills `positions` and `colors` (three numbers a point) with `count` points over the parts'
 * surfaces, most to the largest. Call `round` until it answers false: the page rests between
 * rounds, so a structure of a million points does not freeze the editor. The same parts, count
 * and seed give the same points.
 */
export class PointMaker {
  /** How many points are made so far. */
  done = 0;
  private readonly random: () => number;
  private readonly shares: number[] = [];
  private readonly left: number[];
  private readonly total: number;
  private readonly own: Vec3;

  constructor(
    private readonly parts: SurfacePart[],
    private readonly count: number,
    seed: number,
    own: Vec3,
    private readonly positions: Float32Array,
    private readonly colors: Float32Array,
  ) {
    this.random = seeded(seed);
    this.own = [srgbToLinear(own[0]), srgbToLinear(own[1]), srgbToLinear(own[2])];
    this.total = parts.reduce((sum, p) => sum + p.area, 0);
    // Each part's share by its area; the last that has any takes what rounding left.
    const last = parts.reduce((found, p, i) => (p.area > 0 ? i : found), -1);
    let given = 0;
    parts.forEach((p, i) => {
      const n = !(this.total > 0) ? 0 : i === last ? count - given : Math.min(count - given, Math.round((count * p.area) / this.total));
      this.shares.push(n);
      given += n;
    });
    this.left = this.shares.slice();
  }

  /**
   * One slice from each part. The parts take turns so the points come in an even mix: the first so
   * many of them are a fair thinning of the whole (points.ts, drawnPoints), and so is each of the
   * game's chunks. Answers whether there is more to do.
   */
  round(): boolean {
    if (!(this.total > 0)) return false;
    for (let i = 0; i < this.parts.length && this.done < this.count; i++) {
      if (!this.left[i]) continue;
      const n = Math.min(this.left[i], Math.max(1, Math.round((ROUND * this.shares[i]) / this.count)));
      this.sample(this.parts[i], n);
      this.left[i] -= n;
    }
    return this.done < this.count;
  }

  private sample(part: SurfacePart, n: number): void {
    const { positions: p, index, colors: vertex, uvs, pixels } = part;
    const sums = (part.sums ??= areaSums(part));
    const whole = sums[sums.length - 1];
    const picture = !vertex && uvs ? pixels : null;
    // A base colour of plain white is a material that names none: the object's own colour then.
    const flat = part.base.every((v) => v > 0.999) ? this.own : part.base;
    for (let k = 0; k < n; k++) {
      const t = triangleAt(sums, this.random() * whole);
      let u = this.random(), v = this.random();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const w = 1 - u - v;
      const a = index ? index[t * 3] : t * 3, b = index ? index[t * 3 + 1] : t * 3 + 1, c = index ? index[t * 3 + 2] : t * 3 + 2;
      const o = this.done * 3;
      for (let j = 0; j < 3; j++) this.positions[o + j] = p[a * 3 + j] * u + p[b * 3 + j] * v + p[c * 3 + j] * w;
      if (vertex) {
        for (let j = 0; j < 3; j++) this.colors[o + j] = vertex[a * 3 + j] * u + vertex[b * 3 + j] * v + vertex[c * 3 + j] * w;
      } else if (picture && uvs) {
        const s = uvs[a * 2] * u + uvs[b * 2] * v + uvs[c * 2] * w, r = uvs[a * 2 + 1] * u + uvs[b * 2 + 1] * v + uvs[c * 2 + 1] * w;
        // A picture repeats past its edges.
        const px = Math.min(picture.width - 1, Math.floor((s - Math.floor(s)) * picture.width));
        const py = Math.min(picture.height - 1, Math.floor((r - Math.floor(r)) * picture.height));
        const at = (py * picture.width + px) * 4;
        for (let j = 0; j < 3; j++) this.colors[o + j] = srgbToLinear(picture.data[at + j] / 255) * part.base[j];
      } else {
        for (let j = 0; j < 3; j++) this.colors[o + j] = flat[j];
      }
      this.done++;
    }
  }
}
