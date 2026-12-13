// The EDGE Library for levels, by EDGEbuilder's shared rules
// (https://edgemodders.github.io/EDGEbuilder/library.html#shared-rules), as EDGEhack keeps its
// quickhacks there (its src/library.ts, MIT; the root, the folders and the came-from note are the
// same code in every EDGE tool). No VS Code here, so the tests use it as it is.
//
// One root for every EDGE tool, in %APPDATA%\EDGE\library.json; the folders under it are the
// modder's. A level is an item <name>.edgespace.asset\ with asset.json (format, id, name, kind
// "edgespace", main, version) and source\raw\edgespace\<name>\<name>.edgespace.json, its models
// folder beside the level file: the Desk's shape, so Add to Library is a copy. asset.json's id is
// made once and kept, so adding the same level again finds its item. A project that takes an item
// notes it in source/library.json, the came-from note every tool writes the same way.
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { ITEM_KIND, ITEM_SUFFIX, ItemAsset, DeskItem, mainOf, newAssetId, readAsset, readItemFolder, writeAsset } from "./desk";
import { copyLevel, fileIdOf, isInside, readLevelFile } from "./levelFiles";

const ITEM_ENDING = /\.(asset|bake)$/i;

// ---- the root

/** Where the EDGE tools keep the Library's root: `%APPDATA%\EDGE\library.json`, `{ "root": ... }`. EDGE_LIBRARY_CONFIG for tests. */
export function libraryConfigFile(env: NodeJS.ProcessEnv = process.env): string {
  if (env.EDGE_LIBRARY_CONFIG) return env.EDGE_LIBRARY_CONFIG;
  return path.join(env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming"), "EDGE", "library.json");
}

export function readLibraryRoot(file = libraryConfigFile()): string | undefined {
  try {
    const root = (JSON.parse(fs.readFileSync(file, "utf8")) as { root?: unknown }).root;
    return typeof root === "string" && root.trim() ? root.trim() : undefined;
  } catch {
    return undefined;
  }
}

/** Makes the root folder and records it for every EDGE tool, keeping any other fields the file has. */
export function writeLibraryRoot(root: string, file = libraryConfigFile()): string {
  root = path.resolve(root);
  fs.mkdirSync(root, { recursive: true });
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    // the first tool to set it
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ ...data, root }, null, 2));
  return root;
}

/** The player's Documents folder, wherever Windows keeps it (OneDrive or another drive), else the usual place. */
function documentsFolder(): string {
  const fallback = path.join(os.homedir(), "Documents");
  if (process.platform !== "win32") return fallback;
  try {
    const out = execFileSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "Personal"], { encoding: "utf8", windowsHide: true, timeout: 5000 });
    const m = /Personal\s+REG_(?:EXPAND_)?SZ\s+(.+)/.exec(out);
    if (!m) return fallback;
    return m[1].trim().replace(/%([^%]+)%/g, (all, name: string) => process.env[name] ?? all);
  } catch {
    return fallback;
  }
}

/** The Library folder offered the first time: `Documents\EDGE Library`. */
export function suggestedLibraryRoot(): string {
  return path.join(documentsFolder(), "EDGE Library");
}

/** The modder's folders under the root, with `/`, leaving out items and hidden folders. */
export function libraryFolders(root: string, cap = 2000): string[] {
  const found: string[] = [];
  const walk = (dir: string, rel: string, depth: number): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (found.length >= cap) return;
      if (!e.isDirectory() || e.name.startsWith(".") || ITEM_ENDING.test(e.name)) continue;
      const child = rel ? `${rel}/${e.name}` : e.name;
      found.push(child);
      if (depth < 16) walk(path.join(dir, e.name), child, depth + 1);
    }
  };
  walk(root, "", 0);
  return found.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

/** A folder under the root as the modder typed it, with `/`; throws on what could leave the root. "" is the root. */
export function safeFolder(folder: string | undefined): string {
  const parts = (folder ?? "").split(/[\\/]+/).filter((p) => p !== "");
  for (const p of parts) {
    if (p === "." || p === "..") throw new Error(`A Library folder cannot go through "${p}": ${folder}`);
    if (/[<>:"|?*\u0000-\u001f]/.test(p) || /[. ]$/.test(p)) throw new Error(`Not a folder name: "${p}"`);
    if (ITEM_ENDING.test(p)) throw new Error(`"${p}" is a Library item, not a folder.`);
  }
  return parts.join("/");
}

// ---- items

export interface LibraryItem extends DeskItem {
  /** The item's folder under the root, with `/`. */
  rel: string;
  /** The folder it sits in under the root, with `/`; "" for the root. */
  place: string;
}

const toRel = (root: string, p: string): string => path.relative(root, p).split(path.sep).join("/");

function readItem(root: string, folder: string): LibraryItem | undefined {
  const item = readItemFolder(folder);
  if (!item) return undefined;
  const rel = toRel(root, folder);
  return { ...item, rel, place: rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "" };
}

/** Every level in the Library, by folder then name. Other kinds and other tools' items are passed over. */
export function libraryItems(root: string, cap = 5000): LibraryItem[] {
  const out: LibraryItem[] = [];
  const walk = (dir: string, depth: number): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (out.length >= cap || !e.isDirectory() || e.name.startsWith(".")) continue;
      const full = path.join(dir, e.name);
      if (e.name.toLowerCase().endsWith(ITEM_SUFFIX)) {
        const item = readItem(root, full);
        if (item) out.push(item);
      } else if (!ITEM_ENDING.test(e.name) && depth < 16) walk(full, depth + 1);
    }
  };
  walk(root, 0);
  return out.sort((a, b) => a.place.localeCompare(b.place, undefined, { sensitivity: "base" }) || a.asset.name.localeCompare(b.asset.name, undefined, { sensitivity: "base" }));
}

