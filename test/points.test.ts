import { test } from "node:test";
import * as assert from "node:assert/strict";
import {
  CHUNK_POINTS, FEWEST_DRAWN, FULL_POINTS_WITHIN, MOST_OBJECT_POINTS, chunkCount, countText, distanceText, drawnPoints, hashText, pointCount, rgb, seeded,
  sunDiameter, sunDirection,
} from "../src/points";

test("a surface gets its area times the density, and one object at most 4 chunks", () => {
  assert.deepEqual(pointCount(10, 40), { count: 400, capped: false });
  assert.deepEqual(pointCount(0.001, 40), { count: 1, capped: false });
  assert.deepEqual(pointCount(0, 40), { count: 0, capped: false });
  assert.deepEqual(pointCount(10, 0), { count: 0, capped: false });
  assert.equal(MOST_OBJECT_POINTS, 1048576);
  assert.deepEqual(pointCount(86400, 40), { count: MOST_OBJECT_POINTS, capped: true });
  assert.deepEqual(pointCount(MOST_OBJECT_POINTS, 1), { count: MOST_OBJECT_POINTS, capped: false });
});

test("points fill the game's chunks of 262,144", () => {
  assert.equal(CHUNK_POINTS, 512 * 512);
  assert.equal(chunkCount(0), 0);
  assert.equal(chunkCount(1), 1);
  assert.equal(chunkCount(262144), 1);
  assert.equal(chunkCount(262145), 2);
  assert.equal(countText(41204), "41,204 points, 1 chunk of 262,144");
  assert.equal(countText(1), "1 point, 1 chunk of 262,144");
  assert.equal(countText(0), "0 points, 0 chunks of 262,144");
  assert.equal(countText(2400000), "2,400,000 points, 10 chunks of 262,144");
});

test("a distance reads in metres, then kilometres", () => {
  assert.equal(distanceText(84.6), "85 m");
  assert.equal(distanceText(1240), "1.24 km");
  assert.equal(distanceText(16000), "16.0 km");
});

test("a far object is drawn with fewer of its points, never under the fewest", () => {
  const count = 1000000;
  assert.equal(drawnPoints(count, 0), count);
  assert.equal(drawnPoints(count, FULL_POINTS_WITHIN), count);
  // The object's own size is taken off the distance.
  assert.equal(drawnPoints(count, FULL_POINTS_WITHIN + 100, 100), count);
  const mid = drawnPoints(count, 1600);
  assert.equal(mid, 125000);
  assert.ok(drawnPoints(count, 3000) < mid);
  assert.equal(drawnPoints(count, 60000), FEWEST_DRAWN);
  // An object with few points keeps them all.
  assert.equal(drawnPoints(900, 60000), 900);
});

test("the sun stands by its bearing and its height", () => {
  const close = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));
  close(sunDirection({ azimuth: 0, elevation: 0 }), [0, 1, 0]);
  close(sunDirection({ azimuth: 90, elevation: 0 }), [1, 0, 0]);
  close(sunDirection({ azimuth: 180, elevation: 0 }), [0, -1, 0]);
  close(sunDirection({ azimuth: 45, elevation: 90 }), [0, 0, 1]);
  const d = sunDirection({ azimuth: 135, elevation: 8 });
  assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9);
  assert.ok(d[0] > 0 && d[1] < 0 && d[2] > 0);
  // 6 degrees across at 1000 m is about 105 m.
  assert.ok(Math.abs(sunDiameter(6, 1000) - 104.8) < 0.1);
});

test("a seed gives the same numbers each time, all from 0 up to 1", () => {
  const a = seeded(hashText("obj_abc123")), b = seeded(hashText("obj_abc123")), c = seeded(hashText("obj_abc124"));
  const first = [a(), a(), a()];
  assert.deepEqual(first, [b(), b(), b()]);
  assert.notDeepEqual(first, [c(), c(), c()]);
  const r = seeded(7);
  for (let i = 0; i < 1000; i++) {
    const v = r();
    assert.ok(v >= 0 && v < 1);
  }
});

test("a colour reads as three numbers from 0 to 1", () => {
  assert.deepEqual(rgb("#ff0080"), [1, 0, 128 / 255]);
  assert.deepEqual(rgb("#000000"), [0, 0, 0]);
});
