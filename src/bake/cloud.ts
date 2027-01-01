// A level's points as the game's own kind of point cloud (docs/design.md, "The bake"): for each chunk
// of 262,144 points a texture of places, a texture of colours and a mesh that names the two, and an
// entity for every four chunks that draws them. The objects share the chunks, since a chunk costs
// the game the same two textures however few points are in it. Everything here is WolvenKit's JSON,
// which REDbridge turns into game files.
//
// The files start as copies of the game's own, read from the author's game when the bake runs and
// passed in here as templates. None of them is kept in this repo. No VS Code and no files here.
import { CHUNK_POINTS, hashText, pointCount, rgb } from "../points";
import type { LevelObject, Look, Vec3 } from "../model";
import { copy, levelFolder, resourcePath, unlike, type GameFile, type GameJson } from "./files";
import { readGlb } from "../glb";
import { PointMaker, loadPictures, type PictureFile, type Pixels, type SurfacePart } from "../surface";

/** The game's files a cloud starts from. */
export const CLOUD_SOURCES = {
  /** Any of the game's cloud textures: 512 x 512, four floats a point. */
  texture: "base\\fx\\textures\\cyberspace\\q110_saburo\\cache_q110512_0_position.xbm",
  /** 64 small quads, whose material places a quad at each point. */
  mesh: "base\\fx\\meshes\\cyberparticles\\cyberparticles_triangle_soup.mesh",
  /** An entity that draws that mesh 4,096 times. */
  entity: "base\\quest\\main_quests\\part1\\q110\\entities\\q110_cyberspace_point_cloud.ent",
} as const;

/** The cloud parts of the game's entity that ours are copied from, one a chunk. The first is the one seen working in the game (the spike). */
const CLOUD_PARTS = ["Cyberparticles04", "Cyberparticles03", "Cyberparticles02", "Cyberparticles07"];
/** One texture's side, points. */
const SIDE = 512;
/** A point in a texture is four 32-bit floats: x, y, z and 1, or red, green, blue and 1. */
const POINT_BYTES = 16;
/** The cloud mesh is 64 quads, one a point, and the entity says how many times it is drawn: 4,096 times for a whole chunk. */
const QUADS = 64;

/** A model's surface, read once for all the objects that show it. */
export interface ModelSurface {
  parts: SurfacePart[];
  /** Square metres, at the model's own size. */
  area: number;
  /** What the author should know, a line each. */
  problems: string[];
}

export async function modelSurface(model: Uint8Array, decode: (file: PictureFile) => Promise<Pixels>): Promise<ModelSurface> {
  const parts = readGlb(model, true);
  const problems = await loadPictures(parts, decode);
  return { parts, area: parts.reduce((sum, p) => sum + p.area, 0), problems };
}

/** An object's points in its own space, metres, Z up, at its size in the level; its place and turn come when it is packed. */
export interface Points {
  count: number;
  /** x, y, z a point. */
  positions: Float32Array;
  /** Red, green, blue a point, linear. */
  colors: Float32Array;
  /** The surface asked for more points than one object may have. */
  capped: boolean;
}

/** The points the editor draws for this object. */
export function objectPoints(model: ModelSurface, object: Pick<LevelObject, "id" | "scale" | "density" | "color">, look: Pick<Look, "density" | "tint">): Points {
  const { count, capped } = pointCount(model.area * object.scale * object.scale, object.density ?? look.density);
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const maker = new PointMaker(model.parts, count, hashText(object.id), rgb(object.color ?? look.tint), positions, colors);
  while (maker.round());
  for (let i = 0; i < positions.length; i++) positions[i] *= object.scale;
  return { count, positions, colors, capped };
}

/** Where a chunk's files go in the mod, as the game writes paths, and an entity's: both counted from 0. */
export function chunkPaths(levelId: string, chunk: number): { mesh: string; position: string; color: string } {
  const base = `${levelFolder(levelId)}\\points_${chunk}`;
  return { mesh: `${base}.mesh`, position: `${base}_position.xbm`, color: `${base}_color.xbm` };
}
export const cloudPath = (levelId: string, cloud: number): string => `${levelFolder(levelId)}\\points_${cloud}.ent`;

