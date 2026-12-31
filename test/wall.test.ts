import { test } from "node:test";
import * as assert from "node:assert/strict";
import { MOST_OBJECT_POINTS } from "../src/points";
import { WALL_HEIGHT, wallPoints, type WallSides } from "../src/wall";

test("the Blackwall stands on the ground's four edges, whatever each side looks like, and is the same each time", () => {
  const sides: WallSides = [{ pattern: "dots", glow: 1 }, { pattern: "columns", glow: 5 }, { pattern: "even", glow: 2 }, { pattern: "dots", glow: 3 }];
  const w = wallPoints([200, 300], sides), found = [0, 0, 0, 0];
  for (let i = 0; i < w.count; i++) {
    const [x, y, z] = w.positions.subarray(i * 3, i * 3 + 3);
    assert.ok(Math.abs(x) <= 100 && Math.abs(y) <= 150 && z >= 0 && z <= WALL_HEIGHT);
    const side = [y === 150, x === 100, y === -150, x === -100].indexOf(true);
    assert.ok(side >= 0, `${x}, ${y} is on no edge`);
    assert.equal(w.colors[i * 3], sides[side].glow);
    found[side]++;
  }
  // As many points a metre on each.
  assert.ok(found.every((n, i) => Math.abs(n / [200, 300, 200, 300][i] / (4 * WALL_HEIGHT) - 1) < 0.02), found.join());
  assert.deepEqual(wallPoints([200, 300], sides).positions, w.positions);
});

test("the largest ground's wall has no more points than one object may have", () => {
  const { count } = wallPoints([16000, 16000]);
  assert.ok(count <= MOST_OBJECT_POINTS && count > 0.99 * MOST_OBJECT_POINTS);
});
