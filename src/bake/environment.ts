// The level's darkness: the game's own cyberspace environment with its sun, moon, sky and stars all
// black at every hour, so only the level's pieces give light (seen in the game: the darkness spike,
// 2026-12-18). It has no fog and a camera set by hand, both kept.
import type { Vec3 } from "../model";
import { copy, unlike, type GameJson } from "./files";

/** How far the game draws in the level, metres, at least. The game's own cyberspace stops at 600. */
const FAR_PLANE = 20000;

export interface EnvironmentOptions {
  /** How far the game must draw, metres: across the level's dome. */
  reach: number;
  /**
   * The game's own sunlight left on, in this colour (linear, 0 to 1) and strength, with no disc.
   * **Not run in the game yet** (ES9-SUN), so the bake does not ask for it: the strength that suits
   * our camera, and the direction it comes from, are not known.
   */
  sunlight?: { color: Vec3; strength: number };
}

export function environmentJson(template: GameJson, options: EnvironmentOptions): GameJson {
  const out = copy(template);
  const areas = out?.Data?.RootChunk?.renderAreaSettings?.areaParameters;
  if (out?.Data?.RootChunk?.$type !== "worldEnvironmentAreaParameters" || !Array.isArray(areas)) throw unlike("cyberspace environment", "not an environment");
  const settings = (type: string): GameJson => {
    const found = areas.map((a: GameJson) => a?.Data).find((d: GameJson) => d?.$type === type);
    if (!found) throw unlike("cyberspace environment", `no ${type}`);
    return found;
  };
  const sky = settings("AtmosphereAreaSettings"), light = settings("LightAreaSettings"), camera = settings("CameraAreaSettings"), clouds = settings("CloudAreaSettings");
  if (camera.automated !== 0 || typeof camera.cameraFarPlane !== "number") throw unlike("cyberspace environment", "another camera");

  // A setting is a curve over the day; one with a single point holds all day.
  const curve = (value: GameJson): GameJson => ({ InterpolationType: "Linear", LinkType: "ESLT_Normal", Elements: [{ Point: 12, Value: value }] });
  const color = ([Red, Green, Blue]: Vec3, Alpha: number): GameJson => curve({ $type: "HDRColor", Alpha, Blue, Green, Red });
  const set = (owner: GameJson, names: string[], value: () => GameJson): void => {
    for (const name of names) {
      if (!(name in owner)) throw unlike("cyberspace environment", `no ${name}`);
      owner[name] = value();
    }
  };
  const dark = () => color([0, 0, 0], 0);
  set(sky, ["sunColor", "moonColor", "skydomeColor", "skylightColor"], dark);
  set(sky, ["moonGlowIntensity", "starMapIntensity", "galaxyIntensity"], () => curve(0));
  set(light, ["sunColor", "moonColor"], dark);
  set(light, ["sunSize", "moonSize"], () => curve(0));
  set(clouds, ["cloudCirrusOpacity"], () => curve(0));
  const { sunlight, reach } = options;
  if (sunlight) set(light, ["sunColor"], () => color(sunlight.color, sunlight.strength));
  camera.cameraFarPlane = Math.max(FAR_PLANE, Math.ceil(reach));
  return out;
}