/**
 * The first `count` three-number points of a chunk as a texture's bytes, each number divided by
 * `per`. A chunk that is not full repeats them to its end. The entity draws only as many as there
 * are (`instances`), so the repeats are not seen but for the last few.
 */
export function chunkBytes(values: Float32Array, count: number, per = 1): Uint8Array {
  if (!(count > 0) || count > CHUNK_POINTS || values.length < count * 3) throw new Error(`A chunk has 1 to ${CHUNK_POINTS} points, not ${count}`);
  const out = new Uint8Array(CHUNK_POINTS * POINT_BYTES);
  const view = new DataView(out.buffer);
  for (let i = 0; i < CHUNK_POINTS; i++) {
    const from = (i % count) * 3, to = i * POINT_BYTES;
    view.setFloat32(to, values[from] / per, true);
    view.setFloat32(to + 4, values[from + 1] / per, true);
    view.setFloat32(to + 8, values[from + 2] / per, true);
    view.setFloat32(to + 12, 1, true);
  }
  return out;
}

/**
 * How many times the 64 quads are drawn for a chunk of `count` points. The quads are all alike, so
 * the material counts them through, 64 an instance. The game's own part-full cloud goes the same
 * way: 103,942 points, then nothing, and 1,500 instances.
 */
export const instances = (count: number): number => Math.ceil(count / QUADS);

function textureBlob(json: GameJson): GameJson {
  return json?.Data?.RootChunk?.renderTextureResource?.renderResourceBlobPC?.Data;
}

/** A cloud texture with these bytes in it. */
export function textureJson(template: GameJson, bytes: Uint8Array): GameJson {
  const root = template?.Data?.RootChunk, blob = textureBlob(template), size = blob?.header?.sizeInfo;
  if (root?.$type !== "CBitmapTexture" || typeof blob?.textureData?.Bytes !== "string") throw unlike("cloud texture", "no pixels in it");
  if (root.setup?.rawFormat !== "TRF_HDRFloat" || root.setup.compression !== "TCM_None") throw unlike("cloud texture", "not plain floats");
  if (size?.width !== SIDE || size.height !== SIDE || blob.header.textureInfo?.textureDataSize !== bytes.length) throw unlike("cloud texture", "another size");
  const out = copy(template);
  textureBlob(out).textureData.Bytes = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64");
  return out;
}

/** A cloud texture's numbers, four a point: how a baked one is checked. */
export function textureNumbers(json: GameJson): Float32Array {
  const bytes = Buffer.from(textureBlob(json)?.textureData?.Bytes ?? "", "base64");
  const out = new Float32Array(bytes.length >> 2);
  for (let i = 0; i < out.length; i++) out[i] = bytes.readFloatLE(i * 4);
  return out;
}

/** The default look's material of a cloud mesh. The JSON holds each material twice, in the list and in the raw buffer: both, or the one there is. */
export function cloudMaterials(json: GameJson): GameJson[] {
  const root = json?.Data?.RootChunk;
  if (root?.$type !== "CMesh") throw unlike("cloud mesh", "not a mesh");
  // The look an entity asks for as "default", its material's name, and that material's place in the list.
  const look = root.appearances?.map((a: GameJson) => a?.Data).find((a: GameJson) => a?.name?.$value === "default");
  const entry = root.materialEntries?.find((m: GameJson) => m?.name?.$value === look?.chunkMaterials?.[0]?.$value);
  if (!entry?.isLocalInstance) throw unlike("cloud mesh", "no default look");
  const buffer = root.localMaterialBuffer;
  const found = [buffer?.materials?.[entry.index], buffer?.rawData?.Data?.Files?.[entry.index]?.RootChunk].filter(Boolean);
  if (!found.length) throw unlike("cloud mesh", "no material");
  return found;
}

/**
 * What the cloud's material multiplies every place by (its `WorldSize`, about a third in the
 * game's). The places are divided by it, or an object comes out that much too small: seen in the
 * game on 2026-12-29, a ring of 30 m drawn 10 m across.
 */
