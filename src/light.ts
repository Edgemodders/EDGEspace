// The light a solid stands in: an even light from the sky, stronger from above, and the sun's. The
// editor gives these numbers to three's lights; the bake paints the same light into a solid's
// picture, since nothing lights an object in the game's darkness (src/bake/solid.ts). Pure.
import { rgb, sunDirection } from "./points";
import type { Sun, Vec3 } from "./model";
import { srgbToLinear } from "./surface";

/** The even light, from above and from below (`#rrggbb`), and its strength in the game's look. */
export const EVEN_LIGHT = { above: "#ffffff", below: "#20242c", strength: 0.55 } as const;
/** The sun's light never comes from lower than this (a part of 1): a sun at the horizon still lights the ground's things from the side. */
const LOWEST = 0.15;

export const linear = (color: string): Vec3 => rgb(color).map(srgbToLinear) as Vec3;

export interface SunLight {
  /** Towards the sun, 1 long. */
  to: Vec3;
  /** Half the sun's colour, half white; linear. */
  color: Vec3;
  strength: number;
}

export function sunLight(sun: Pick<Sun, "azimuth" | "elevation" | "color" | "strength" | "shown">): SunLight {
  const d = sunDirection(sun), z = Math.max(LOWEST, d[2]), long = Math.hypot(d[0], d[1], z);
  return { to: [d[0] / long, d[1] / long, z / long], color: linear(sun.color).map((v) => (v + 1) / 2) as Vec3, strength: sun.shown ? 1.2 + sun.strength : 1.2 };
}

/** What a surface facing `n` (1 long) gives back of its base colour, linear, a matte surface as three draws one. */
export function lightOn(n: Vec3, sun: SunLight): Vec3 {
  const above = linear(EVEN_LIGHT.above), below = linear(EVEN_LIGHT.below), up = n[2] / 2 + 0.5;
  const straight = Math.max(0, n[0] * sun.to[0] + n[1] * sun.to[1] + n[2] * sun.to[2]) * sun.strength;
  return above.map((v, i) => ((below[i] + (v - below[i]) * up) * EVEN_LIGHT.strength + sun.color[i] * straight) / Math.PI) as Vec3;
}
