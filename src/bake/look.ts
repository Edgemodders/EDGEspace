// A level's surroundings for the game: its floor, sky, sun and darkness, from the level's own
// values, as files to write and pieces to place (docs/design.md, "The bake", step B1.2).
import { rgb, sunDirection } from "../points";
import type { LevelFile, Vec2, Vec3 } from "../model";
import { DOME_MESH, ball, dome } from "./dome";
import { environmentJson } from "./environment";
import { levelFolder, type MadeFrom, type Piece } from "./files";
import { groundLines } from "./floor";
import { black, glow, wear } from "./materials";
import { shapeGlb } from "./shape";

/** The game's files the surroundings start from. */
export const LOOK_SOURCES = {
  /** A flat square, 1 m a side, its origin at its middle. The shapes of our own are imported over it. */
  plane: "base\\fx\\_meshes\\primitives\\fx_plane_1x1_vertex_color_1_alpha_1.mesh",
  environment: "base\\weather\\24h_basic\\24h_cyberspace_v002.envparam",
} as const;

/**
 * How bright each part glows, in EV (each step doubles it), under the darkness's fixed camera: the
 * spike's own start values. Format 1 has no control for the lines and the sky.
 */
export const GLOW_EV = { lines: 3, sky: 3, sun: 8 };

/** V's eyes over the ground, metres: the sun's height and the horizon are seen from there. */
const EYE = 1.6;
/** The farthest a dome may be, metres. */
const FARTHEST_DOME = 18000;
/** An unseen ground this large has held V in the game (the spike). */
const SOLID = 4000;
const SOLID_THICK = 4;

export interface LevelLook {
  files: MadeFrom[];
  pieces: Piece[];
  /** The environment file's path: the level's trigger area names it. */
  environment: string;
  /** The unseen ground V stands on: a box with its top at the level's 0. */
  solid: { center: Vec3; size: Vec3 };
  /** The dome's radius, metres. */
  radius: number;
  /** What the author should know, a line each. */
  problems: string[];
}

export function levelLook(level: LevelFile): LevelLook {
  const { ground, sky, sun } = level;
  const folder = levelFolder(level.id);
  const files: MadeFrom[] = [], pieces: Piece[] = [], problems: string[] = [];
  const place = (mesh: string, position: Vec3, scale: Vec3 = [1, 1, 1]) => pieces.push({ mesh, position, yaw: 0, scale });

  // The dome stands round the whole ground.
  const least = 1.1 * Math.hypot(ground.size[0] / 2, ground.size[1] / 2);
  const radius = Math.min(FARTHEST_DOME, Math.max(sky.radius, least));
  if (radius > sky.radius) problems.push(`The sky's dome is ${Math.round(radius)} m in radius and not ${sky.radius} m, so the whole ground fits in it.`);
  if (radius < sky.radius) problems.push(`The sky's dome is ${radius} m in radius and not ${sky.radius} m: the game draws no farther.`);
  if (sky.image) problems.push("The sky's picture is not baked yet: the sky has its two colours.");
  const floor = ground.show !== "none";
  const d = dome(sky, floor);
  const domeMesh = `${folder}\\sky.mesh`;
  files.push({ path: domeMesh, from: LOOK_SOURCES.plane, glb: () => shapeGlb(d.shapes), finish: (json) => wear(json, d.colors.map((c) => glow(c, GLOW_EV.sky))) });
  place(domeMesh, [0, 0, EYE], [radius / DOME_MESH, radius / DOME_MESH, radius / DOME_MESH]);

  if (floor) {
    // The black sheet runs out past the dome, so its foot is never seen.
    const sheet = `${folder}\\floor.mesh`;
    files.push({ path: sheet, from: LOOK_SOURCES.plane, finish: (json) => wear(json, [black()]) });
    place(sheet, [0, 0, 0.02], [2.1 * radius, 2.1 * radius, 1]);
    const arrival = level.markers.find((m) => m.kind === "arrival")?.position;
    const lines = groundLines(ground, arrival ? ([arrival[0], arrival[1]] as Vec2) : undefined);
    if (lines.spacing !== ground.spacing) problems.push(`The ground's lines are ${lines.spacing} m apart in the game and not ${ground.spacing} m: a ground this large would need too many.`);
    const color = rgb(ground.color).map((v) => Math.round(v * 255)) as Vec3;
    const paths = lines.meshes.map((shape, i) => {
      const path = `${folder}\\lines_${i}.mesh`;
      files.push({ path, from: LOOK_SOURCES.plane, glb: () => shapeGlb([shape]), finish: (json) => wear(json, [glow(color, GLOW_EV.lines)]) });
      return path;
    });
    for (const t of lines.tiles) place(paths[t.mesh], [t.at[0], t.at[1], 0.06]);
  }

  if (sun.shown && sun.strength > 0) {
    const path = `${folder}\\sun.mesh`;
    const ev = GLOW_EV.sun + Math.log2(sun.strength);
    files.push({ path, from: LOOK_SOURCES.plane, glb: () => shapeGlb([ball()]), finish: (json) => wear(json, [glow(rgb(sun.color).map((v) => Math.round(v * 255)) as Vec3, Math.round(ev * 100) / 100)]) });
    // A ball that looks `size` degrees across, whole, inside the dome.
    const half = Math.sin((Math.min(sun.size, 170) * Math.PI) / 360);
    const away = (0.97 * radius) / (1 + half), across = 2 * away * half;
    const to = sunDirection(sun);
    place(path, [to[0] * away, to[1] * away, EYE + to[2] * away], [across, across, across]);
  }

  const environment = `${folder}\\darkness.envparam`;
  // From one side of the dome to the other, for V at the ground's edge.
  files.push({ path: environment, from: LOOK_SOURCES.environment, finish: (json) => environmentJson(json, { reach: 2.1 * radius }) });
  const solid = ground.size.map((s) => Math.max(s, SOLID));
  return { files, pieces, environment, solid: { center: [0, 0, -SOLID_THICK / 2], size: [solid[0], solid[1], SOLID_THICK] }, radius, problems };
}
