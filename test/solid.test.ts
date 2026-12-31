import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { decodePicture, encodePng } from "../src/bake/pictures";
import { shapeGlb } from "../src/bake/shape";
import { MOST_SIDE, cellSides, lightMap, lightTurn, solidOf, type Solid } from "../src/bake/solid";
import { readGlb } from "../src/glb";
import { lightOn, sunLight } from "../src/light";
import { newLevel, type Vec3 } from "../src/model";
import { srgbToLinear, type Pixels, type SurfacePart } from "../src/surface";

const close = (a: number, b: number, by: number, what = "") => assert.ok(Math.abs(a - b) <= by, `${what} ${a} and ${b}`);
const sun = { ...newLevel("Any").sun, azimuth: 0, elevation: 30 };
const model = (name: string) => readGlb(new Uint8Array(fs.readFileSync(path.join("test", "fixtures", "models", name))), true);

/** What the game shows at a uv: the four pixels round it, blended, linear. */
function shown(p: Pixels, u: number, v: number): number[] {
  const x = u * p.width - 0.5, y = v * p.height - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const px = (i: number, j: number, a: number) => p.data[(((j + p.height) % p.height) * p.width + ((i + p.width) % p.width)) * 4 + a];
  return [0, 1, 2].map((a) => px(x0, y0, a) * (1 - fx) * (1 - fy) + px(x0 + 1, y0, a) * fx * (1 - fy) + px(x0, y0 + 1, a) * (1 - fx) * fy + px(x0 + 1, y0 + 1, a) * fx * fy);
}
/** Each triangle of a solid: its corners, the way it faces, and its colour at a place in it, the screen's bytes. */
function* faces(s: Solid) {
  for (const shape of s.shapes) {
    for (let t = 0; t < shape.index.length; t += 3) {
      const c = [0, 1, 2].map((k) => shape.index[t + k]), p = c.map((i) => shape.positions.slice(i * 3, i * 3 + 3)), uv = c.map((i) => shape.uvs!.slice(i * 2, i * 2 + 2));
      const e = [1, 2].map((k) => p[k].map((v, a) => v - p[0][a]));
      const n = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]], long = Math.hypot(...n);
      const at = (w: number[]) => shown(s.pictures[shape.picture].pixels, uv.reduce((sum, x, k) => sum + x[0] * w[k], 0), uv.reduce((sum, x, k) => sum + x[1] * w[k], 0));
      yield { p, n: n.map((v) => v / long) as Vec3, at, uv };
    }
  }
}

test("a solid's faces look outwards and wear their colour with the editor's light on it", () => {
  const parts = model("box.glb"), s = solidOf(parts, sun);
  assert.equal(s.triangles, 12);
  assert.equal(s.shapes.length, 1);
  const middle: Vec3 = [0, 0, 1], light = sunLight(sun);
  const base = parts[0].colors!;
  let i = 0;
  for (const f of faces(s)) {
    const m = [0, 1, 2].map((a) => (f.p[0][a] + f.p[1][a] + f.p[2][a]) / 3 - middle[a]);
    assert.ok(m[0] * f.n[0] + m[1] * f.n[1] + m[2] * f.n[2] > 0.5, "a face looks inwards");
    const lit = lightOn(f.n, light), corners = [0, 1, 2].map((k) => parts[0].index![i * 3 + k]);
    // At a corner, and well inside: the mean of its corners, as the screen's numbers.
    const want = corners.map((c) => [0, 1, 2].map((a) => 255 * screen(lit[a] * base[c * 3 + a])));
    const got = f.at([1, 0, 0]), inside = f.at([0.2, 0.3, 0.5]);
    for (let a = 0; a < 3; a++) {
      close(got[a], want[0][a], 1, `face ${i}`);
      close(inside[a], want[0][a] * 0.2 + want[1][a] * 0.3 + want[2][a] * 0.5, 1.5, `face ${i} inside`);
    }
    i++;
  }
  // The sun is in the north: a wall facing it is bright, one facing away is not, and is not black.
  const [north, south, up] = [[0, 1, 0], [0, -1, 0], [0, 0, 1]].map((n) => lightOn(n as Vec3, light)[0]);
  assert.ok(north > up && up > 3 * south && south > 0.05, `${north} ${up} ${south}`);
});
const screen = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055);

