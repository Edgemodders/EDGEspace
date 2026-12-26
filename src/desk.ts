// The Desk: levels being worked on outside any project, in %LOCALAPPDATA%\EDGEspace\desk. Each is a
// folder in the EDGE Library's item shape, <name>.edgespace.asset\ with asset.json and
// source\raw\edgespace\<name>\<name>.edgespace.json, its models folder beside the level file, so
// Add to Library is a copy. The shape and the rules follow EDGEhack's Desk (its src/desk.ts, MIT).
// No VS Code here, so the tests use it as it is.
import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { LEVEL_ENDING, LevelFile, newLevel, serialize, slug } from "./model";
import { LEVELS_PLACE, copyLevel, readLevelFile } from "./levelFiles";

/** The Desk's folder: EDGESPACE_DESK when set (tests), else %LOCALAPPDATA%\EDGEspace\desk. */
export function deskRoot(env: NodeJS.ProcessEnv = process.env): string {
  if (env.EDGESPACE_DESK) return env.EDGESPACE_DESK;
  return path.join(env.LOCALAPPDATA ?? path.join(os.homedir(), ".local", "share"), "EDGEspace", "desk");
}

/** The kind EDGEspace's items carry in the EDGE Library, and the ending of their folders. */
export const ITEM_KIND = "edgespace";
export const ITEM_SUFFIX = ".edgespace.asset";

/** The shared fields of an EDGE Library item (EDGEbuilder's docs/library.md, "Items"). */
export interface ItemAsset {
  format: 1;
  /** Made once, never changed: the same level again finds its item by it. */
  id: string;
  name: string;
  kind: typeof ITEM_KIND;
  /** The level file, from the item's folder, with `/`. */
  main: string;
  /** Raised by each save. */
  version: number;
  [more: string]: unknown;
}

export interface DeskItem {
  /** The item's folder. */
  folder: string;
  /** The level file. */
  file: string;
  asset: ItemAsset;
  /** When the level was last written, for newest first. */
  modified: number;
  /** Undefined when the file cannot be read as a level; `error` then says why. */
  level?: LevelFile;
  error?: string;
}

/** Where an item's level file is, from the item's folder, with `/`. */
export const mainOf = (fileId: string): string => [...LEVELS_PLACE, fileId, `${fileId}${LEVEL_ENDING}`].join("/");

export const newAssetId = (): string => crypto.randomBytes(8).toString("hex");

export function writeAsset(folder: string, asset: ItemAsset): void {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "asset.json"), `${JSON.stringify(asset, null, 2)}\n`);
}

/** An item folder's asset.json, when it is one of EDGEspace's. */
export function readAsset(folder: string): ItemAsset | undefined {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(folder, "asset.json"), "utf8")) as Partial<ItemAsset>;
    if (a.kind !== ITEM_KIND || typeof a.id !== "string" || typeof a.main !== "string") return undefined;
    return { ...a, format: 1, version: Number(a.version) || 1, name: typeof a.name === "string" ? a.name : path.basename(folder).slice(0, -ITEM_SUFFIX.length) } as ItemAsset;
  } catch {
    return undefined;
  }
}

/** One item folder read, or nothing when it is not a level's. */
export function readItemFolder(folder: string): DeskItem | undefined {
  const asset = readAsset(folder);
  if (!asset) return undefined;
  const file = path.join(folder, ...asset.main.split("/"));
  const rel = path.relative(folder, file);
  if (rel.startsWith("..") || path.isAbsolute(rel) || !fs.existsSync(file)) return undefined;
  const { level, error } = readLevelFile(file);
  return { folder, file, asset, modified: fs.statSync(file).mtimeMs, level, error };
}

/** True when a file is on the Desk. */
export function onDesk(file: string, root = deskRoot()): boolean {
  const rel = path.relative(root, file);
  return !!rel && !rel.startsWith("..") && !path.isAbsolute(rel);
}

/** The Desk's levels, newest first. */
export function deskItems(root = deskRoot()): DeskItem[] {
  let names: string[];
  try {
    names = fs.readdirSync(root);
  } catch {
    return [];
  }
  const out: DeskItem[] = [];
  for (const name of names) {
    if (!name.toLowerCase().endsWith(ITEM_SUFFIX)) continue;
    const item = readItemFolder(path.join(root, name));
    if (item) out.push(item);
  }
  return out.sort((a, b) => b.modified - a.modified || a.folder.localeCompare(b.folder));
}

const folderOf = (root: string, fileId: string): string => path.join(root, `${fileId}${ITEM_SUFFIX}`);

