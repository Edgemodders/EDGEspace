// A model's own surface as something solid: the triangles the game's physics meets, so V stands on
// a ramp or a stair as it is shaped (docs/design.md, B4). The game keeps such a shape ready made for
// its physics engine, PhysX: the triangles, and a tree of boxes over them that finds the few near V.
// The layout was worked out from the game's own files (its ramps and stairs); this is our own maker
// of it. Pure.
import type { Vec3 } from "../model";
import { triangleCount, type SurfacePart } from "../surface";

/** Corners nearer than this are one, metres. */
const WELD = 0.001;
/** The most corners a shape has: all that its 16-bit numbers can name, as in the game's own. */
export const MOST_CORNERS = 65535;
/** What the engine leaves around each box, metres. */
const AIR = 0.0002;
/** Triangles in one box at the tree's ends. */
const LEAF = 4;
/** Two triangles that meet at less than this are one flat face: nothing catches on the edge between them (5 degrees). */
const FLAT = Math.cos((5 * Math.PI) / 180);

/** Triangles, three numbers each, whose corners are shared. */
export interface Form {
  corners: Float32Array;
  index: Uint32Array;
  /** How far a corner may have moved, metres. */
  off: number;
}

/** One size of cell: every corner in a cell becomes the mean of them. Nothing when that leaves more than `most`. */
function welded(parts: SurfacePart[], scale: number, cell: number, most: number): Form | undefined {
  const cells = new Map<string, number>(), sums: number[] = [], counts: number[] = [], index: number[] = [], seen = new Set<string>();
  const cornerOf = (p: Float32Array, i: number): number => {
    const at = [p[i * 3] * scale, p[i * 3 + 1] * scale, p[i * 3 + 2] * scale], key = at.map((v) => Math.round(v / cell)).join();
    let n = cells.get(key);
    if (n === undefined) {
      cells.set(key, (n = counts.length));
      counts.push(0);
      sums.push(0, 0, 0);
    }
    counts[n]++;
    for (let a = 0; a < 3; a++) sums[n * 3 + a] += at[a];
    return n;
  };
  for (const part of parts) {
    for (let t = 0; t < triangleCount(part); t++) {
      const c = [0, 1, 2].map((k) => cornerOf(part.positions, part.index ? part.index[t * 3 + k] : t * 3 + k));
      if (counts.length > most) return undefined;
      if (c[0] === c[1] || c[1] === c[2] || c[2] === c[0]) continue;
      for (const [x, y, z] of part.twoSided ? [c, [c[0], c[2], c[1]]] : [c]) {
        // The same triangle twice, turned or not, is one.
        const least = Math.min(x, y, z), key = least === x ? `${x},${y},${z}` : least === y ? `${y},${z},${x}` : `${z},${x},${y}`;
        if (seen.has(key)) continue;
        seen.add(key);
        index.push(x, y, z);
      }
    }
  }
  const corners = Float32Array.from(sums, (v, i) => v / counts[Math.floor(i / 3)]);
  // Corners in a line have no area, so no side to stand on.
  const kept: number[] = [];
  for (let t = 0; t < index.length; t += 3) if (Math.hypot(...normalOf(corners, index, t)) > 0) kept.push(index[t], index[t + 1], index[t + 2]);
  const used = new Map<number, number>();
  for (const i of kept) if (!used.has(i)) used.set(i, used.size);
  const tight = new Float32Array(used.size * 3);
  for (const [from, to] of used) tight.set(corners.subarray(from * 3, from * 3 + 3), to * 3);
  return { corners: tight, index: Uint32Array.from(kept, (i) => used.get(i)!), off: cell > WELD ? cell : 0 };
}

/** Across a triangle, as long as twice its area. */
function normalOf(corners: Float32Array, index: ArrayLike<number>, at: number): Vec3 {
  const [a, b, c] = [0, 1, 2].map((k) => index[at + k] * 3);
  const u = [0, 1, 2].map((k) => corners[b + k] - corners[a + k]), v = [0, 1, 2].map((k) => corners[c + k] - corners[a + k]);
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}

/**
 * A model's surface at its size in the level, for the physics. One with more corners than a shape
 * may have is made simpler: its corners go together in ever larger cells until they fit. Nothing
 * when it has no surface to stand on.
 */
export function formOf(parts: SurfacePart[], scale: number, most = MOST_CORNERS): Form | undefined {
  for (let cell = WELD; ; cell *= 2) {
    const form = welded(parts, scale, cell, most);
    if (form) return form.index.length >= 6 ? form : undefined;
  }
}