export function worldSize(template: GameJson): number {
  const sizes = cloudMaterials(template).map((m) => m.values?.find((v: GameJson) => v.WorldSize !== undefined)?.WorldSize);
  if (!(sizes[0] > 0) || sizes.some((s) => s !== sizes[0])) throw unlike("cloud mesh", "no size in its material");
  return sizes[0];
}

/**
 * The material's `UnRevealTime`, which the game's own reveal of a cloud takes from 1 to 0. At 0,
 * where the game leaves it, points past about 130 m from V still rise and stretch into columns:
 * the game's clouds are 45 m wide at most, so nothing of its own shows that. Below 0 they stand.
 * Seen in the game on 2026-12-30: at -1 and at -10, both to about 430 m. The lower one is used
 * since a level can be kilometres wide.
 */
export const REVEALED = -10;

/**
 * The cloud mesh with its default look's material naming our two textures, and its points standing however far V is.
 * `size`: its points' `ParticleSize`, else the game's own (about 1 cm there, some 4 cm wide as drawn).
 */
export function meshJson(template: GameJson, position: string, color: string, size?: number): GameJson {
  const out = copy(template);
  for (const material of cloudMaterials(out)) {
    let here = 0;
    for (const value of material.values ?? []) {
      for (const [name, to] of [["WorldPosTex", position], ["WorldColorTex", color]]) {
        if (!value[name]?.DepotPath) continue;
        value[name].DepotPath = resourcePath(to);
        here++;
      }
    }
    if (here !== 2) throw unlike("cloud mesh", "no textures in its material");
    // The game's own mesh leaves this one to the material under it, so it is added.
    material.values = [...material.values.filter((v: GameJson) => v.UnRevealTime === undefined), { $type: "Float", UnRevealTime: REVEALED }];
    if (size !== undefined) material.values = [...material.values.filter((v: GameJson) => v.ParticleSize === undefined), { $type: "Float", ParticleSize: size }];
  }
  return out;
}

/** A chunk as an entity draws it. */
export interface Chunk {
  mesh: string;
  /** How many points are in it. */
  points: number;
}

/**
 * The entity that draws up to four chunks: the game's own, with only its effect spawner and one
 * cloud part a chunk left in it, each at the entity's own place and at size 1.
 */
export function entityJson(template: GameJson, chunks: Chunk[]): GameJson {
  if (!chunks.length || chunks.length > CLOUD_PARTS.length) throw new Error(`One entity has 1 to ${CLOUD_PARTS.length} chunks, not ${chunks.length}`);
  const out = copy(template);
  const root = out?.Data?.RootChunk;
  if (root?.$type !== "entEntityTemplate" || !Array.isArray(root.components)) throw unlike("cloud entity", "not an entity");
  const spawner = root.components.find((c: GameJson) => c?.$type === "entEffectSpawnerComponent");
  if (!spawner) throw unlike("cloud entity", "no effect spawner");
  const clouds = chunks.map(({ mesh, points }, i) => {
    const part = root.components.find((c: GameJson) => c?.$type === "entMeshComponent" && c.name?.$value === CLOUD_PARTS[i]);
    if (!part?.mesh?.DepotPath || !part.localTransform?.Position?.x || part.numInstances === undefined) throw unlike("cloud entity", `no ${CLOUD_PARTS[i]}`);
    part.mesh.DepotPath = resourcePath(mesh);
    part.meshAppearance.$value = "default";
    part.numInstances = instances(points);
    part.visualScale = { $type: "Vector3", X: 1, Y: 1, Z: 1 };
    // The game's clouds hang on a part that is left out here: ours stand on the entity itself.
    part.parentTransform = null;
    for (const axis of ["x", "y", "z"]) part.localTransform.Position[axis].Bits = 0;
    Object.assign(part.localTransform.Orientation, { i: 0, j: 0, k: 0, r: 1 });
    return part;
  });
  root.components = [spawner, ...clouds];
  root.resolvedDependencies = chunks.map(({ mesh }) => ({ DepotPath: resourcePath(mesh), Flags: "Soft" }));
  return out;
}

