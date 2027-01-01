import { test } from "node:test";
import * as assert from "node:assert/strict";
import { MOST_OBJECT_POINTS } from "../src/points";
import { WALL_HEIGHT, wallBoxes, wallPoints, type WallSides } from "../src/wall";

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

test("solid boxes stand right behind the whole wall, none too long, and leave the ground free", () => {
  for (const [size, n] of [[[800, 600], 4], [[16000, 3000], 10]] as const) {
    const boxes = wallBoxes([...size], 4000), [hx, hy] = [size[0] / 2, size[1] / 2], stops = (x: number, y: number, z: number) =>
      boxes.some(({ position: p, yaw, box }) => {
        const [wx, wy] = yaw ? [box[1], box[0]] : [box[0], box[1]];
        return Math.abs(x - p[0]) <= wx / 2 && Math.abs(y - p[1]) <= wy / 2 && z <= p[2] && z >= p[2] - box[2];
      });
    assert.equal(boxes.length, n);
    assert.ok(boxes.every((b) => b.box[0] <= 4000 && (b.yaw === 0 || b.yaw === 90)));
    for (let t = -1; t <= 1; t += 0.01)
      for (const [x, y, out] of [[t * hx, hy, [0, 1]], [t * hx, -hy, [0, -1]], [hx, t * hy, [1, 0]], [-hx, t * hy, [-1, 0]]] as const)
        for (const z of [0, 1, WALL_HEIGHT - 0.1]) {
          assert.ok(stops(x + out[0] * 0.01, y + out[1] * 0.01, z), `open at ${x}, ${y}, ${z}`);
          const [ix, iy] = [x * 0.999 - out[0] * 0.01, y * 0.999 - out[1] * 0.01];
          assert.ok(!stops(ix, iy, z), `no room at ${ix}, ${iy}`);
        }
  }
});
