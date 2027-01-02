// Bakes a whole level: its look, its ground, its points, and the piece of world that places them
// (docs/design.md, "The bake"). Everything is written into an empty folder first; install.ts then
// puts it in the project, so a bake that fails changes nothing there. No VS Code here.
import * as fs from "node:fs";
import * as path from "node:path";
import { slug, type LevelFile, type LevelObject, type Marker, type Vec3 } from "../model";
import { WARN_CHUNKS, countText } from "../points";
import { FRAMES, glyphPanes, glyphPicture, styleGlyphs, type GlyphLook } from "../glyphs";
import { allSides, wallBoxes, wallPoints, type WallSides } from "../wall";
import type { PictureFile, Pixels } from "../surface";
import { CLOUD_SOURCES, CloudPacker, modelSurface, objectPoints } from "./cloud";
import { levelFolder, type GameJson } from "./files";
import { cookedForm, formOf, isInside, type Form } from "./collider";
import { MOST, levelGround, solidEntity, solidMesh, solidSize } from "./ground";
import { GLOW_EV, LOOK_SOURCES, levelLook } from "./look";
import { picture, wear } from "./materials";
import { decodePicture, encodePng } from "./pictures";
import { AREA_SOURCE, levelBlock, levelScene, levelSector, levelXl, type LevelInfo, type Part } from "./sector";
import { shapeGlb } from "./shape";
import { UNDER_POINTS, lightTurn, solidOf } from "./solid";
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
  /** The Blackwall's look on each side, for a test level; else the level's own style. */
  wall?: WallSides;
  /** Panes of glyphs on a side in place of its points, for a test level (tests B7 and B8). */
  glyphs?: (GlyphLook | undefined)[];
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

/** The objects a bake puts in the game: every one with a model. */
export const bakedObjects = (level: LevelFile): LevelObject[] => level.objects.filter((o) => o.model);

/** What stops a bake before it starts, in words, or nothing. */
export function bakeStop(level: LevelFile): string | undefined {
  const arrival = firstArrival(level);
  if (!arrival) return "The level has no arrival, so V would have nowhere to stand. Add an Arrival marker.";
  const half = solidSize(level).map((s) => s / 2);
  if (Math.abs(arrival.position[0]) > half[0] || Math.abs(arrival.position[1]) > half[1]) return `${arrival.name || "The arrival"} is not on the level's ground, so V would fall. Move it, or make the ground larger.`;
  if (level.boundary.kind === "blackwall" && level.ground.size.some((s, i) => Math.abs(arrival.position[i]) > s / 2 - 1)) return `${arrival.name || "The arrival"} is not inside the Blackwall. Move it at least 1 m in from the ground's edges, or make the ground larger.`;
  if (arrival.position[2] < 0) return `${arrival.name || "The arrival"} is under the level's ground. Raise it to 0 or more.`;
  return undefined;
}

/** The box a form stands in. */
function boundsOf({ corners }: Form): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  corners.forEach((v, i) => {
    min[i % 3] = Math.min(min[i % 3], v);
    max[i % 3] = Math.max(max[i % 3], v);
  });
  return { min, max };
}

const some = (n: number, one: string, many: string): string => (n === 1 ? one : many.replace("#", String(n)));
const called = (o: LevelObject): string => o.name || o.id;

/** What the level has that this version does not bake, a line each. */
export function leftOut(level: LevelFile): string[] {
  const out: string[] = [];
  const baked = bakedObjects(level), without = level.objects.filter((o) => !o.model);
  const tell = (list: LevelObject[], is: string, are: string): void => {
    if (list.length) out.push(some(list.length, `${called(list[0])} ${is}`, `# objects ${are}`));
  };
  tell(without, "has no model, so nothing of it is in the game.", "have no model, so nothing of them is in the game.");
  tell(baked.filter((o) => o.motion), "stands still in the game: motion is not baked yet.", "stand still in the game: motion is not baked yet.");
  if (level.zips.length) out.push(`${some(level.zips.length, "The zip line is", "# zip lines are")} not in the game yet.`);
  const markers = level.markers.filter((m) => m !== firstArrival(level));
  if (markers.length) out.push(`${some(markers.length, `${markers[0].name || markers[0].id} is`, "# markers are")} not in the game yet: V comes in at ${firstArrival(level)?.name || "the first arrival"}.`);
  return out;
}

/** What `make` gives, or its error in words the author can use. */
function attempt<T>(make: () => T, words: (why: string) => string): T {
  try {
    return make();
  } catch (e) {
    throw new Error(words(e instanceof Error ? e.message : String(e)));
  }
}