test("a turned object has the light on the side that faces the sun in the level", () => {
  assert.deepEqual([0, 7, 8, -20, 352, 353, 359.9].map(lightTurn), [0, 0, 15, 345, 345, 0, 0]);
  const bright = (yaw: number) => {
    let best = { v: -1, n: [0, 0, 0] as Vec3 };
    for (const f of faces(solidOf([{ ...model("box.glb")[0], colors: undefined, base: [1, 1, 1] }], sun, yaw))) {
      const v = f.at([0.3, 0.3, 0.4])[0];
      if (v > best.v) best = { v, n: f.n };
    }
    return best.n;
  };
  // Turned a quarter counter-clockwise, the model's own +X side is the one in the north.
  bright(0).forEach((v, a) => close(v, [0, 1, 0][a], 1e-6));
  bright(90).forEach((v, a) => close(v, [1, 0, 0][a], 1e-6));
});

test("under its points a solid is smaller all round, with no gap at its edges", () => {
  const s = solidOf(model("box.glb"), sun, 0, 0.02);
  const spots = new Set<string>();
  for (const f of faces(s)) for (const p of f.p) spots.add(p.map((v) => v.toFixed(5)).join());
  assert.equal(spots.size, 8, "a corner came apart");
  for (const p of spots) {
    const [x, y, z] = p.split(",").map(Number);
    close(Math.abs(x), 1 - 0.02 / Math.sqrt(3), 1e-4);
    close(Math.abs(y), 1 - 0.02 / Math.sqrt(3), 1e-4);
    close(Math.abs(z - 1), 1 - 0.02 / Math.sqrt(3), 1e-4);
  }
  // A two-sided sheet has no inside, so it stays, and shows on both sides.
  const sheet: SurfacePart = { positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), base: [1, 1, 1], area: 0.5, twoSided: true };
  const two = [...faces(solidOf([sheet], sun, 0, 0.02))];
  assert.deepEqual(two.map((f) => f.n[2]), [1, -1]);
  assert.ok(two.every((f) => f.p.every((p) => p[2] === 0)));
});

test("a model's picture stays, with the light over it", async () => {
  const pixels: Pixels = { width: 8, height: 4, data: new Uint8Array(8 * 4 * 4).fill(200) };
  // Two walls on one picture: the left half faces the sun, the right half away from it.
  const wall = (y: number, u: number): SurfacePart => ({
    positions: Float32Array.from(y > 0 ? [1, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 1] : [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1]),
    uvs: Float32Array.from([u, 1, u + 0.5, 1, u + 0.5, 0, u, 1, u + 0.5, 0, u, 0]), base: [1, 0.5, 1], area: 1, pixels,
  });
  const one = wall(1, 0), two = wall(-1, 0.5);
  const both: SurfacePart = { ...one, positions: Float32Array.from([...one.positions, ...two.positions]), uvs: Float32Array.from([...one.uvs!, ...two.uvs!]) };
  const s = solidOf([both], sun), [p] = s.pictures;
  assert.deepEqual([s.pictures.length, p.exact, p.pixels.width, p.pixels.height, s.triangles], [1, false, 8, 4, 4]);
  const at = (x: number) => [...p.pixels.data.slice(x * 4, x * 4 + 3)], light = sunLight(sun);
  for (const [x, n] of [[1, [0, 1, 0]], [6, [0, -1, 0]]] as const) {
    const lit = lightOn(n as unknown as Vec3, light);
    at(x).forEach((v, a) => close(v, 255 * screen(srgbToLinear(200 / 255) * lit[a] * [1, 0.5, 1][a]), 1.01, `${x}`));
  }
  // The file REDbridge gets has the same pixels.
  assert.deepEqual([...(await decodePicture({ bytes: encodePng(p.pixels), mime: "" })).data], [...p.pixels.data]);
  // A picture that repeats a hundred times over a floor gets one even light, soon.
  const floor = { positions: Float32Array.from([0, 0, 0, 9, 0, 0, 0, 9, 0]), normals: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]) };
  const map = lightMap(floor, Float32Array.from([0, 0, 100, 0, 0, 100]), 16, 16, light), up = lightOn([0, 0, 1], light);
  for (let i = 0; i < map.length; i++) close(map[i], up[i % 3], 1e-5);
});

