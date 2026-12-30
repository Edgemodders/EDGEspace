// A bake's files in a WolvenKit project: the game files under source/archive/mod/edgespace, and the
// ArchiveXL file under source/resources. Beside the level's file a record, `<name>.bake.json`, lists
// what the bake wrote. Only files on that list are ever replaced or removed, one by one: a file that
// somebody else put there stops the bake, and no folder is cleared.
import * as fs from "node:fs";
import * as path from "node:path";
import type { Marker, Vec3 } from "../model";
import { fileIdOf } from "../levelFiles";
import type { Baked } from "./bake";
import { onDisk } from "./write";

export interface BakeRecord {
  tool: "EDGEspace";
  format: 1;
  /** The level's id when it was baked. */
  level: string;
  name: string;
  spot: Vec3;
  range: number;
  arrival: Pick<Marker, "id" | "name" | "position" | "yaw">;
  /** The files it wrote, from the project's folder, with `/`. */
  files: string[];
  /** What the author should know, a line each, and when it was baked. Bakes before 2026-12-30 kept neither. */
  notes?: string[];
  baked?: string;
}

/** What Show What to Know says of a bake, a line each. `when` is the author's own way to write a time. */
export function bakeWords(record: BakeRecord, project: string, when: (date: Date) => string): string[] {
  const date = record.baked ? new Date(record.baked) : undefined;
  return [
    `${record.name}, baked into ${project}${date && !Number.isNaN(date.getTime()) ? ` on ${when(date)}` : ""}: ${record.files.length} files, at ${record.spot.join(", ")} in the game's world. That place is kept in the level's file, as its spot.`,
    ...(record.notes ?? ["This version of EDGEspace did not make this bake. Bake the level again to see what to know about it."]).map((n) => `  - ${n}`),
    "  - The mod needs ArchiveXL. It is in the game once the project is packed and installed.",
  ];
}

export const recordFile = (levelFile: string): string => path.join(path.dirname(levelFile), `${fileIdOf(levelFile)}.bake.json`);

/** A file a bake may have written: the record is a file anyone can edit, so its paths are not taken on trust. */
const ours = (rel: string): boolean =>
  (/^source\/archive\/mod\/edgespace\/[a-z0-9_]+\/[a-z0-9_]+\.[a-z]+$/.test(rel) || /^source\/resources\/archive\/pc\/mod\/edgespace_[a-z0-9_]+\.archive\.xl$/.test(rel)) && !rel.includes("..");

/** The record of a level's bake; none when it was not baked, or the record cannot be read. */
export function readRecord(levelFile: string): BakeRecord | undefined {
  try {
    const r = JSON.parse(fs.readFileSync(recordFile(levelFile), "utf8")) as Partial<BakeRecord>;
    if (r.tool !== "EDGEspace" || r.format !== 1 || !Array.isArray(r.files)) return undefined;
    const { notes, ...rest } = r as BakeRecord;
    return { ...rest, files: r.files.filter((f) => typeof f === "string" && ours(f)), ...(Array.isArray(notes) ? { notes: notes.filter((n) => typeof n === "string") } : {}) };
  } catch {
    return undefined;
  }
}

const full = (projectDir: string, rel: string): string => path.join(projectDir, ...rel.split("/"));

function removeFiles(projectDir: string, files: string[]): void {
  const dirs = new Set<string>();
  for (const rel of files) {
    fs.rmSync(full(projectDir, rel), { force: true });
    if (rel.startsWith("source/archive/")) dirs.add(path.dirname(full(projectDir, rel)));
  }
  for (const dir of dirs) {
    try {
      // Answers an error while anything is in it, and that is what is wanted.
      fs.rmdirSync(dir);
    } catch {
      // Not empty, or not there.
    }
  }
}

/** Puts a bake in the project, in place of the level's last one. Throws, with nothing changed, when a file of somebody else's is in the way. */
export function installBake(projectDir: string, levelFile: string, level: { id: string; name: string }, baked: Baked): BakeRecord {
  const before = readRecord(levelFile)?.files ?? [];
  const archive = path.join(projectDir, "source", "archive");
  const relative = (file: string): string => path.relative(projectDir, file).split(path.sep).join("/");
  const moves = baked.files.map((f) => ({ from: onDisk(baked.archive, f), rel: relative(onDisk(archive, f)) }));
  const xl = `source/resources/archive/pc/mod/${baked.xl.name}`;
  const files = [...moves.map((m) => m.rel), xl];
  const odd = files.find((f) => !ours(f));
  if (odd) throw new Error(`${odd} is not a place a bake writes to`);
  const taken = files.find((f) => !before.includes(f) && fs.existsSync(full(projectDir, f)));
  if (taken) throw new Error(`The project has a file at ${taken} that this level's bake did not write. Another level may have the same id. Move the file away, or give this level another name and id, then bake again.`);
  const { id, name, position, yaw } = baked.arrival;
  const record: BakeRecord = { tool: "EDGEspace", format: 1, level: level.id, name: level.name, spot: baked.spot, range: baked.range, arrival: { id, name, position, yaw }, files, notes: baked.notes, baked: new Date().toISOString() };
  const save = (r: BakeRecord): void => fs.writeFileSync(recordFile(levelFile), JSON.stringify(r, null, 2) + "\n");
  // Old and new until all is in place, so a bake cut short leaves no file without a name in the record.
  save({ ...record, files: [...new Set([...before, ...files])] });
  removeFiles(projectDir, before);
  for (const m of moves) {
    fs.mkdirSync(path.dirname(full(projectDir, m.rel)), { recursive: true });
    fs.copyFileSync(m.from, full(projectDir, m.rel));
  }
  fs.mkdirSync(path.dirname(full(projectDir, xl)), { recursive: true });
  fs.writeFileSync(full(projectDir, xl), baked.xl.text);
  save(record);
  return record;
}

/** Takes a level's baked files, and their record, out of the project. Answers how many there were. */
export function removeBake(projectDir: string, levelFile: string): number {
  const record = readRecord(levelFile);
  if (!record) return 0;
  const there = record.files.filter((f) => fs.existsSync(full(projectDir, f)));
  removeFiles(projectDir, record.files);
  fs.rmSync(recordFile(levelFile), { force: true });
  return there.length;
}
