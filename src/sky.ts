// The sky's colours by height. The editor draws them in its sky shader (webview/shaders.ts,
// `skyMaterial`) and the bake builds the game's dome from them here: change both together.
import type { Sky, Vec3 } from "./model";
import { rgb } from "./points";
import { srgbToLinear } from "./surface";

const linear = (color: string): Vec3 => rgb(color).map(srgbToLinear) as Vec3;

/**
 * The sky's colour in a direction, linear: `up` is the direction's height, from -1 straight down
 * through 0 at the horizon to 1 overhead.
 */
export function skyColor(sky: Pick<Sky, "top" | "horizon">, up: number): Vec3 {
  const top = linear(sky.top), horizon = linear(sky.horizon);
  const t = Math.min(1, Math.max(0, up)) ** 0.55;
  // A brighter band at the horizon, and the top's colour again under it.
  const band = 0.35 * Math.exp(-Math.abs(up) * 18), under = up < 0 ? Math.min(1, -up * 5) : 0;
  return [0, 1, 2].map((i) => {
    const v = horizon[i] + (top[i] - horizon[i]) * t + horizon[i] * band;
    return v + (top[i] - v) * under;
  }) as Vec3;
}

/** A linear colour as the screen's bytes, 0 to 255 each. */
export function screenBytes(color: Vec3): Vec3 {
  return color.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)))) as Vec3;
}