export interface CloudTemplates {
  texture: GameJson;
  mesh: GameJson;
  entity: GameJson;
}

/** One entity's cloud: its file, and the box all its points are in, from the level's middle. */
export interface Cloud {
  path: string;
  points: number;
  bounds: { min: Vec3; max: Vec3 };
}

/**
 * Packs the points of a level's objects into chunks, one object after another, each point where it
 * is in the level. A chunk's files are handed out as soon as it is full, so a large level is never
 * held whole: write what `add` answers before the next call, since the chunk is used again.
 */
export class CloudPacker {
  /** The entities so far; all of them after `end`. */
  readonly clouds: Cloud[] = [];
  /** How many points went in. */
  points = 0;
  chunks = 0;
  private readonly per: number;
  private readonly positions = new Float32Array(CHUNK_POINTS * 3);
  private readonly colors = new Float32Array(CHUNK_POINTS * 3);
  /** Points in the chunk being filled. */
  private held = 0;
  /** Their size: a chunk has one. */
  private size?: number;
  private waiting: Chunk[] = [];
  private min: Vec3 = [Infinity, Infinity, Infinity];
  private max: Vec3 = [-Infinity, -Infinity, -Infinity];

  constructor(
    private readonly levelId: string,
    private readonly templates: CloudTemplates,
  ) {
    this.per = worldSize(templates.mesh);
  }

  /** An object's points, turned `yaw` degrees counter-clockwise and put at its place. `size`: as `meshJson` has it. */
  *add(points: Omit<Points, "capped">, place: { position: Vec3; yaw: number }, size?: number): Generator<GameFile> {
    if (size !== this.size && this.held) yield* this.chunk();
    this.size = size;
    const turn = (place.yaw * Math.PI) / 180, cos = Math.cos(turn), sin = Math.sin(turn);
    for (let i = 0; i < points.count * 3; i += 3) {
      const x = points.positions[i], y = points.positions[i + 1], to = this.held * 3;
      this.positions[to] = x * cos - y * sin + place.position[0];
      this.positions[to + 1] = x * sin + y * cos + place.position[1];
      this.positions[to + 2] = points.positions[i + 2] + place.position[2];
      for (let a = 0; a < 3; a++) {
        const v = this.positions[to + a];
        if (v < this.min[a]) this.min[a] = v;
        if (v > this.max[a]) this.max[a] = v;
        this.colors[to + a] = points.colors[i + a];
      }
      this.points++;
      if (++this.held === CHUNK_POINTS) yield* this.chunk();
    }
  }

  /** The files of what is left: the last chunk, and the last entity. */
  *end(): Generator<GameFile> {
    if (this.held) yield* this.chunk();
    if (this.waiting.length) yield this.cloud();
  }

  private *chunk(): Generator<GameFile> {
    const paths = chunkPaths(this.levelId, this.chunks++), n = this.held, size = this.size;
    yield { path: paths.position, json: () => textureJson(this.templates.texture, chunkBytes(this.positions, n, this.per)) };
    yield { path: paths.color, json: () => textureJson(this.templates.texture, chunkBytes(this.colors, n)) };
    yield { path: paths.mesh, json: () => meshJson(this.templates.mesh, paths.position, paths.color, size) };
    this.waiting.push({ mesh: paths.mesh, points: n });
    this.held = 0;
    if (this.waiting.length === CLOUD_PARTS.length) yield this.cloud();
  }

  private cloud(): GameFile {
    const path = cloudPath(this.levelId, this.clouds.length), chunks = this.waiting;
    this.clouds.push({ path, points: chunks.reduce((sum, c) => sum + c.points, 0), bounds: { min: this.min, max: this.max } });
    this.waiting = [];
    this.min = [Infinity, Infinity, Infinity];
    this.max = [-Infinity, -Infinity, -Infinity];
    return { path, json: () => entityJson(this.templates.entity, chunks) };
  }
}