/** The item a level file belongs to, when it is in the Library. */
export function itemOfFile(root: string | undefined, file: string): LibraryItem | undefined {
  if (!root || !isInside(path.resolve(file), path.resolve(root))) return undefined;
  for (let dir = path.dirname(path.resolve(file)); isInside(dir, root) && dir !== path.resolve(root); dir = path.dirname(dir)) {
    if (dir.toLowerCase().endsWith(ITEM_SUFFIX)) return readItem(root, dir);
  }
  return undefined;
}

export function itemById(root: string, id: string): LibraryItem | undefined {
  return libraryItems(root).find((i) => i.asset.id === id);
}

/** Thrown when an item for the same level is there and replacing it was not asked for. */
export class LibraryItemExists extends Error {
  constructor(readonly item: LibraryItem) {
    super(`The Library already has ${item.asset.name}, in ${item.place || "its root"}.`);
  }
}

export interface AddSource {
  /** The level file; its models folder goes with it. */
  file: string;
  /** The item's id when the level came from the Library (a Desk copy, or a project's came-from note). */
  assetId?: string;
  name?: string;
}

/**
 * Add to Library: the level and its models as an item in `folder`. The same level again (by its
 * asset id) replaces the Library's copy where it is, raising its version, only with `replace`.
 */
export function addToLibrary(root: string, folder: string, source: AddSource, opts: { replace?: boolean } = {}): { item: LibraryItem; replaced: boolean } {
  const existing = source.assetId ? itemById(root, source.assetId) : undefined;
  if (existing && !opts.replace) throw new LibraryItemExists(existing);
  const { level, error } = readLevelFile(source.file);
  if (!level) throw new Error(`${path.basename(source.file)} cannot be read: ${error}`);
  const fileId = fileIdOf(source.file);
  const name = (source.name ?? level.name).trim() || fileId;
  let target: string;
  let asset: ItemAsset;
  if (existing) {
    target = existing.folder;
    // The item's content is replaced whole, as the modder asked: a renamed level leaves no old file.
    fs.rmSync(path.join(target, "source"), { recursive: true, force: true });
    asset = { ...existing.asset, name, main: mainOf(fileId), version: existing.asset.version + 1 };
  } else {
    const parent = path.join(root, ...safeFolder(folder).split("/").filter(Boolean));
    target = path.join(parent, `${fileId}${ITEM_SUFFIX}`);
    for (let n = 2; fs.existsSync(target); n++) target = path.join(parent, `${fileId}_${n}${ITEM_SUFFIX}`);
    asset = { format: 1, id: source.assetId ?? newAssetId(), name, kind: ITEM_KIND, main: mainOf(fileId), version: 1 };
  }
  copyLevel(source.file, path.join(target, ...asset.main.split("/")));
  writeAsset(target, asset);
  return { item: readItem(root, target)!, replaced: !!existing };
}

// ---- the came-from note

/** One item of a project's `source/library.json`. Other tools' items are kept as they are. */
export interface NoteItem {
  id?: string;
  kind: string;
  path: string;
  version?: number;
  added: string;
  by: string;
  files: string[];
  [more: string]: unknown;
}

const noteFile = (projectDir: string) => path.join(projectDir, "source", "library.json");

export function readNote(projectDir: string): { format: 1; items: NoteItem[] } {
  try {
    const data = JSON.parse(fs.readFileSync(noteFile(projectDir), "utf8"));
    if (Array.isArray(data?.items)) return { ...data, format: 1, items: data.items };
  } catch {
    // none yet, or not readable: a new one is written
  }
  return { format: 1, items: [] };
}

/** EDGEspace's entry for a project's level, when it came from the Library or went to it. */
export function noteOfLevel(projectDir: string, levelFile: string): NoteItem | undefined {
  const rel = toRel(projectDir, levelFile);
  return readNote(projectDir).items.find((i) => i.by === "edgespace" && i.kind === ITEM_KIND && i.files[0] === rel);
}

/** Notes that a project's level is the Library item's, at its version: other entries are kept, this one's replaced. */
export function noteLevel(projectDir: string, levelFile: string, item: Pick<LibraryItem, "asset" | "folder">, root: string): NoteItem {
  const rel = toRel(projectDir, levelFile);
  const entry: NoteItem = { id: item.asset.id, kind: ITEM_KIND, path: toRel(root, item.folder), version: item.asset.version, added: new Date().toISOString(), by: "edgespace", files: [rel] };
  const note = readNote(projectDir);
  note.items = [...note.items.filter((i) => !(i.by === "edgespace" && i.kind === ITEM_KIND && (i.id === entry.id || i.files[0] === rel))), entry];
  fs.mkdirSync(path.dirname(noteFile(projectDir)), { recursive: true });
  fs.writeFileSync(noteFile(projectDir), JSON.stringify(note, null, 2));
  return entry;
}

export { readAsset };