test("a large solid is cut into pieces the game can keep, and one too large says so", () => {
  const triangles = 30000, positions = new Float32Array(triangles * 9), colors = new Float32Array(triangles * 9);
  for (let t = 0; t < triangles; t++) {
    positions.set([t % 200, Math.floor(t / 200), 0, (t % 200) + 1, Math.floor(t / 200), 0, t % 200, Math.floor(t / 200) + 1, 0], t * 9);
    for (let k = 0; k < 9; k++) colors[t * 9 + k] = ((t * 7 + k * 13) % 97) / 97;
  }
  const s = solidOf([{ positions, colors, base: [1, 1, 1], area: triangles / 2 }], sun);
  assert.deepEqual(s.shapes.map((x) => x.index.length / 3), [21845, 8155]);
  for (const p of s.pictures) assert.ok(p.pixels.width <= MOST_SIDE && p.pixels.height <= MOST_SIDE);
  // The game's 16-bit numbers hold every place on them exactly.
  for (const x of s.shapes) for (const v of x.uvs!) assert.equal((v * 2 * MOST_SIDE) % 1, 0);
  assert.deepEqual([1, 4, 5, 21845].map(cellSides), [[4, 4], [4, 4], [8, 4], [512, 256]]);
  assert.throws(() => solidOf([{ positions: new Float32Array(9 * 2_200_000).map((_, i) => (i * 7) % 5), base: [1, 1, 1], area: 1 }], sun), /too many for a solid/);
});

test("a solid's file keeps its facings and its places on the picture, each triangle once", () => {
  const s = solidOf(model("pyramid.glb"), sun), back = readGlb(shapeGlb(s.shapes), true);
  assert.equal(back.length, s.shapes.length);
  back.forEach((p, i) => {
    assert.equal(p.index!.length, s.shapes[i].index.length);
    p.normals!.forEach((v, k) => close(v, s.shapes[i].normals![k], 1e-5));
    p.positions.forEach((v, k) => close(v, s.shapes[i].positions[k], 1e-3));
  });
});

test("a mirrored and stretched piece still has its outside outside", () => {
  const glb = shapeGlb(solidOf(model("box.glb"), sun).shapes), view = new DataView(glb.buffer), length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length)));
  json.nodes[0].scale = [-2, 1, 3];
  const text = new TextEncoder().encode(JSON.stringify(json)), pad = new Uint8Array(text.length + ((4 - (text.length % 4)) % 4)).fill(32), out = new Uint8Array(20 + pad.length + glb.length - 20 - length);
  pad.set(text);
  out.set(glb.subarray(0, 20));
  out.set(pad, 20);
  out.set(glb.subarray(20 + length), 20 + pad.length);
  const v = new DataView(out.buffer);
  v.setUint32(8, out.length, true);
  v.setUint32(12, pad.length, true);
  const parts = readGlb(out, true);
  let n = 0;
  for (const f of faces(solidOf(parts, sun))) {
    const m = f.p[0].map((_, a) => (f.p[0][a] + f.p[1][a] + f.p[2][a]) / 3 - [0, 0, 1][a]);
    assert.ok(m[0] * f.n[0] + m[1] * f.n[1] + m[2] * f.n[2] > 0.5);
    const own = parts[0].normals!.subarray(parts[0].index![n * 3] * 3, parts[0].index![n * 3] * 3 + 3);
    close(own[0] * f.n[0] + own[1] * f.n[1] + own[2] * f.n[2], 1, 1e-5);
    n++;
  }
  assert.equal(n, 12);
});
