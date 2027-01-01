import { test } from "node:test";
import * as assert from "node:assert/strict";
import { MOST_OBJECT_POINTS } from "../src/points";
import { WALL_HEIGHT, WALLS, allSides, wallBoxes, wallPoints, type WallSides } from "../src/wall";

test("the Blackwall stands on the ground's four edges, whatever each side looks like, and is the same each time", () => {
  const sides: WallSides = [{ pattern: "dots", glow: 1, size: 0.1 }, { pattern: "columns", glow: 5, size: 0.2 }, { pattern: "dots", glow: 2, size: 0.01 }, { pattern: "columns", glow: 3, size: 0.1 }];
  const clouds = wallPoints([200, 300], sides), found = [0, 0, 0, 0];
  assert.deepEqual(clouds.map((w) => w.size), [0.1, 0.2, 0.01]);
  for (const w of clouds)
    for (let i = 0; i < w.count; i++) {
      const [x, y, z] = w.positions.subarray(i * 3, i * 3 + 3);
      assert.ok(Math.abs(x) <= 100 && Math.abs(y) <= 150 && z >= 0 && z <= WALL_HEIGHT, `${x}, ${y}, ${z}`);
      // A point in a corner is on two edges: its glow tells which side it belongs to.
      const side = [y === 150, x === 100, y === -150, x === -100].findIndex((on, s) => on && w.colors[i * 3] === sides[s]!.glow);
      assert.ok(side >= 0, `${x}, ${y} is on no edge with its glow`);
      assert.equal(w.size, sides[side]!.size);
      found[side]++;
    }
  // Small points at 4 a square metre, larger ones as far apart as they are wide.
  const per = found.map((n, i) => n / [200, 300, 200, 300][i] / WALL_HEIGHT);
  [1 / 1.2, 1 / 2.4, 4, 1 / 1.2].forEach((want, i) => assert.ok(Math.abs(per[i] / want - 1) < 0.02, per.join()));
  assert.deepEqual(wallPoints([200, 300], sides), clouds);
});

test("every column is whole from its foot to its own top, and the last one is there", () => {
  const [w] = wallPoints([300, 300], allSides("columns")), columns = new Map<number, number[]>();
  for (let i = 0; i < w.count; i++) if (w.positions[i * 3 + 1] === 150) {
    const x = w.positions[i * 3] + 150, n = Math.floor(x / 3);
    if (Math.abs(x - (n + 0.5) * 3) < 0.07) columns.set(n, [...(columns.get(n) ?? []), w.positions[i * 3 + 2]]);
  }
  assert.equal(columns.size, 100);
  for (const [n, ups] of columns) {
    const up = ups.filter((z) => z < WALL_HEIGHT - 0.4).sort((a, b) => a - b), gap = Math.max(...up.map((z, i) => z - (up[i - 1] ?? 0)));
    assert.ok(up.at(-1)! > 0.5 * WALL_HEIGHT && gap < 1.6, `column ${n}: to ${up.at(-1)}, a gap of ${gap}`);
  }
});

test("the largest ground's wall has no more points than one object may have", () => {
  const small = { pattern: "dots", glow: 1, size: 0.01 } as const, count = (w: { count: number }[]) => w.reduce((a, b) => a + b.count, 0);
  const n = count(wallPoints([16000, 16000], [small, small, small, small]));
  assert.ok(n <= MOST_OBJECT_POINTS && n > 0.99 * MOST_OBJECT_POINTS);
  assert.ok(count(wallPoints([16000, 16000], allSides("columns"))) <= MOST_OBJECT_POINTS);
});

test("the two styles are the two sides of test B6 the owner picked", () => {
  assert.deepEqual(WALLS, { columns: { pattern: "columns", glow: 1.5, size: 0.2 }, dots: { pattern: "dots", glow: 3, size: 0.1 } });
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
