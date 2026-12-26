// An object's points as the game's own kind of point cloud (docs/design.md, "The bake"): for each
// chunk of 262,144 points a texture of places, a texture of colours and a mesh that names the two,
// and one entity that draws them all. Everything here is WolvenKit's JSON, which REDbridge turns
// into game files.
//
// The files start as copies of the game's own, read from the author's game when the bake runs and
// passed in here as templates. None of them is kept in this repo. No VS Code and no files here.
import { CHUNK_POINTS, MOST_OBJECT_POINTS, chunkCount, hashText, pointCount, rgb } from "../points";
import { slug, type LevelObject, type Look } from "../model";
import { readGlb } from "../glb";
import { PointMaker, loadPictures, type PictureFile, type Pixels } from "../surface";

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
/** The cloud mesh is 64 quads, and the entity draws it this many times: 262,144 points. */
const INSTANCES = CHUNK_POINTS / 64;

/** WolvenKit's JSON of a game file. Its shape is the game's, checked where it is used. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GameJson = any;

/** An object's points in its own space, metres, Z up, at its size in the level; its place and turn are left to what places it. */
export interface Points {
  count: number;
  /** x, y, z a point. */
  positions: Float32Array;
  /** Red, green, blue a point, linear. */
  colors: Float32Array;
  /** The surface asked for more points than one object may have. */
  capped: boolean;
  /** What the author should know, a line each. */
  problems: string[];
}

/** The points the editor draws for this object, from its model file's bytes. */
export async function objectPoints(
  model: Uint8Array,
  object: Pick<LevelObject, "id" | "scale" | "density" | "color">,
  look: Pick<Look, "density" | "tint">,
  decode: (file: PictureFile) => Promise<Pixels>,
): Promise<Points> {
  const parts = readGlb(model);
  const problems = await loadPictures(parts, decode);
  const area = parts.reduce((sum, p) => sum + p.area, 0);
  const { count, capped } = pointCount(area * object.scale * object.scale, object.density ?? look.density);
  const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
  const maker = new PointMaker(parts, count, hashText(object.id), rgb(object.color ?? look.tint), positions, colors);
  while (maker.round());
  for (let i = 0; i < positions.length; i++) positions[i] *= object.scale;
  return { count, positions, colors, capped, problems };
}

/** Where a cloud's files go in the mod, as the game writes paths. */
export interface CloudPaths {
  entity: string;
  chunks: { mesh: string; position: string; color: string }[];
}

/** The folder of a level's files in the mod. */
export function levelFolder(levelId: string): string {
  return `mod\\edgespace\\${slug(levelId)}`;
}

export function cloudPaths(levelId: string, objectId: string, points: number): CloudPaths {
  const base = `${levelFolder(levelId)}\\${slug(objectId)}`;
  return {
    entity: `${base}.ent`,
    chunks: Array.from({ length: chunkCount(points) }, (_, i) => ({ mesh: `${base}_${i}.mesh`, position: `${base}_${i}_position.xbm`, color: `${base}_${i}_color.xbm` })),
  };
}

/**
 * One chunk of three-number points as a texture's bytes. The game draws a texture's every point,
 * so a chunk that is not full repeats its own from the start, as the game's own clouds do.
 */
export function chunkBytes(values: Float32Array, chunk: number): Uint8Array {
  const first = chunk * CHUNK_POINTS, n = Math.min(CHUNK_POINTS, values.length / 3 - first);
  if (!(n > 0)) throw new Error(`There is no chunk ${chunk} in ${values.length / 3} points`);
  const out = new Uint8Array(CHUNK_POINTS * POINT_BYTES);
  const view = new DataView(out.buffer);
  for (let i = 0; i < CHUNK_POINTS; i++) {
    const from = (first + (i % n)) * 3, to = i * POINT_BYTES;
    view.setFloat32(to, values[from], true);
    view.setFloat32(to + 4, values[from + 1], true);
    view.setFloat32(to + 8, values[from + 2], true);
    view.setFloat32(to + 12, 1, true);
  }
  return out;
}

const unlike = (what: string, why: string): Error => new Error(`The game's ${what} is not as this version of EDGEspace knows it (${why}), so nothing was baked from it.`);
const copy = (json: GameJson): GameJson => structuredClone(json);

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