/** Whether a place is inside a closed form: a line straight up from it leaves through the surface an odd number of times. */
export function isInside(form: Form, [x, y, z]: Vec3): boolean {
  let crossed = 0;
  const { corners: p, index } = form;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index[t + k] * 3);
    // Seen from above, by the edges it is left of: so a place right under an edge is under one of its two triangles only.
    const left = (i: number, j: number) => p[i + 1] > y !== p[j + 1] > y && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i];
    if ((left(a, b) !== left(b, c)) === left(c, a)) continue;
    const side = (i: number, j: number) => (p[j] - p[i]) * (y - p[i + 1]) - (p[j + 1] - p[i + 1]) * (x - p[i]);
    const s = [side(b, c), side(c, a), side(a, b)], whole = s[0] + s[1] + s[2];
    if (!whole) continue;
    if ((s[0] * p[a + 2] + s[1] * p[b + 2] + s[2] * p[c + 2]) / whole > z) crossed++;
  }
  return crossed % 2 === 1;
}

/** Bits 3 to 5 of a triangle: which of its edges stick out. V slides over the others, those inside a flat face or in a hollow. */
function edgesOf(form: Form): Uint8Array {
  const { corners, index } = form, count = index.length / 3, out = new Uint8Array(count);
  const unit = Array.from({ length: count }, (_, t) => {
    const n = normalOf(corners, index, t * 3), long = Math.hypot(...n);
    return n.map((v) => v / long);
  });
  const at = new Map<number, number[]>(), name = (t: number, k: number): number => {
    const a = index[t * 3 + k], b = index[t * 3 + ((k + 1) % 3)];
    return Math.min(a, b) * 65536 + Math.max(a, b);
  };
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const list = at.get(name(t, k));
      if (list) list.push(t * 3 + k);
      else at.set(name(t, k), [t * 3 + k]);
    }
  }
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const others = at.get(name(t, k))!.filter((e) => e !== t * 3 + k);
      let sharp = true;
      if (others.length === 1) {
        const o = Math.floor(others[0] / 3), far = index[o * 3 + ((others[0] - o * 3 + 2) % 3)] * 3, here = index[t * 3] * 3, n = unit[t];
        const over = n.reduce((sum, v, a) => sum + v * (corners[far + a] - corners[here + a]), 0);
        sharp = n.reduce((sum, v, a) => sum + v * unit[o][a], 0) < FLAT && over < 0;
      }
      if (sharp) out[t] |= 8 << k;
    }
  }
  return out;
}

interface Box {
  min: number[];
  max: number[];
  /** The triangles in it, from the order's `from` to before `to`. */
  from: number;
  to: number;
  /** The group of its own boxes; none at an end. */
  group?: number;
}

/** The tree: groups of two to four boxes, and the order its ends name the triangles in. */
function treeOf(form: Form): { groups: Box[][]; order: Uint32Array } {
  const { corners, index } = form, count = index.length / 3, order = Uint32Array.from({ length: count }, (_, i) => i);
  const middle = Float32Array.from({ length: count * 3 }, (_, i) => {
    const t = Math.floor(i / 3) * 3, a = i % 3;
    return (corners[index[t] * 3 + a] + corners[index[t + 1] * 3 + a] + corners[index[t + 2] * 3 + a]) / 3;
  });
  const boxOf = (from: number, to: number): Box => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++) {
      for (let k = 0; k < 3; k++) {
        for (let a = 0; a < 3; a++) {
          const v = corners[index[order[i] * 3 + k] * 3 + a];
          if (v < min[a]) min[a] = v;
          if (v > max[a]) max[a] = v;
        }
      }
    }
    return { min: min.map((v) => v - AIR), max: max.map((v) => v + AIR), from, to };
  };
  /** Two halves, along the way its triangles spread the most; full ends where it can. */
  const halves = ({ from, to }: Box): [Box, Box] => {
    const spread = [0, 1, 2].map((a) => {
      let low = Infinity, high = -Infinity;
      for (let i = from; i < to; i++) {
        low = Math.min(low, middle[order[i] * 3 + a]);
        high = Math.max(high, middle[order[i] * 3 + a]);
      }
      return high - low;
    });
    const a = spread.indexOf(Math.max(...spread)), n = to - from;
    order.subarray(from, to).sort((i, j) => middle[i * 3 + a] - middle[j * 3 + a] || i - j);
    const at = from + (n > LEAF ? Math.ceil(n / 2 / LEAF) * LEAF : Math.ceil(n / 2));
    return [boxOf(from, at), boxOf(at, to)];
  };
  const groups: Box[][] = [];
  const divide = (whole: Box): number => {
    const large = (b: Box) => b.to - b.from > LEAF;
    const boxes = halves(whole).flatMap((b) => (large(b) ? halves(b) : [b])), n = groups.push(boxes) - 1;
    for (const b of boxes) if (large(b)) b.group = divide(b);
    return n;
  };
  divide(boxOf(0, count));
  return { groups, order };
}

