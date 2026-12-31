import { test } from "node:test";
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { cookedForm, formOf, isInside } from "../src/bake/collider";
import { readGlb } from "../src/glb";
import type { SurfacePart } from "../src/surface";
import { readCooked } from "./fixtures/cooked";

const model = (name: string) => readGlb(new Uint8Array(fs.readFileSync(path.join("test", "fixtures", "models", name))), true);
const part = (positions: number[], index?: number[], twoSided = false): SurfacePart => ({ positions: Float32Array.from(positions), index: index && Uint32Array.from(index), base: [1, 1, 1], area: 1, twoSided }) as unknown as SurfacePart;
/** Six times the room inside: more than 0 when the triangles face outwards. */
const room = (c: ReturnType<typeof readCooked>) => c.triangles.reduce((sum, t) => {
  const [a, b, d] = t.map((i) => c.corners[i]);
  return sum + a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) + a[2] * (b[0] * d[1] - b[1] * d[0]);
}, 0);

test("every test model is a shape the game knows, at its size, facing outwards", () => {
  for (const [name, corners, triangles] of [["box.glb", 8, 12], ["pyramid.glb", 5, 6], ["ring.glb", 384, 768], ["crate.glb", 8, 12], ["ramp.glb", 6, 8], ["stairs.glb", 152, 300]] as const) {
    const one = readCooked(cookedForm(formOf(model(name), 1)!)), three = readCooked(cookedForm(formOf(model(name), 3)!));
    assert.deepEqual([one.corners.length, one.triangles.length], [corners, triangles], name);
    assert.ok(room(one) > 0, name);
    assert.ok(Math.abs(room(three) / room(one) - 27) < 0.01, name);
  }
});

test("only edges that stick out stop V: not those inside a flat side, nor in a hollow", () => {
  // A box: each side's own diagonal is flat.
  const box = readCooked(cookedForm(formOf(model("box.glb"), 1)!));
  for (const e of box.edges) assert.equal([8, 16, 32].filter((b) => e & b).length, 2);
  // Two floors that meet in a valley, then on a ridge.
  const bent = (z: number) => readCooked(cookedForm(formOf([part([0, 0, z, 0, 5, z, -5, 0, 0, 5, 0, 0], [0, 1, 2, 1, 0, 3])], 1)!));
  const inner = (c: ReturnType<typeof readCooked>) => c.triangles.flatMap((t, i) => [0, 1, 2].filter((k) => c.corners[t[k]][0] === 0 && c.corners[t[(k + 1) % 3]][0] === 0).map((k) => Boolean(c.edges[i] & (8 << k))));
  assert.deepEqual(inner(bent(-1)), [false, false]);
  assert.deepEqual(inner(bent(1)), [true, true]);
});

test("a sheet seen from both sides holds V from both; one-sided, from its front", () => {
  const sheet = [0, 0, 0, 4, 0, 0, 4, 4, 0, 0, 4, 0];
  assert.equal(formOf([part(sheet, [0, 1, 2, 0, 2, 3])], 1)!.index.length, 6);
  const both = readCooked(cookedForm(formOf([part(sheet, [0, 1, 2, 0, 2, 3], true)], 1)!));
  assert.equal(both.triangles.length, 4);
  assert.equal(room(both), 0);
});

test("what has no surface holds nothing, and what has too many corners gets a simpler shape", () => {
  assert.equal(formOf([part([0, 0, 0, 1, 0, 0, 2, 0, 0])], 1), undefined);
  assert.equal(formOf([part([0, 0, 0, 1, 0, 0, 0, 1, 0])], 1), undefined);
  assert.equal(formOf([], 1), undefined);
  const whole = formOf(model("ring.glb"), 4)!, less = formOf(model("ring.glb"), 4, 100)!;
  assert.equal(whole.off, 0);
  assert.ok(less.corners.length / 3 <= 100 && less.off > 0 && less.off < 2.5, `${less.corners.length / 3} corners, ${less.off} m`);
  readCooked(cookedForm(less));
});

test("a wide landscape: 16-bit numbers, and a tree that stays shallow", () => {
  const n = 120, positions: number[] = [], index: number[] = [];
  for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) positions.push(x * 7 - 420, y * 7 - 420, 6 * Math.sin(x / 5) * Math.cos(y / 7));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = y * (n + 1) + x; index.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
  const c = readCooked(cookedForm(formOf([part(positions, index)], 1)!));
  assert.equal(c.triangles.length, 28800);
  assert.ok(c.deep <= 9, `${c.deep} deep`);
  assert.ok(c.ends <= 28800 / 3, `${c.ends} ends`);
});

test("a place inside a closed shape is known, also right under an edge", () => {
  const box = formOf(model("box.glb"), 1)!, ring = formOf(model("ring.glb"), 1)!;
  assert.deepEqual([[0, 0, 1], [0.5, 0.5, 1], [0, 0, 3], [0, 0, -1], [2, 0, 1]].map((p) => isInside(box, p as [number, number, number])), [true, true, false, false, false]);
  // The ring stands: its middle is open, its foot is not.
  assert.deepEqual([[0, 0, 1.25], [0, 0, 0.25]].map((p) => isInside(ring, p as [number, number, number])), [false, true]);
});
