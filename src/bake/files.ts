// What the bake's makers hand over: game files to write, and where the pieces stand in the level.
// Pure: writing them is write.ts's work.
import { slug, type Vec3 } from "../model";

/** WolvenKit's JSON of a game file. Its shape is the game's, checked where it is used. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GameJson = any;

/** A game file to write whose JSON is made whole: its path in the mod, and the JSON when asked for (a texture's is 5.6 MB). */
export interface GameFile {
  path: string;
  json: () => GameJson;
}

/**
 * A game file made from one of the game's own, named by `from` and read from the author's game when
 * the bake runs. With `glb`, a mesh whose shape is that model's: REDbridge imports it over the
 * game's mesh first, and `finish` gets the result.
 */
export interface MadeFrom {
  path: string;
  from: string;
  glb?: () => Uint8Array;
  finish: (json: GameJson) => GameJson;
}

/** A picture for the game, made from a PNG's pixels. `exact` keeps every pixel as it is, with no smaller copies for far away; else it is packed as the game's own colour pictures are. */
export interface PictureOut {
  path: string;
  png: () => Uint8Array;
  exact: boolean;
}

/** A mesh standing in the level: metres from the level's origin, degrees about Z as the level's (counter-clockwise from above). */
export interface Piece {
  mesh: string;
  position: Vec3;
  yaw: number;
  scale: Vec3;
}

/** The folder of a level's files in the mod, as the game writes paths. */
export function levelFolder(levelId: string): string {
  return `mod\\edgespace\\${slug(levelId)}`;
}

export const cname = (value: string): GameJson => ({ $type: "CName", $storage: "string", $value: value });
export const resourcePath = (path: string): GameJson => ({ $type: "ResourcePath", $storage: "string", $value: path });
export const copy = (json: GameJson): GameJson => structuredClone(json);

/** The error for a game file that is not as the bake relies on: another version of the game, or a changed file. */
export const unlike = (what: string, why: string): Error => new Error(`The game's ${what} is not as this version of EDGEspace knows it (${why}), so nothing was baked from it.`);