/** The cloud mesh with its default look's material naming our two textures. */
export function meshJson(template: GameJson, position: string, color: string): GameJson {
  const out = copy(template);
  const root = out?.Data?.RootChunk;
  if (root?.$type !== "CMesh") throw unlike("cloud mesh", "not a mesh");
  // The look an entity asks for as "default", its material's name, and that material's place in the list.
  const look = root.appearances?.map((a: GameJson) => a?.Data).find((a: GameJson) => a?.name?.$value === "default");
  const entry = root.materialEntries?.find((m: GameJson) => m?.name?.$value === look?.chunkMaterials?.[0]?.$value);
  if (!entry?.isLocalInstance) throw unlike("cloud mesh", "no default look");
  // The JSON holds each material twice, in the list and in the raw buffer: both are changed.
  const buffer = root.localMaterialBuffer;
  const listed = buffer?.materials?.[entry.index], raw = buffer?.rawData?.Data?.Files?.[entry.index]?.RootChunk;
  let changed = 0;
  for (const material of [listed, raw]) {
    let here = 0;
    for (const value of material?.values ?? []) {
      for (const [name, to] of [["WorldPosTex", position], ["WorldColorTex", color]]) {
        if (!value[name]?.DepotPath) continue;
        value[name].DepotPath = resourcePath(to);
        here++;
      }
    }
    if (material && here !== 2) throw unlike("cloud mesh", "no textures in its material");
    changed += here;
  }
  if (!changed) throw unlike("cloud mesh", "no material");
  return out;
}

const resourcePath = (path: string): GameJson => ({ $type: "ResourcePath", $storage: "string", $value: path });

/**
 * The entity that draws an object's chunks: the game's own, with only its effect spawner and one
 * cloud part a chunk left in it, each at the entity's own place and at size 1.
 */
export function entityJson(template: GameJson, meshes: string[]): GameJson {
  if (!meshes.length || meshes.length > CLOUD_PARTS.length) throw new Error(`One object has 1 to ${CLOUD_PARTS.length} chunks, not ${meshes.length}`);
  const out = copy(template);
  const root = out?.Data?.RootChunk;
  if (root?.$type !== "entEntityTemplate" || !Array.isArray(root.components)) throw unlike("cloud entity", "not an entity");
  const spawner = root.components.find((c: GameJson) => c?.$type === "entEffectSpawnerComponent");
  if (!spawner) throw unlike("cloud entity", "no effect spawner");
  const clouds = meshes.map((mesh, i) => {
    const part = root.components.find((c: GameJson) => c?.$type === "entMeshComponent" && c.name?.$value === CLOUD_PARTS[i]);
    if (!part?.mesh?.DepotPath || !part.localTransform?.Position?.x || part.numInstances === undefined) throw unlike("cloud entity", `no ${CLOUD_PARTS[i]}`);
    part.mesh.DepotPath = resourcePath(mesh);
    part.meshAppearance.$value = "default";
    part.numInstances = INSTANCES;
    part.visualScale = { $type: "Vector3", X: 1, Y: 1, Z: 1 };
    // The game's clouds hang on a part that is left out here: ours stand on the entity itself.
    part.parentTransform = null;
    for (const axis of ["x", "y", "z"]) part.localTransform.Position[axis].Bits = 0;
    Object.assign(part.localTransform.Orientation, { i: 0, j: 0, k: 0, r: 1 });
    return part;
  });
  root.components = [spawner, ...clouds];
  root.resolvedDependencies = meshes.map((mesh) => ({ DepotPath: resourcePath(mesh), Flags: "Soft" }));
  return out;
}

export interface CloudTemplates {
  texture: GameJson;
  mesh: GameJson;
  entity: GameJson;
}

/** A game file to write: its path in the mod, and its JSON, made when asked for (a texture's is 5.6 MB). */
export interface GameFile {
  path: string;
  json: () => GameJson;
}

/** All the files of an object's cloud; none for an object without points. */
export function cloudFiles(levelId: string, objectId: string, points: Points, templates: CloudTemplates): GameFile[] {
  if (points.count > MOST_OBJECT_POINTS) throw new Error(`One object has at most ${MOST_OBJECT_POINTS} points, not ${points.count}`);
  if (!points.count) return [];
  const paths = cloudPaths(levelId, objectId, points.count);
  const files: GameFile[] = [];
  paths.chunks.forEach((c, i) => {
    files.push({ path: c.position, json: () => textureJson(templates.texture, chunkBytes(points.positions, i)) });
    files.push({ path: c.color, json: () => textureJson(templates.texture, chunkBytes(points.colors, i)) });
    files.push({ path: c.mesh, json: () => meshJson(templates.mesh, c.position, c.color) });
  });
  files.push({ path: paths.entity, json: () => entityJson(templates.entity, paths.chunks.map((c) => c.mesh)) });
  return files;
}
