import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { STAND_IN, canMakeOut, freePlace, modelBox, objectBox, type Box } from "../src/placing";
import { readGlb } from "../src/glb";
import type { Vec3 } from "../src/model";

const near = (got: readonly number[], want: readonly number[]) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-3, `${got} is not ${want}`));
const cube: Box = { min: [-1, -1, 0], max: [1, 1, 2] };
const stand = (position: Vec3, scale = 1, yaw = 0) => objectBox(cube, { position, yaw, scale });

test("a model's box comes from its file, and an object's from its place, turn and size", () => {
  const box = modelBox(readGlb(new Uint8Array(fs.readFileSync(path.join(__dirname, "..", "test", "fixtures", "models", "box.glb")))));
  near([...box.min, ...box.max], [-1, -1, 0, 1, 1, 2]);
  assert.deepEqual(modelBox([]), STAND_IN);
  const turned = stand([10, 0, 5], 2, 45), half = 2 * Math.SQRT2;
  near([...turned.min, ...turned.max], [10 - half, -half, 5, 10 + half, half, 9]);
});

test("a new model goes where the view looks when that is free, and beside what stands there when not", () => {
  const at: Vec3 = [5, 5, 0], ahead: [number, number] = [0, 1];
  assert.deepEqual(freePlace(cube, at, [], ahead), at);
  assert.deepEqual(freePlace(cube, at, [stand([9, 5, 0])], ahead), at);
  // To the right as the camera sees it, a metre between the two; then the left, ahead, back.
  const there = [stand(at)];
  const want: Vec3[] = [[8, 5, 0], [2, 5, 0], [5, 8, 0], [5, 2, 0]];
  for (const w of want) {
    const place = freePlace(cube, at, there, ahead);
    near(place, w);
    there.push(stand(place));
  }
  near(freePlace(cube, at, [stand(at)], [1, 0]), [5, 2, 0]);
  // A camera that looks slantwise: along its own right, and clear all the same.
  const slant = freePlace(cube, at, [stand(at)], [1, 1]);
  near(slant, [8, 2, 0]);
});

test("a crowd is passed, and what is over it or far wider than it is not in the way", () => {
  const at: Vec3 = [0, 0, 0], crowd: Box[] = [];
  for (let i = 0; i < 40; i++) crowd.push(stand(freePlace(cube, at, crowd, [0.3, 0.9])));
  for (const [i, a] of crowd.entries())
    for (const b of crowd.slice(i + 1)) assert.ok([0, 1].some((k) => a.min[k] >= b.max[k] - 1e-3 || b.min[k] >= a.max[k] - 1e-3), `${i} stands in another`);
  assert.deepEqual(freePlace(cube, at, [stand([0, 0, 2])], [0, 1]), at);
  assert.deepEqual(freePlace(cube, at, [stand(at, 20)], [0, 1]), at);
  // A long wall is stepped away from, not walked along.
  near(freePlace(cube, at, [{ min: [-50, -0.2, 0], max: [50, 0.2, 5] }], [0, 1]), [0, 2.2, 0]);
});

test("a model of 2 m is a speck from the far side of a level, and not from beside it; a tower is none from there", () => {
  assert.equal(canMakeOut(1.7, 400, 50, 900), false);
  assert.equal(canMakeOut(1.7, 20, 50, 900), true);
  assert.equal(canMakeOut(60, 400, 50, 900), true);
});