/** Bytes, one number after the other, lowest byte first. */
class Bytes {
  private view = new DataView(new ArrayBuffer(1024));
  private at = 0;
  private room(n: number): number {
    if (this.at + n > this.view.byteLength) {
      const more = new Uint8Array(Math.max(this.at + n, this.view.byteLength * 2));
      more.set(new Uint8Array(this.view.buffer));
      this.view = new DataView(more.buffer);
    }
    return (this.at += n) - n;
  }
  text(s: string): void {
    for (const c of s) this.u8(c.charCodeAt(0));
  }
  u8(v: number): void {
    const at = this.room(1);
    this.view.setUint8(at, v);
  }
  u16(v: number): void {
    const at = this.room(2);
    this.view.setUint16(at, v, true);
  }
  i16(v: number): void {
    const at = this.room(2);
    this.view.setInt16(at, v, true);
  }
  u32(v: number): void {
    const at = this.room(4);
    this.view.setUint32(at, v, true);
  }
  f32(...list: number[]): void {
    for (const v of list) {
      const at = this.room(4);
      this.view.setFloat32(at, v, true);
    }
  }
  end(): Uint8Array {
    return new Uint8Array(this.view.buffer.slice(0, this.at));
  }
}

/** The form as the game keeps it for its physics. */
export function cookedForm(form: Form): Uint8Array {
  const { corners, index } = form, count = index.length / 3, points = corners.length / 3;
  if (points > MOST_CORNERS || count < 2) throw new Error(`A shape of ${points} corners and ${count} triangles cannot be solid`);
  const { groups, order } = treeOf(form), edges = edgesOf(form), small = points <= 256;
  const out = new Bytes();
  out.text("NXS\x01MESH");
  out.u32(15);
  // The kind of tree, and how wide the corners' numbers are.
  out.u32(1);
  out.u32(small ? 4 : 8);
  out.u32(points);
  out.u32(count);
  for (const v of corners) out.f32(v);
  for (const t of order) for (let k = 0; k < 3; k++) small ? out.u8(index[t * 3 + k]) : out.u16(index[t * 3 + k]);

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  corners.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3], v);
    max[i % 3] = Math.max(max[i % 3], v);
  });
  const half = min.map((v, a) => (max[a] - v) / 2);
  out.text("BV4 ");
  out.u32(2);
  out.f32(...min.map((v, a) => v + half[a]), Math.hypot(...half));
  out.u32((groups[0].length - 2) << 1);
  // A box's sides are whole numbers of these steps, so the largest is what 16 bits hold.
  const step = (side: "min" | "max") => [0, 1, 2].map((a) => Math.fround(((groups.reduce((most, g) => g.reduce((m, b) => Math.max(m, Math.abs(b[side][a])), most), 0) || AIR) / 32767) * (1 + 2 ** -20)));
  const low = step("min"), high = step("max");
  out.f32(...low, ...high);
  out.u32(groups.length * 4);
  for (const g of groups) {
    for (let a = 0; a < 3; a++) {
      for (let i = 0; i < 4; i++) {
        out.i16(g[i] ? Math.floor(g[i].min[a] / low[a]) : 0);
        out.i16(g[i] ? Math.ceil(g[i].max[a] / high[a]) : 0);
      }
    }
    for (let i = 0; i < 4; i++) {
      const b = g[i];
      // An end: which triangles. Else its group, and how many boxes that has. An empty place: all ones.
      out.u32(!b ? 0xffffffff : b.group === undefined ? ((((b.from << 4) | (b.to - b.from)) << 1) | 1) >>> 0 : (((b.group * 4) << 11) | ((groups[b.group].length - 2) << 1)) >>> 0);
    }
  }
  out.f32(Math.max(...min.map(Math.abs), ...max.map(Math.abs)) * 2 ** -22);
  out.f32(...min, ...max);
  out.u32(count);
  for (const t of order) out.u8(edges[t]);
  return out.end();
}
