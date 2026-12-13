// A level on disk: its file and the `models` folder beside it, which travels with it wherever it
// is copied (the Desk, a project, the Library). No VS Code here, so the tests use it as it is.
import * as fs from "node:fs";
import * as path from "node:path";
import { LEVEL_ENDING, LevelFile, MarkerKind, parseLevel, serialize } from "./model";

/** Where a level's models are kept, beside its file. */
export const MODELS_FOLDER = "models";

/** Where a level sits under a project's or a Library item's `source` folder: `raw/edgespace/<name>/<name>.edgespace.json`. */
export const LEVELS_PLACE = ["source", "raw", "edgespace"];

export function isLevelFile(file: string): boolean {
  return file.toLowerCase().endsWith(LEVEL_ENDING);
}

/** A level file's name without its ending: it names the level's folder too. */
export function fileIdOf(file: string): string {
  return path.basename(file).slice(0, -LEVEL_ENDING.length);
}

export function modelsDir(levelFile: string): string {
  return path.join(path.dirname(levelFile), MODELS_FOLDER);
}

/** True when `child` is `parent` or inside it. */
export function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

/** A level file read: the level, or what is wrong with it. */
export function readLevelFile(file: string): { level?: LevelFile; error?: string } {
  try {
    return parseLevel(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** The GLB files in a level's models folder, by name, as paths relative to the level file with `/`. */
export function modelFiles(levelFile: string): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(modelsDir(levelFile));
  } catch {
    return [];
  }
  return names
    .filter((n) => n.toLowerCase().endsWith(".glb"))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((n) => `${MODELS_FOLDER}/${n}`);
}

/**
 * Copies a model file into a level's models folder and answers its path relative to the level
 * file. A file already in that folder is left where it is; a name taken by another file gets a
 * number.
 */
export function keepModel(levelFile: string, modelFile: string): string {
  const dir = modelsDir(levelFile);
  const full = path.resolve(modelFile);
  if (path.dirname(full).toLowerCase() === path.resolve(dir).toLowerCase()) return `${MODELS_FOLDER}/${path.basename(full)}`;
  fs.mkdirSync(dir, { recursive: true });
  const ext = path.extname(full), base = path.basename(full, ext);
  let name = `${base}${ext}`;
  for (let n = 2; fs.existsSync(path.join(dir, name)); n++) {
    if (sameBytes(path.join(dir, name), full)) return `${MODELS_FOLDER}/${name}`;
    name = `${base}_${n}${ext}`;
  }
  fs.copyFileSync(full, path.join(dir, name));
  return `${MODELS_FOLDER}/${name}`;
}

function sameBytes(a: string, b: string): boolean {
  try {
    return fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
}

/**
 * Copies a level to another place: its file (changed by `change` when given, such as a new id and
 * name) and its models folder. Models already at the target are replaced, so the copy is the
 * level as it is now.
 */
export function copyLevel(fromFile: string, toFile: string, change?: (level: LevelFile) => LevelFile): void {
  fs.mkdirSync(path.dirname(toFile), { recursive: true });
  if (change) {
    const { level, error } = readLevelFile(fromFile);
    if (!level) throw new Error(`${path.basename(fromFile)} cannot be read: ${error}`);
    fs.writeFileSync(toFile, serialize(change(level)));
  } else {
    fs.copyFileSync(fromFile, toFile);
  }
  const from = modelsDir(fromFile), to = modelsDir(toFile);
  if (path.resolve(from).toLowerCase() === path.resolve(to).toLowerCase()) return;
  fs.rmSync(to, { recursive: true, force: true });
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
}

/** What a link's target picker and a link's label need to know of a level. */
export interface KnownLevel {
  id: string;
  name: string;
  file: string;
  markers: { id: string; name: string; kind: MarkerKind }[];
}

/**
 * The levels kept beside a level: in its own folder, and in the folders beside its folder (the
 * layout a project, the Desk and the Library share). A link's target is looked up among them.
 */
export function levelsBeside(levelFile: string, most = 200): KnownLevel[] {
  const own = path.dirname(levelFile);
  const dirs = [own];
  try {
    for (const e of fs.readdirSync(path.dirname(own), { withFileTypes: true })) {
      if (e.isDirectory() && path.join(path.dirname(own), e.name) !== own) dirs.push(path.join(path.dirname(own), e.name));
    }
  } catch {
    // no folder above: only its own
  }
  const out: KnownLevel[] = [];
  for (const dir of dirs) {
    let names: string[];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const n of names) {
      if (out.length >= most) return out;
      if (!isLevelFile(n)) continue;
      const file = path.join(dir, n);
      const { level } = readLevelFile(file);
      if (level) out.push({ id: level.id, name: level.name, file, markers: level.markers.map((m) => ({ id: m.id, name: m.name, kind: m.kind })) });
    }
  }
  return out;
}

/** A link's target in words: the level's and the arrival's names where they are known, else their ids. */
export function linkTargetName(to: { level: string; marker: string } | undefined, known: KnownLevel[]): string {
  if (!to?.level) return "no target";
  const level = known.find((k) => k.id === to.level);
  const marker = level?.markers.find((m) => m.id === to.marker);
  const levelName = level?.name || to.level;
  if (!to.marker) return levelName;
  return `${levelName}: ${marker?.name || to.marker}`;
}
