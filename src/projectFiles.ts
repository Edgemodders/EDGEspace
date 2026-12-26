// What a WolvenKit project holds for EDGEspace, read from its own files: its levels, each in a
// folder of its own under source/raw/edgespace with its models beside it, the place the EDGE
// tools keep their documents in a project (EDGEhack's are in source/raw/edgehack). Pure: no VS
// Code imports, so the tests read it from a scratch folder. The Project view draws it.
//
// Add to Project here is a copy of the level and its models, and no more: Bake Level
// (bakeCommand.ts) makes the game files.
import * as fs from "node:fs";
import * as path from "node:path";
import { LEVEL_ENDING, LevelFile } from "./model";
import { LEVELS_PLACE, MODELS_FOLDER, copyLevel, fileIdOf, isLevelFile, modelFiles, readLevelFile } from "./levelFiles";

/** Where the view looks for levels, in words for its empty text. */
export const LEVELS_GLOB = "source/raw/edgespace/<name>/<name>.edgespace.json";

/** The project folder round a file or folder: the nearest one above with a .cpmodproj file or a source/archive folder. */
export function findProject(from: string): string | undefined {
  let dir = fs.existsSync(from) && fs.statSync(from).isDirectory() ? from : path.dirname(from);
  for (let i = 0; i < 12; i++) {
    try {
      if (fs.readdirSync(dir).some((f) => f.toLowerCase().endsWith(".cpmodproj")) || fs.existsSync(path.join(dir, "source", "archive"))) return dir;
    } catch {
      // Not readable: go on up.
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return undefined;
}

/** The project's name: its .cpmodproj file's, else its folder's. */
export function projectName(dir: string): string {
  try {
    const file = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith(".cpmodproj"));
    if (file) return path.basename(file, path.extname(file));
  } catch {
    // the folder's name
  }
  return path.basename(dir);
}

export const levelsDir = (projectDir: string): string => path.join(projectDir, ...LEVELS_PLACE);

/** A level of the project. */
export interface ProjectLevel {
  file: string;
  /** Its path in the project, with `/`. */
  rel: string;
  modified: number;
  level?: LevelFile;
  error?: string;
  /** Its model files, as full paths. */
  models: string[];
}

/** The project's levels, by name: each level file in a folder of its own under source/raw/edgespace, or directly in it. */
export function projectLevels(projectDir: string, most = 500): ProjectLevel[] {
  const root = levelsDir(projectDir);
  const files: string[] = [];
  const scan = (dir: string, deeper: boolean): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (files.length >= most) return;
      if (e.isFile() && isLevelFile(e.name)) files.push(path.join(dir, e.name));
      else if (deeper && e.isDirectory() && e.name !== MODELS_FOLDER && !e.name.startsWith(".")) scan(path.join(dir, e.name), false);
    }
  };
  scan(root, true);
  return files
    .map((file): ProjectLevel => {
      const { level, error } = readLevelFile(file);
      return {
        file,
        rel: path.relative(projectDir, file).split(path.sep).join("/"),
        modified: fs.statSync(file).mtimeMs,
        level,
        error,
        models: modelFiles(file).map((m) => path.join(path.dirname(file), ...m.split("/"))),
      };
    })
    .sort((a, b) => (a.level?.name ?? a.rel).localeCompare(b.level?.name ?? b.rel, undefined, { sensitivity: "base" }));
}

/** Where a level goes in a project, and whether a level is already there. */
export interface ProjectPlace {
  file: string;
  /** The project already has a level at that place: adding again replaces it. */
  replaces: boolean;
}

/** Where Add to Project puts a level: a folder of its own, named as its file is. */
export function projectPlace(projectDir: string, levelFile: string): ProjectPlace {
  const fileId = fileIdOf(levelFile);
  const file = path.join(levelsDir(projectDir), fileId, `${fileId}${LEVEL_ENDING}`);
  return { file, replaces: fs.existsSync(file) };
}

/**
 * Add to Project: the level and its models folder, copied into the project. A level already there
 * is replaced only with `replace`; without it nothing is written and `added` is false.
 */
export function addToProject(projectDir: string, levelFile: string, opts: { replace?: boolean } = {}): { file: string; added: boolean; replaces: boolean } {
  const place = projectPlace(projectDir, levelFile);
  if (path.resolve(place.file).toLowerCase() === path.resolve(levelFile).toLowerCase()) return { file: place.file, added: false, replaces: true };
  if (place.replaces && !opts.replace) return { file: place.file, added: false, replaces: true };
  // The spot of an earlier bake stays with the project's level, when the copy comes without one.
  const was = place.replaces ? readLevelFile(place.file).level : undefined, now = readLevelFile(levelFile).level;
  const spot = was?.spot && now && !now.spot && now.id === was.id ? was.spot : undefined;
  copyLevel(levelFile, place.file, spot ? (level) => ({ ...level, spot }) : undefined);
  return { file: place.file, added: true, replaces: place.replaces };
}

/** Takes a level out of a project: its folder when it has one of its own, else its file alone. Answers what was removed. */
export function projectLevelFolder(projectDir: string, levelFile: string): { target: string; folder: boolean } {
  const dir = path.dirname(levelFile);
  const own = path.resolve(path.dirname(dir)).toLowerCase() === path.resolve(levelsDir(projectDir)).toLowerCase() && path.basename(dir).toLowerCase() === fileIdOf(levelFile).toLowerCase();
  return own ? { target: dir, folder: true } : { target: levelFile, folder: false };
}
