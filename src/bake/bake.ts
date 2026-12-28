// Bakes a whole level: its look, its ground, its points, and the piece of world that places them
// (docs/design.md, "The bake"). Everything is written into an empty folder first; install.ts then
// puts it in the project, so a bake that fails changes nothing there. No VS Code here.
import * as fs from "node:fs";
import * as path from "node:path";
import { slug, type LevelFile, type LevelObject, type Marker, type Vec3 } from "../model";
import type { PictureFile, Pixels } from "../surface";
import { CLOUD_SOURCES, cloudFiles, cloudPaths, objectPoints } from "./cloud";
import { levelFolder, type GameJson } from "./files";
import { levelGround, solidSize } from "./ground";
import { levelLook } from "./look";
import { decodePicture } from "./pictures";
import { AREA_SOURCE, levelBlock, levelScene, levelSector, levelXl, type LevelInfo, type Part } from "./sector";
import { chooseSpot, type TakenSpot } from "./spot";
import { BakeWriter, onDisk, type BridgeCall } from "./write";

/** The darkness reaches this far under the level's ground, over it and past its edges, metres. */
const DARK = { under: 100, over: 3000, past: 100 };

export interface BakeInput {
  level: LevelFile;
  /** A model file's bytes, by its path in the level; none when it is not there. */
  readModel: (model: string) => Uint8Array | undefined;
  /** The other levels' spots. */
  taken: TakenSpot[];
  call: BridgeCall;
  /** An empty folder made for this bake; the caller removes it. */
  work: string;
  decode?: (file: PictureFile) => Promise<Pixels>;
  /** What is being done now, a few words. */
  progress?: (words: string) => void;
}

export interface Baked {
  /** The folder the files are in, laid out as a project's `source/archive`, and each one's path in the mod. */
  archive: string;
  files: string[];
  xl: { name: string; text: string };
  spot: Vec3;
  /** How near its spot V must be for the level to load, metres. */
  range: number;
  arrival: Marker;
  /** What the author should know, a line each: what was changed, and what is not in the game yet. */
  notes: string[];
}

export const firstArrival = (level: LevelFile): Marker | undefined => level.markers.find((m) => m.kind === "arrival");

/** The object the first version of the bake takes: the first one shown as points, with a model. */
export const bakedObject = (level: LevelFile): LevelObject | undefined => level.objects.find((o) => o.show === "points" && o.model);

/** What stops a bake before it starts, in words, or nothing. */
export function bakeStop(level: LevelFile): string | undefined {
  const arrival = firstArrival(level);
  if (!arrival) return "The level has no arrival, so V would have nowhere to stand. Add an Arrival marker.";
  const half = solidSize(level).map((s) => s / 2);
  if (Math.abs(arrival.position[0]) > half[0] || Math.abs(arrival.position[1]) > half[1]) return `${arrival.name || "The arrival"} is not on the level's ground, so V would fall. Move it, or make the ground larger.`;
  if (arrival.position[2] < 0) return `${arrival.name || "The arrival"} is under the level's ground. Raise it to 0 or more.`;
  return undefined;
}

const some = (n: number, one: string, many: string): string => (n === 1 ? one : many.replace("#", String(n)));

/** What the level has that this version does not bake, a line each. */
export function leftOut(level: LevelFile): string[] {
  const out: string[] = [];
  const baked = bakedObject(level), others = level.objects.filter((o) => o !== baked);
  if (others.length) out.push(`${some(others.length, `${others[0].name || others[0].id} is`, "# objects are")} not in the game yet: this version takes one object, the first one shown as points.`);
  if (baked?.motion) out.push(`${baked.name || baked.id} stands still in the game: motion is not baked yet.`);
  if (baked?.walkable) out.push(`${baked.name || baked.id} is not solid in the game yet: V passes through it.`);
  if (level.boundary.kind !== "none") out.push("The Blackwall at the edges is not in the game yet.");
  if (level.zips.length) out.push(`${some(level.zips.length, "The zip line is", "# zip lines are")} not in the game yet.`);
  const markers = level.markers.filter((m) => m !== firstArrival(level));
  if (markers.length) out.push(`${some(markers.length, `${markers[0].name || markers[0].id} is`, "# markers are")} not in the game yet: V comes in at ${firstArrival(level)?.name || "the first arrival"}.`);
  return out;
}

