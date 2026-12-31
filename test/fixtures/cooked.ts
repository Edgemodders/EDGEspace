// Reads a solid shape as the game keeps it (src/bake/collider.ts makes them), and says what is wrong
// with it. Written apart from the maker, and first tried on shapes of the game's own: all 79 that
// were read followed every rule here (2026-12-31). tools/bake/check-walkable.mjs runs it on some of
// them again.
export interface Cooked {
  corners: number[][];
  triangles: number[][];
  /** Bits 3 to 5 of each: the edges that stick out. */
  edges: number[];
  ends: number;
  deep: number;
}

export function readCooked(bytes: Uint8Array): Cooked {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n));
  const wrong = (why: string): never => {
    throw new Error(`Not a shape the game knows: ${why}`);
  };
  let at = 8;
  const u32 = () => v.getUint32((at += 4) - 4, true), f32 = () => v.getFloat32((at += 4) - 4, true), three = () => [f32(), f32(), f32()];
  if (text(0, 8) !== "NXS\x01MESH" || u32() !== 15 || u32() !== 1) wrong("its head");
  const flags = u32(), points = u32(), count = u32();
  if (flags !== 4 && flags !== 8) wrong(`flags ${flags}`);
  const corners = Array.from({ length: points }, three);
  const number = () => (flags === 4 ? v.getUint8(at++) : v.getUint16((at += 2) - 2, true));
  const triangles = Array.from({ length: count }, () => [number(), number(), number()]);
  if (triangles.flat().some((i) => i >= points)) wrong("a corner that is not there");
  if (text(at, 4) !== "BV4 ") wrong("no tree");
  at += 4;
  if (u32() !== 2) wrong("the tree's version");
  const middle = three(), reach = f32(), first = u32(), low = three(), high = three(), nodes = u32(), tree = at;
  at += nodes * 16;
  const slack = f32(), min = three(), max = three(), extra = u32(), edges = [...bytes.subarray(at, at + extra)];
  at += extra;
  if (at !== bytes.length) wrong(`${bytes.length - at} bytes left over`);
  if (extra !== count || edges.some((e) => e & ~56)) wrong("its edges");

  const real = [0, 1, 2].map((a) => [Math.min(...corners.map((c) => c[a])), Math.max(...corners.map((c) => c[a]))]), size = Math.hypot(...real.map(([a, b]) => b - a));
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * size + 1e-6;
  if (!real.every(([a, b], i) => near(a, min[i]) && near(b, max[i]) && near((a + b) / 2, middle[i])) || !near(size / 2, reach)) wrong("its box");
  if (Math.abs(slack / (Math.max(...min.map(Math.abs), ...max.map(Math.abs)) * 2 ** -22) - 1) > 1e-3) wrong("its slack");

  // The tree: every triangle inside every box over it, and at one end only.
  const seen = new Array<number>(count).fill(0), used = new Set<number>();
  let ends = 0, deep = 0;
  const group = (n: number, boxes: number, depth: number): number[] => {
    if (n % 4 || (n + 4) * 16 > nodes * 16 || used.has(n)) wrong(`group ${n}`);
    used.add(n);
    deep = Math.max(deep, depth);
    const all: number[] = [];
    for (let i = 0; i < 4; i++) {
      const data = v.getUint32(tree + n * 16 + 48 + i * 4, true), box = [0, 1, 2].map((a) => [0, 2].map((o) => v.getInt16(tree + n * 16 + a * 16 + i * 4 + o, true)));
      if (i >= boxes) {
        if (data !== 0xffffffff || box.flat().some(Boolean)) wrong("an empty place that is not empty");
        continue;
      }
      let mine: number[];
      if (data & 1) {
        ends++;
        const has = (data >>> 1) & 15, from = data >>> 5;
        if (!has || has > 4 || from + has > count) wrong(`an end of ${has} from ${from}`);
        mine = Array.from({ length: has }, (_, k) => from + k);
        for (const t of mine) seen[t]++;
      } else mine = group(data >>> 11, ((data >>> 1) & 3) + 2, depth + 1);
      for (const t of mine) for (const c of triangles[t]) for (let a = 0; a < 3; a++) if (corners[c][a] < Math.fround(box[a][0] * low[a]) || corners[c][a] > Math.fround(box[a][1] * high[a])) wrong(`triangle ${t} is outside its box`);
      all.push(...mine);
    }
    return all;
  };
  group(0, ((first >>> 1) & 3) + 2, 1);
  if (seen.some((n) => n !== 1)) wrong("a triangle that is not in the tree once");
  if (used.size * 4 !== nodes) wrong("groups nothing names");
  return { corners, triangles, edges, ends, deep };
}
