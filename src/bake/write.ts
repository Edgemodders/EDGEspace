// Writes the bake's files through REDbridge. The game's own files are only read. No VS Code here:
// the caller gives the way to call REDbridge, and a work folder of its own for this run.
import * as fs from "node:fs";
import * as path from "node:path";
import type { GameFile, GameJson, MadeFrom, PictureOut } from "./files";

/** One REDbridge method, by name. */
export type BridgeCall = (method: string, params: Record<string, unknown>) => Promise<unknown>;

/** A mod path (`mod\a\b.mesh`) under a folder on disk. */
export function onDisk(root: string, modPath: string): string {
  const parts = modPath.split("\\");
  if (parts[0] !== "mod" || parts.some((p) => !p || p === "." || p === "..")) throw new Error(`${modPath} is not a path in a mod`);
  return path.join(root, ...parts);
}

export class BakeWriter {
  private readonly game = new Map<string, GameJson>();
  private n = 0;

  /**
   * `archive` is the project's `source/archive`; `work` an empty folder made for this run, for what
   * is only on the way (the caller removes it).
   */
  constructor(
    private readonly call: BridgeCall,
    private readonly archive: string,
    private readonly work: string,
  ) {
    if (fs.readdirSync(work).length) throw new Error(`The work folder ${work} is not empty`);
  }

  /** One of the game's own files as JSON, read once. */
  async read(gamePath: string): Promise<GameJson> {
    let json = this.game.get(gamePath);
    if (!json) {
      const outFile = this.temp("json");
      await this.call("cr2w.toJson", { path: gamePath, outFile });
      this.game.set(gamePath, (json = take(outFile)));
    }
    return json;
  }

  /** A game file on disk as JSON. */
  async readFile(file: string): Promise<GameJson> {
    const outFile = this.temp("json");
    await this.call("cr2w.fileToJson", { file, outFile });
    return take(outFile);
  }

  /** Writes a file, and answers its JSON as it was written. */
  async write(file: GameFile | MadeFrom): Promise<GameJson> {
    let json: GameJson;
    if ("json" in file) json = file.json();
    else if (file.glb) json = file.finish(await this.imported(file.from, file.glb()));
    else json = file.finish(await this.read(file.from));
    const jsonFile = this.temp("json"), outFile = onDisk(this.archive, file.path);
    fs.writeFileSync(jsonFile, JSON.stringify(json));
    await this.call("cr2w.fromJson", { outFile, jsonFile });
    fs.rmSync(jsonFile);
    return json;
  }

  /** Writes a picture. REDbridge's importer names it after the PNG, so it is made in the work folder and put in its place. */
  async writePicture(file: PictureOut): Promise<void> {
    const name = `picture_${this.n++}`, rawDir = path.join(this.work, "raw"), archiveDir = path.join(this.work, "archive"), png = path.join(rawDir, `${name}.png`);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.writeFileSync(png, file.png());
    const exact = { group: "TEXG_Generic_Color", compression: "TCM_None", rawFormat: "TRF_TrueColor", isGamma: true, hasMipchain: false, isStreamable: false };
    await this.call("project.import", { file: png, rawDir, archiveDir, texture: file.exact ? exact : "color" });
    const made = path.join(archiveDir, `${name}.xbm`), to = onDisk(this.archive, file.path);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(made, to);
    fs.rmSync(made);
    fs.rmSync(png);
  }

  /** A model imported over a copy of one of the game's meshes, in the work folder: never over a mesh that is there from before. */
  private async imported(from: string, glb: Uint8Array): Promise<GameJson> {
    const name = `shape_${this.n++}`, rawDir = path.join(this.work, "raw"), archiveDir = path.join(this.work, "archive");
    fs.mkdirSync(rawDir, { recursive: true });
    const file = path.join(rawDir, `${name}.glb`);
    fs.writeFileSync(file, glb);
    await this.call("project.import", { file, rawDir, archiveDir, keep: true, template: from });
    return this.readFile(path.join(archiveDir, `${name}.mesh`));
  }

  private temp(ending: string): string {
    return path.join(this.work, `${this.n++}.${ending}`);
  }
}

function take(file: string): GameJson {
  const json = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.rmSync(file);
  return json;
}