export async function bakeLevel(input: BakeInput): Promise<Baked> {
  const { level, call, work } = input;
  const say = input.progress ?? (() => undefined);
  const stop = bakeStop(level);
  if (stop) throw new Error(stop);
  if (fs.readdirSync(work).length) throw new Error(`The work folder ${work} is not empty`);
  const archive = path.join(work, "archive"), scratch = path.join(work, "scratch"), build = path.join(work, "build");
  for (const dir of [archive, scratch, build]) fs.mkdirSync(dir);
  const writer = new BakeWriter(call, archive, scratch);
  const arrival = firstArrival(level)!;
  const { spot, range, moved } = chooseSpot(level, input.taken);
  const notes: string[] = [];
  if (moved) notes.push(`The level has a new spot in the world: ${moved}.`);
  const files: string[] = [], parts: Part[] = [];
  const write = async (file: Parameters<BakeWriter["write"]>[0]): Promise<GameJson> => {
    files.push(file.path);
    return writer.write(file);
  };

  say("the floor, sky and sun");
  const look = levelLook(level);
  notes.push(...look.problems);
  let settings: GameJson;
  for (const file of look.files) {
    const json = await write(file);
    if (file.path === look.environment) settings = json;
  }
  look.pieces.forEach((p, i) => parts.push({ id: `look_${i}`, kind: "mesh", resource: p.mesh, position: p.position, yaw: p.yaw, scale: p.scale }));

  const ground = levelGround(level);
  for (const file of ground.files) await write(file);
  const half: Vec3 = [ground.box[0] / 2, ground.box[1] / 2, ground.box[2]];
  ground.places.forEach((position, i) => parts.push({ id: `ground_${i}`, kind: "entity", resource: ground.entity, position, yaw: 0, scale: [1, 1, 1], bounds: { min: [-half[0], -half[1], -half[2]], max: [half[0], half[1], 0] } }));

  const object = bakedObject(level);
  if (object) {
    const name = object.name || object.id;
    say(`${name}'s points`);
    const model = input.readModel(object.model);
    if (!model) throw new Error(`${name}'s model, ${object.model}, is not there. Put the file back, or take the object out.`);
    const points = await objectPoints(model, object, level.look, input.decode ?? decodePicture);
    notes.push(...points.problems.map((p) => `${name}: ${p}`));
    if (points.capped) notes.push(`${name} has the most points one object may have (${points.count.toLocaleString("en-US")}): its surface asked for more.`);
    if (points.count) {
      const templates = { texture: await writer.read(CLOUD_SOURCES.texture), mesh: await writer.read(CLOUD_SOURCES.mesh), entity: await writer.read(CLOUD_SOURCES.entity) };
      for (const file of cloudFiles(level.id, object.id, points, templates)) await write(file);
      const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
      points.positions.forEach((v, i) => {
        min[i % 3] = Math.min(min[i % 3], v);
        max[i % 3] = Math.max(max[i % 3], v);
      });
      parts.push({ id: slug(object.id), kind: "entity", resource: cloudPaths(level.id, object.id, points.count).entity, position: object.position, yaw: object.yaw, scale: [1, 1, 1], bounds: { min, max } });
    } else notes.push(`${name} has no surface to put points on, so nothing of it is in the game.`);
  }

  say("the piece of world");
  const name = `edgespace_${slug(level.id)}`, folder = levelFolder(level.id);
  const sector = `${folder}\\level.streamingsector`, block = `${folder}\\level.streamingblock`;
  // Whatever is drawn is drawn from anywhere on the ground, across the dome.
  const built = (await call("sector.build", { project: build, scene: levelScene(name, spot, parts, Math.ceil(2.1 * look.radius)), root: archive })) as { sector: string; block: string; warnings?: string[] };
  if (built.warnings?.length) throw new Error(`REDbridge could not place all of the level: ${built.warnings.join("; ")}`);
  const size = solidSize(level).map((s) => s / 2 + DARK.past);
  const darkness = {
    template: await writer.read(AREA_SOURCE),
    environment: look.environment,
    settings,
    box: { min: [-size[0], -size[1], -DARK.under] as Vec3, max: [size[0], size[1], DARK.over] as Vec3 },
  };
  const sectorJson = levelSector(await writer.readFile(built.sector), spot, range, darkness);
  const blockJson = levelBlock(await writer.readFile(built.block), sector, spot, range);
  await write({ path: sector, json: () => sectorJson });
  await write({ path: block, json: () => blockJson });
  // Nothing but the ground is solid yet, so an arrival up on something would be a fall.
  if (arrival.position[2] > 0) notes.push(`V comes in on the ground under ${arrival.name || "the arrival"}, not ${arrival.position[2]} m up: only the ground is solid in this version.`);
  const info: LevelInfo = {
    format: 1,
    id: level.id,
    name: level.name,
    spot,
    range,
    ground: { entity: ground.entity, box: [ground.box[0], ground.box[1]] },
    arrival: { name: arrival.name, position: [arrival.position[0], arrival.position[1], 0], yaw: arrival.yaw },
  };
  notes.push(...leftOut(level));
  for (const f of files) if (!fs.existsSync(onDisk(archive, f))) throw new Error(`REDbridge did not write ${f}`);
  return { archive, files, xl: { name: `${name}.archive.xl`, text: levelXl(info, block) }, spot, range, arrival, notes };
}
