// The level's sky for the game: a dome of 48 flat-coloured strips, one above the other, from the
// horizon's colour up to the top's. The game's glowing material takes its colour only from a colour
// setting, so a gradient is made of strips; 48 read as smooth (the spike, 2026-12-21).
import type { Sky, Vec3 } from "../model";
import { screenBytes, skyColor } from "../sky";
import type { Shape } from "./shape";

export const STRIPS = 48;
/** The dome's radius as a mesh, metres; its piece is scaled to the level's. */
export const DOME_MESH = 1000;
const SIDES = 64;
const RAD = Math.PI / 180;

export interface Dome {
  shapes: Shape[];
  /** Each strip's colour, the screen's bytes. */
  colors: Vec3[];
  /** The strips' edges, degrees above the horizon, from the lowest: one more than there are strips. */
  edges: number[];
}

/**
 * The strips' edges from `from` degrees up to 90: close together where the colour changes fast (at
 * the horizon), so each step in colour is about as small as the next, and never very far apart.
 */
function edgesFor(sky: Pick<Sky, "top" | "horizon">, from: number): number[] {
  const FINE = 4000;
  const at = (i: number) => from + ((90 - from) * i) / FINE;
  const change = [0];
  let last = screenColor(sky, at(0));
  for (let i = 1; i <= FINE; i++) {
    const c = screenColor(sky, at(i));
    change.push(change[i - 1] + Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2]));
    last = c;
  }
  const whole = change[FINE] || 1;
  // Two parts colour to one part height.
  const weight = (i: number) => (2 * change[i]) / whole + i / FINE;
  const edges = [from];
  for (let i = 1; i < FINE && edges.length < STRIPS; i++) if (weight(i) >= (edges.length / STRIPS) * weight(FINE)) edges.push(at(i));
  edges.push(90);
  return edges;
}

/** A ball 1 m across round its middle, for the sun. Of our own: the game's glowing sphere is a file of Phantom Liberty's. */
export function ball(): Shape {
  const ROUND = 64, UP = 32;
  const positions: number[] = [], index: number[] = [];
  for (let j = 0; j <= UP; j++) {
    for (let i = 0; i <= ROUND; i++) {
      const a = (i / ROUND) * 2 * Math.PI, e = (j / UP - 0.5) * Math.PI;
      positions.push(0.5 * Math.cos(e) * Math.cos(a), 0.5 * Math.cos(e) * Math.sin(a), 0.5 * Math.sin(e));
    }
  }
  for (let j = 0; j < UP; j++) {
    for (let i = 0; i < ROUND; i++) {
      const at = j * (ROUND + 1) + i, over = at + ROUND + 1;
      // At the poles one of the two triangles has no area, and is left out.
      if (j > 0) index.push(at, at + 1, over);
      if (j < UP - 1) index.push(at + 1, over + 1, over);
    }
  }
  return { positions, index };
}

/** Not rounded to bytes, so small changes count. */
function screenColor(sky: Pick<Sky, "top" | "horizon">, degrees: number): Vec3 {
  return skyColor(sky, Math.sin(degrees * RAD)).map((v) => 255 * Math.min(1, v) ** (1 / 2.4)) as Vec3;
}

/** The dome. It starts a little under the horizon, where the floor hides its foot; without a floor it closes below too. */
export function dome(sky: Pick<Sky, "top" | "horizon">, floor: boolean): Dome {
  const edges = edgesFor(sky, floor ? -1 : -90);
  const shapes: Shape[] = [], colors: Vec3[] = [];
  for (let s = 0; s + 1 < edges.length; s++) {
    const positions: number[] = [], index: number[] = [];
    for (let i = 0; i <= SIDES; i++) {
      const a = (i / SIDES) * 2 * Math.PI;
      for (const e of [edges[s], edges[s + 1]]) {
        const flat = DOME_MESH * Math.cos(e * RAD);
        positions.push(flat * Math.cos(a), flat * Math.sin(a), DOME_MESH * Math.sin(e * RAD));
      }
    }
    for (let i = 0; i < SIDES; i++) {
      // Straight up and straight down the ring is one point: one of the two triangles has no area, and is left out.
      if (edges[s] > -90) index.push(i * 2, i * 2 + 2, i * 2 + 1);
      if (edges[s + 1] < 90) index.push(i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    shapes.push({ positions, index });
    colors.push(screenBytes(skyColor(sky, Math.sin(((edges[s] + edges[s + 1]) / 2) * RAD))));
  }
  return { shapes, colors, edges };
}
