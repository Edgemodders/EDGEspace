// The piece of world that places a level: a streaming sector with every part of the level in it and
// the area that turns the darkness on, and the block that adds the sector to the world. REDbridge's
// `sector.build` makes the sector from a list of parts; what a level needs beside that is changed
// here in its JSON. Pure.
import type { Vec3 } from "../model";
import { cname, copy, resourcePath, unlike, type GameJson } from "./files";

/** The game's sector whose environment area ours is copied from: the smallest of the base game's with an area of a priority that ours was seen to work at. */
export const AREA_SOURCE = "base\\worlds\\03_night_city\\_compiled\\default\\exterior_1_0_0_5.streamingsector";
/** The game's own areas stop at 7, and one of 20 was passed over without a word (the spike, 2026-12-18). */
const PRIORITY = 7;
/** Handle ids of the parts written in here start above any the file has. */
const FIRST_HANDLE = 100000;

/** A part of the level, placed from the level's own middle. `sees` is how far it must be drawn from. */
export interface Part {
  id: string;
  kind: "mesh" | "entity";
  resource: string;
  position: Vec3;
  /** Degrees about Z, counter-clockwise seen from above, as the level's. */
  yaw: number;
  scale: Vec3;
  /** An entity's box in its own space: REDbridge reads a mesh's itself. */
  bounds?: { min: Vec3; max: Vec3 };
}

/** The scene REDbridge's `sector.build` takes, with every part at its place in the world. */
export function levelScene(name: string, spot: Vec3, parts: Part[], sees: number): object {
  return {
    format: 1,
    name,
    objects: parts.map((p) => {
      const half = (p.yaw * Math.PI) / 360;
      return {
        id: p.id,
        kind: p.kind,
        resource: p.resource,
        appearance: "default",
        ref: `edgespace/${name}/${p.id}`,
        ...(p.bounds ? { bounds: p.bounds } : {}),
        transform: { position: p.position.map((v, i) => v + spot[i]), rotation: [0, 0, Math.sin(half), Math.cos(half)], scale: p.scale },
        // For a mesh this is also the distance the game hides it at.
        streaming: { primary: sees, secondary: sees },
      };
    }),
  };
}

/** A part of a file with handle ids of its own, those it names inside itself too. */
function renumbered(json: GameJson, next: () => number): GameJson {
  const ids = new Map<string, string>();
  const walk = (v: GameJson): GameJson => {
    if (!v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(walk);
    const out: GameJson = {};
    for (const [key, x] of Object.entries(v)) {
      if (key === "HandleId" || key === "HandleRefId") {
        const was = String(x);
        if (!ids.has(was)) ids.set(was, String(next()));
        out[key] = ids.get(was);
      } else out[key] = walk(x);
    }
    return out;
  };
  return walk(json);
}

/** The box an area's outline makes in its own space: a count, that many points of x, y, z and 1, and the height over them. */
export function outlineBox(base64: string): { min: Vec3; max: Vec3; corners: number } {
  const bytes = Buffer.from(base64, "base64"), corners = bytes.length >= 4 ? bytes.readUInt32LE(0) : 0;
  if (!corners || bytes.length !== 8 + corners * 16) throw unlike("environment area", "another outline");
  const min: Vec3 = [Infinity, Infinity, Infinity], max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < corners; i++) {
    for (let a = 0; a < 3; a++) {
      const v = bytes.readFloatLE(4 + i * 16 + a * 4);
      min[a] = Math.min(min[a], v);
      max[a] = Math.max(max[a], v);
    }
  }
  max[2] = min[2] + bytes.readFloatLE(4 + corners * 16);
  return { min, max, corners };
}

export interface Darkness {
  /** The game sector AREA_SOURCE, as JSON. */
  template: GameJson;
  /** The level's environment: its path, and the file's JSON, whose settings are written into the area too. */
  environment: string;
  settings: GameJson;
  /** The box it works in, from the level's middle, metres. */
  box: { min: Vec3; max: Vec3 };
}