/** What is wrong with a new level's name on the Desk, in words, or undefined when it can be used. */
export function deskNameProblem(root: string, name: string): string | undefined {
  if (!name.trim()) return "A level needs a name.";
  if (!/[a-z0-9]/i.test(name)) return "The name needs at least one letter from A to Z or a digit: the level's id and file name come from them.";
  const id = slug(name.trim());
  if (fs.existsSync(folderOf(root, id))) return `The Desk already has ${id}. Choose another name, or open that one.`;
  return undefined;
}

/** Makes a new level on the Desk. Throws what deskNameProblem says. */
export function newDeskLevel(root: string, name: string): DeskItem {
  const problem = deskNameProblem(root, name);
  if (problem) throw new Error(problem);
  const level = newLevel(name.trim());
  const folder = folderOf(root, level.id);
  const asset: ItemAsset = { format: 1, id: newAssetId(), name: level.name, kind: ITEM_KIND, main: mainOf(level.id), version: 1 };
  const file = path.join(folder, ...asset.main.split("/"));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, serialize(level));
  writeAsset(folder, asset);
  return { folder, file, asset, modified: fs.statSync(file).mtimeMs, level };
}

/** A free name for a copy: "<name> copy", then "<name> copy 2" and so on. */
export function copyName(root: string, name: string): string {
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? `${name} copy` : `${name} copy ${n}`;
    if (!deskNameProblem(root, candidate)) return candidate;
  }
}

/** A copy of a Desk level under another name, so another id, with its models. Its spot in the game's world stays the first one's. */
export function duplicateDeskLevel(root: string, item: DeskItem, name: string): DeskItem {
  if (!item.level) throw new Error(item.error ?? "This level cannot be read.");
  const problem = deskNameProblem(root, name);
  if (problem) throw new Error(problem);
  const id = slug(name.trim());
  const folder = folderOf(root, id);
  const asset: ItemAsset = { format: 1, id: newAssetId(), name: name.trim(), kind: ITEM_KIND, main: mainOf(id), version: 1 };
  const file = path.join(folder, ...asset.main.split("/"));
  copyLevel(item.file, file, ({ spot: _spot, ...level }) => ({ ...level, id, name: name.trim() }));
  writeAsset(folder, asset);
  return readItemFolder(folder)!;
}

/**
 * After a save of a level in an item (on the Desk or in the Library): raises the item's version
 * in its asset.json, as the shared rules ask for each change, and keeps its name the level's.
 * Quiet when the file is in no item.
 */
export function savedInItem(file: string, name: string | undefined): void {
  let dir = path.dirname(path.resolve(file));
  for (let i = 0; i < 8 && !dir.toLowerCase().endsWith(ITEM_SUFFIX); i++) {
    const up = path.dirname(dir);
    if (up === dir) return;
    dir = up;
  }
  const asset = dir.toLowerCase().endsWith(ITEM_SUFFIX) ? readAsset(dir) : undefined;
  if (!asset) return;
  try {
    writeAsset(dir, { ...asset, version: asset.version + 1, ...(name?.trim() ? { name: name.trim() } : {}) });
  } catch {
    // A folder that cannot be written is the modder's to fix; the level itself was saved.
  }
}

/**
 * Copy to the Desk: a level from the Library or a project, with its models. From the Library the
 * copy keeps the item's asset id, so Add to Library from the Desk later updates that item. A Desk
 * copy already there is replaced only with `replace`; without it, `exists` names it.
 */
export function deskCopy(root: string, from: { file: string; asset?: Pick<ItemAsset, "id" | "name" | "version"> }, fileId: string, opts: { replace?: boolean } = {}): { item?: DeskItem; exists?: DeskItem } {
  const folder = folderOf(root, fileId);
  if (fs.existsSync(folder)) {
    const there = readItemFolder(folder);
    if (!opts.replace) return { exists: there ?? { folder, file: path.join(folder, ...mainOf(fileId).split("/")), asset: { format: 1, id: "", name: fileId, kind: ITEM_KIND, main: mainOf(fileId), version: 1 }, modified: 0 } };
    fs.rmSync(path.join(folder, "source"), { recursive: true, force: true });
  }
  const { level } = readLevelFile(from.file);
  const asset: ItemAsset = { format: 1, id: from.asset?.id ?? newAssetId(), name: from.asset?.name ?? level?.name ?? fileId, kind: ITEM_KIND, main: mainOf(fileId), version: from.asset?.version ?? 1 };
  const file = path.join(folder, ...asset.main.split("/"));
  copyLevel(from.file, file);
  writeAsset(folder, asset);
  return { item: readItemFolder(folder) };
}
