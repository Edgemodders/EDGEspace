// Where a new model goes when something already stands at the middle of the view: beside it. Pure.
import type { LevelObject, Vec3 } from "./model";
import type { SurfacePart } from "./surface";

/** A box along the level's axes, metres. */
export interface Box {
  min: Vec3;
  max: Vec3;
}

/** What the editor draws for a model that cannot be read. */
export const STAND_IN: Box = { min: [-1, -1, 0], max: [1, 1, 2] };
/** Drawn smaller than this, a model just added is a speck, pixels. */
const SPECK = 40;
/** Left free between a new object and the one it stands beside, metres. */
const GAP = 1;
/** Something this many times wider and deeper than the new model is a place to stand in, not a thing to stand beside. */
const ROOM = 4;

/** The box round a model's surface, in its own space. */
export function modelBox(parts: Pick<SurfacePart, "positions">[]): Box {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of parts)
    for (let i = 0; i < positions.length; i++) {
      const v = positions[i], a = i % 3;
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  return min[0] <= max[0] ? { min, max } : STAND_IN;
}

/** The box round an object where it stands: sized, turned about Z, and at its place. */
export function objectBox(model: Box, object: Pick<LevelObject, "position" | "yaw" | "scale">): Box {
  const turn = (object.yaw * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
  const xs: number[] = [], ys: number[] = [];
  for (const x of [model.min[0], model.max[0]])
    for (const y of [model.min[1], model.max[1]]) {
      xs.push((x * cos - y * sin) * object.scale + object.position[0]);
      ys.push((x * sin + y * cos) * object.scale + object.position[1]);
    }
  const z = (v: number) => v * object.scale + object.position[2];
  return { min: [Math.min(...xs), Math.min(...ys), z(model.min[2])], max: [Math.max(...xs), Math.max(...ys), z(model.max[2])] };
}

/** Whether something `radius` metres round, this far from the camera, is more than a speck. `fov`: the view's height, degrees; `height`: the same, pixels. */
export const canMakeOut = (radius: number, distance: number, fov: number, height: number): boolean =>
  (radius / (Math.max(distance, 1e-3) * Math.tan((fov * Math.PI) / 360))) * height >= SPECK;

/**
 * The free place for a model nearest `at`: there, or moved to the right, the left, ahead or back as
 * the camera sees it (`ahead`), whichever is the shortest way clear of what stands there. The first
 * of these wins a tie, so a second copy goes to the right of the first.
 */
export function freePlace(model: Box, at: Vec3, others: Box[], ahead: readonly [number, number]): Vec3 {
  const here = objectBox(model, { position: at, yaw: 0, scale: 1 });
  const wide = (b: Box, a: 0 | 1) => b.max[a] - b.min[a];
  const near = others.filter((o) => {
    if (o.max[2] <= here.min[2] || o.min[2] >= here.max[2]) return false;
    return wide(o, 0) < ROOM * wide(here, 0) || wide(o, 1) < ROOM * wide(here, 1);
  });
  const length = Math.hypot(ahead[0], ahead[1]);
  const [x, y] = length > 0 ? [ahead[0] / length, ahead[1] / length] : [0, 1];
  let best = Infinity, place: Vec3 = at;
  for (const way of [[y, -x], [-y, x], [x, y], [-x, -y]]) {
    let far = 0;
    // Each box is a stretch of this way that is not free. Past its end it is never in the way again.
    for (let blocked = true; blocked; ) {
      blocked = false;
      for (const o of near) {
        let from = -Infinity, to = Infinity;
        for (const a of [0, 1] as const) {
          const low = o.min[a] - GAP - here.max[a], high = o.max[a] + GAP - here.min[a], d = way[a];
          if (Math.abs(d) < 1e-9) {
            if (low >= 0 || high <= 0) from = Infinity;
          } else {
            from = Math.max(from, Math.min(low / d, high / d));
            to = Math.min(to, Math.max(low / d, high / d));
          }
        }
        if (from < far + 1e-6 && to > far + 1e-6) {
          far = to;
          blocked = true;
        }
      }
    }
    if (far < best - 1e-6) {
      best = far;
      place = [at[0] + way[0] * far, at[1] + way[1] * far, at[2]];
    }
  }
  return place;
}