/** The area's node and its entry in the sector: the game's own, stretched over the level's box by the entry's scale, as the game does with it. */
function darknessArea(d: Darkness, spot: Vec3, next: () => number): { node: GameJson; entry: GameJson } {
  const root = d.template?.Data?.RootChunk;
  const isArea = (n: GameJson): boolean => n?.Data?.$type === "worldTriggerAreaNode" && n.Data.notifiers?.length === 1 && n.Data.notifiers[0]?.Data?.$type === "worldEnvAreaNotifier";
  const at = root?.nodes?.findIndex(isArea) ?? -1;
  const found = root?.nodeData?.Data?.find((e: GameJson) => Number(e.nodeIdx) === at);
  if (at < 0 || !found) throw unlike("environment area", "no such area");
  const node = renumbered(copy(root.nodes[at]), next), data = node.Data;
  const buffer = data.outline?.Data?.buffer;
  const shape = outlineBox(typeof buffer === "string" ? buffer : "");
  const size = shape.max.map((v, i) => v - shape.min[i]);
  if (shape.corners !== 4 || size.some((s) => !(s > 0))) throw unlike("environment area", "another outline");
  const settings = d.settings?.Data?.RootChunk?.renderAreaSettings?.areaParameters;
  const notifier = data.notifiers[0].Data;
  if (!Array.isArray(settings) || !Array.isArray(notifier.params?.areaParameters)) throw unlike("environment area", "no settings");
  data.debugName = cname("edgespace_darkness");
  data.sourcePrefabHash = "0";
  // Seen to work with the file named and its settings here as well; with the file alone it was not tried.
  notifier.env = { DepotPath: resourcePath(d.environment), Flags: "Default" };
  notifier.params.areaParameters = renumbered(copy(settings), next);
  Object.assign(notifier, { priority: PRIORITY, isEnabled: 1, blendTimeIn: 1, blendTimeOut: 1, horizontalFadeDistance: 0, verticalFadeDistance: 0 });

  const scale = size.map((s, i) => (d.box.max[i] - d.box.min[i]) / s);
  const position = spot.map((v, i) => v + d.box.min[i] - shape.min[i] * scale[i]);
  const entry = copy(found);
  Object.assign(entry, {
    dataGroup: "Base",
    nodeFlags: "FLAG_AllowForceStreamIn, FLAG_Building",
    globalNodeId: { $type: "worldGlobalNodeID", hash: "0" },
    proxyMeshId: { $type: "worldGlobalNodeID", hash: "0" },
    patchedNode: { $type: "NodeRef", $storage: "uint64", $value: "0" },
    transform: { $type: "Transform", orientation: { $type: "Quaternion", i: 0, j: 0, k: 0, r: 1 }, position: { $type: "Vector4", W: 0, X: position[0], Y: position[1], Z: position[2] } },
    scale: vector3(scale as Vec3),
  });
  return { node, entry };
}

const vector3 = ([X, Y, Z]: Vec3 | number[]): GameJson => ({ $type: "Vector3", X, Y, Z });

/**
 * The built sector with the darkness in it, and every part loaded by one rule: V within `range` of
 * the level's middle. By REDbridge's own rule a part loads by its distance to V, and the sun of a
 * large level would never be near enough.
 */
export function levelSector(built: GameJson, spot: Vec3, range: number, darkness: Darkness): GameJson {
  const out = copy(built);
  const root = out?.Data?.RootChunk, entries = root?.nodeData?.Data;
  if (root?.$type !== "worldStreamingSector" || !Array.isArray(root.nodes) || !Array.isArray(entries)) throw new Error("REDbridge's sector is not as this version of EDGEspace knows it");
  let id = FIRST_HANDLE;
  const area = darknessArea(darkness, spot, () => id++);
  area.entry.nodeIdx = String(root.nodes.length);
  root.nodes.push(area.node);
  entries.push(area.entry);
  for (const e of entries) {
    for (const point of ["streamingRefPoint", "secondaryRefPointPosition", "preboostStreamingRefPoint"]) e[point] = vector3(spot);
    e.streamingDistance = range;
    e.secondaryRefPointDistance = range;
  }
  // WolvenKit's reader lists the entries here a second time; the writer goes by the ones above.
  root.persistentNodes = [];
  return out;
}

/** The built block, naming the level's sector at its own path, with the box in which the game looks at it. */
export function levelBlock(built: GameJson, sector: string, spot: Vec3, range: number): GameJson {
  const out = copy(built);
  const descriptor = out?.Data?.RootChunk?.descriptors?.[0];
  if (out?.Data?.RootChunk?.$type !== "worldStreamingBlock" || !descriptor?.data?.DepotPath || !descriptor.streamingBox) throw new Error("REDbridge's streaming block is not as this version of EDGEspace knows it");
  descriptor.data.DepotPath = resourcePath(sector);
  const corner = (by: number): GameJson => ({ $type: "Vector4", W: 1, X: spot[0] + by, Y: spot[1] + by, Z: spot[2] + by });
  descriptor.streamingBox = { ...descriptor.streamingBox, Min: corner(-range - 100), Max: corner(range + 100) };
  return out;
}

/** What the app in the game needs to know of a baked level (packs/edgespace/apps/edgespace/levels.mjs reads it). */
export interface LevelInfo {
  /** This note's own format, not the level file's. */
  format: 1;
  id: string;
  name: string;
  spot: Vec3;
  /** How near its spot V is in the level, metres. */
  range: number;
  /** The solid ground's entity, and the size of its box: the app stands V on one until the world has loaded. */
  ground: { entity: string; box: [number, number] };
  /** Where V comes in: from the level's middle, metres, and degrees counter-clockwise from +Y. */
  arrival: { name: string; position: Vec3; yaw: number };
}

/**
 * ArchiveXL's file that adds the block to the world. The level's note for the app stands in it as a
 * comment, which ArchiveXL passes over: one file, so the two never part. Plain ASCII, so that no
 * letter in a name can end the line.
 */
export function levelXl(info: LevelInfo, block: string): string {
  const note = JSON.stringify(info).replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  return `# Written by EDGEspace: adds a level to the world.\n# edgespace-level: ${note}\nstreaming:\n  blocks:\n    - ${block}\n`;
}