export async function bakeLevel(input: BakeInput): Promise<Baked> {
  const { level, call, work } = input;
  const say = input.progress ?? (() => undefined);
  const stop = bakeStop(level);
  if (stop) throw new Error(stop);
  // Read before anything is made, so a file that is missing is told at once.
  const objects = bakedObjects(level), models = new Map<string, Uint8Array | undefined>();
  for (const o of objects) if (!models.has(o.model)) models.set(o.model, input.readModel(o.model));
  const lost = objects.filter((o) => !models.get(o.model));
  if (lost.length) throw new Error(`${lost.slice(0, 5).map((o) => `${called(o)}'s model, ${o.model}, is not there.`).join(" ")}${lost.length > 5 ? ` Nor are ${lost.length - 5} more.` : ""} Put ${lost.length === 1 ? "the file back, or take the object out" : "the files back, or take the objects out"}.`);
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

  if (level.boundary.kind === "blackwall") {
    const made = new Map<number, string>();
    for (const [i, { position, yaw, box }] of wallBoxes(level.ground.size, MOST).entries()) {
      if (!made.has(box[0])) {
        const base = `${levelFolder(level.id)}\\wall_${made.size}`;
        await write({ path: `${base}.mesh`, from: LOOK_SOURCES.plane, finish: (json) => solidMesh(json, { box }) });
        await write({ path: `${base}.ent`, from: CLOUD_SOURCES.entity, finish: (json) => solidEntity(json, `${base}.mesh`) });
        made.set(box[0], `${base}.ent`);
      }
      parts.push({ id: `wall_${i}`, kind: "entity", resource: made.get(box[0])!, position, yaw, scale: [1, 1, 1], bounds: { min: [-box[0] / 2, -box[1] / 2, -box[2]], max: [box[0] / 2, box[1] / 2, 0] } });
    }
  }

  if (objects.length || level.boundary.kind === "blackwall") {
    const packer = new CloudPacker(level.id, { texture: await writer.read(CLOUD_SOURCES.texture), mesh: await writer.read(CLOUD_SOURCES.mesh), entity: await writer.read(CLOUD_SOURCES.entity) });
    let done = 0, solids = 0, solid = 0, walked = 0, held = 0;
    const dotted = objects.filter((o) => o.show !== "solid").length;
    for (const [file, bytes] of models) {
      const users = objects.filter((o) => o.model === file);
      const model = await modelSurface(bytes!, input.decode ?? decodePicture).catch((e) => {
        throw new Error(`${called(users[0])}'s model, ${file}, cannot be read: ${e instanceof Error ? e.message : e}`);
      });
      notes.push(...model.problems.map((p) => `${file}: ${p}`));
      // One solid shape for all of a size: whether the game's physics follows an object's own size was not tried.
      const walks = new Map<number, { form: Form; entity: string } | undefined>();
      for (const o of users.filter((u) => u.walkable)) {
        if (!walks.has(o.scale)) {
          say(`what V walks on of ${called(o)}`);
          const form = formOf(model.parts, o.scale), base = `${levelFolder(level.id)}\\walk_${walked}`;
          if (form) {
            walked++;
            await write({ path: `${base}.mesh`, from: LOOK_SOURCES.plane, finish: (json) => solidMesh(json, { cooked: cookedForm(form) }) });
            await write({ path: `${base}.ent`, from: CLOUD_SOURCES.entity, finish: (json) => solidEntity(json, `${base}.mesh`) });
            if (form.off) notes.push(`${called(o)} has too many corners for what V walks on, so that is simpler: up to ${Math.ceil(form.off * 100)} cm off what V sees.`);
          }
          walks.set(o.scale, form && { form, entity: `${base}.ent` });
        }
        const walk = walks.get(o.scale);
        if (!walk) {
          if (model.area > 0) notes.push(`${called(o)} has too little surface to hold V.`);
          continue;
        }
        parts.push({ id: `walk_${++held}`, kind: "entity", resource: walk.entity, position: o.position, yaw: o.yaw, scale: [1, 1, 1], bounds: boundsOf(walk.form) });
        // V comes in at the ground's height, whatever the arrival's: half V's own height over it is inside what holds V?
        const turn = (-o.yaw * Math.PI) / 180, x = arrival.position[0] - o.position[0], y = arrival.position[1] - o.position[1];
        if (isInside(walk.form, [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn), 0.9 - o.position[2]])) notes.push(`V comes in inside ${called(o)}, which is solid. Move ${arrival.name || "the arrival"} or the object.`);
      }
      // One mesh for all that look alike: the same model in the same light, and at one size where points lie on it.
      const looks = new Map<string, string>();
      for (const o of users.filter((u) => u.show !== "points")) {
        solid++;
        const turn = lightTurn(o.yaw), under = o.show === "both" ? UNDER_POINTS / o.scale : 0, key = `${turn} ${under}`;
        let mesh = looks.get(key);
        if (!mesh && model.area > 0) {
          say(`${called(o)}'s solid`);
          const base = `${levelFolder(level.id)}\\solid_${solids++}`, made = attempt(() => solidOf(model.parts, level.sun, turn, under), (why) => `${called(o)}'s model, ${file}, cannot be a solid: ${why}`);
          const pictures = made.pictures.map((p, i) => ({ path: `${base}_${i}.xbm`, exact: p.exact, png: () => encodePng(p.pixels) }));
          for (const p of pictures) {
            files.push(p.path);
            await writer.writePicture(p);
          }
          mesh = `${base}.mesh`;
          await write({ path: mesh, from: LOOK_SOURCES.plane, glb: () => shapeGlb(made.shapes), finish: (json) => wear(json, made.shapes.map((s) => picture(pictures[s.picture].path, GLOW_EV.solid))) });
          looks.set(key, mesh);
        }
        if (mesh) parts.push({ id: `solid_${solid}`, kind: "mesh", resource: mesh, position: o.position, yaw: o.yaw, scale: [o.scale, o.scale, o.scale] });
        else if (o.show === "solid") notes.push(`${called(o)} has no surface, so nothing of it is in the game.`);
      }
      for (const o of users.filter((u) => u.show !== "solid")) {
        say(dotted === 1 ? `${called(o)}'s points` : `${called(o)}'s points (${++done} of ${dotted} objects)`);
        const points = objectPoints(model, o, level.look);
        if (points.capped) notes.push(`${called(o)} has the most points one object may have (${points.count.toLocaleString("en-US")}): its surface asked for more.`);
        if (!points.count) notes.push(`${called(o)} has no surface to put points on, so nothing of it is in the game.`);
        for (const f of packer.add(points, o)) await write(f);
      }
      // A large model goes once its objects are made.
      models.set(file, undefined);
    }
    const own = packer.points;
    if (level.boundary.kind === "blackwall") {
      say("the Blackwall");
      const glyphs = input.glyphs ?? (input.wall ? [] : styleGlyphs(level.boundary.style)), pictures = new Map<boolean, string>();
      let count = 0;
      for (const [side, look] of glyphs.entries()) {
        if (!look) continue;
        const base = `${levelFolder(level.id)}\\glyphs_${side}`, panes = glyphPanes(level.ground.size, side, look);
        // The sides share their picture.
        const shown = pictures.get(!!look.cut) ?? `${base}.xbm`;
        if (!pictures.has(!!look.cut)) {
          pictures.set(!!look.cut, shown);
          files.push(shown);
          await writer.writePicture({ path: shown, exact: false, png: () => encodePng(glyphPicture(!!look.cut)) });
        }
        count += panes.reduce((n, p) => n + p.index.length / 6, 0);
        await write({ path: `${base}.mesh`, from: LOOK_SOURCES.plane, glb: () => shapeGlb(panes), finish: (json) => wear(json, panes.map(() => picture(shown, look.ev, { TilesWidth: FRAMES[0], TilesHeight: FRAMES[1], PlaySpeed: look.speed, ...(look.cut ? { AlphaThreshold: look.cut } : {}) }))) });
        parts.push({ id: `glyphs_${side}`, kind: "mesh", resource: `${base}.mesh`, position: [0, 0, 0], yaw: 0, scale: [1, 1, 1] });
      }
      if (count) notes.push(`Its Blackwall has ${count.toLocaleString("en-US")} glyphs that scramble.`);
      for (const w of wallPoints(level.ground.size, (input.wall ?? allSides(level.boundary.style)).map((s, i) => (glyphs[i] ? undefined : s)))) for (const f of packer.add(w, { position: [0, 0, 0], yaw: 0 }, w.size)) await write(f);
    }
    for (const f of packer.end()) await write(f);
    // Every place is in the points already, so the clouds stand at the level's own middle.
    packer.clouds.forEach((c, i) => parts.push({ id: `points_${i}`, kind: "entity", resource: c.path, position: [0, 0, 0], yaw: 0, scale: [1, 1, 1], bounds: c.bounds }));
    const who = [...(own ? [some(dotted, "object", "# objects")] : []), ...(packer.points > own ? ["Blackwall"] : [])];
    if (packer.points) notes.push(`Its ${who.join(" and ")} ${who.length === 1 && (!own || dotted === 1) ? "has" : "have"} ${countText(packer.points, packer.chunks)}.${packer.chunks > WARN_CHUNKS ? ` More than ${WARN_CHUNKS} chunks were not tried in the game yet: watch how smoothly it runs. A lower density makes fewer.` : ""}`);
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
  // The app stands V on a floor of its own at the ground's height until the world has loaded.
  if (arrival.position[2] > 0) notes.push(`V comes in on the ground under ${arrival.name || "the arrival"}, not ${arrival.position[2]} m up: a higher arrival is not in this version.`);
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
