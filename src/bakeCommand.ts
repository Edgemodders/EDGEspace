// Bake Level, on a level of the Project view: turns it into game files in its project. The bake
// itself is in src/bake/ and knows nothing of VS Code; here are its questions and its words.
// REDbridge reads and writes the game files. REDcode runs one and shares it with every EDGE tool.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { bakeLevel, bakeStop } from "./bake/bake";
import { bakeWords, installBake, readRecord, type BakeRecord } from "./bake/install";
import { loadRange } from "./bake/spot";
import type { BridgeCall } from "./bake/write";
import { readLevelFile } from "./levelFiles";
import { parseLevel, serialize, type Vec3 } from "./model";
import { projectLevels, projectName } from "./projectFiles";
import { saveIfOpen } from "./storeCommands";
import { ProjectView, REDcodeId } from "./storeViews";

/** The part of REDcode's API (version 1) the bake uses: https://edgemodders.github.io/REDcode/api.html */
interface REDcodeBridge {
  apiVersion?: number;
  bridge?(): { readonly running?: boolean; request?(method: string, params?: Record<string, unknown>): Promise<unknown> } | undefined;
  gamePath?(): string | undefined;
}

const same = (a: string, b: string): boolean => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

/** REDcode's running REDbridge. REDcode may still be starting it, so this waits a little. */
async function redbridge(): Promise<BridgeCall> {
  const ext = vscode.extensions.getExtension<REDcodeBridge | undefined>(REDcodeId);
  if (!ext) throw new Error("Bake Level needs REDcode for Cyberpunk 2077, whose REDbridge reads and writes game files. Install REDcode from the Extensions view, then bake again.");
  const api = ext.isActive ? ext.exports : await ext.activate();
  if (!api || api.apiVersion !== 1 || typeof api.bridge !== "function" || typeof api.gamePath !== "function") throw new Error("Bake Level needs a newer REDcode. Update it in the Extensions view.");
  for (let i = 0; i < 40; i++) {
    const bridge = api.bridge();
    if (bridge && bridge.running !== false && api.gamePath()) {
      if (typeof bridge.request !== "function") throw new Error("Bake Level needs a newer REDcode. Update it in the Extensions view.");
      return (method, params) => bridge.request!(method, params);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(api.gamePath() ? "REDcode's REDbridge is not running. Open REDcode's side bar, or run REDcode: Restart REDbridge, then bake again." : "REDcode does not know where Cyberpunk 2077 is. Open REDcode's side bar and pick the game folder, then bake again.");
}

/** Keeps the level's spot in its file: through its document when it is open, so its editor and its undo know. */
async function keepSpot(file: string, spot: Vec3): Promise<void> {
  const doc = vscode.workspace.textDocuments.find((d) => d.uri.scheme === "file" && same(d.uri.fsPath, file));
  const { level, error } = parseLevel(doc ? doc.getText() : fs.readFileSync(file, "utf8"));
  if (!level) throw new Error(`The level's spot could not be kept in its file: ${error}`);
  if (level.spot && level.spot.every((v, i) => v === spot[i])) return;
  const text = serialize({ ...level, spot });
  if (!doc) return fs.writeFileSync(file, text);
  const edit = new vscode.WorkspaceEdit();
  edit.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), text);
  if (!(await vscode.workspace.applyEdit(edit)) || !(await doc.save())) throw new Error("The level's spot could not be kept in its file: VS Code did not save it.");
}

export function registerBake(context: vscode.ExtensionContext, project: ProjectView): void {
  let output: vscode.OutputChannel | undefined;
  let baking = false;
  const channel = (): vscode.OutputChannel => {
    if (!output) context.subscriptions.push((output = vscode.window.createOutputChannel("EDGEspace")));
    return output;
  };
  const told = (record: BakeRecord, dir: string): string[] => bakeWords(record, projectName(dir), (d) => d.toLocaleString());

  async function bake(arg: unknown, confirmed: boolean): Promise<BakeRecord | undefined> {
    const entry = ProjectView.levelOf(arg), dir = project.where();
    if (!entry || !dir) return undefined;
    const file = entry.file;
    await saveIfOpen(file);
    const { level, error } = readLevelFile(file);
    if (!level) throw new Error(`This level cannot be read: ${error}`);
    const stop = bakeStop(level);
    if (stop) throw new Error(stop);
    const others = projectLevels(dir).filter((l) => l.level && !same(l.file, file));
    const twin = others.find((l) => l.level!.id === level.id);
    if (twin) throw new Error(`${twin.level!.name} (${twin.rel}) has the same id, ${level.id}, so the two would bake into the same files. Take one of them out of the project, or give it another id in its file.`);
    if (readRecord(file) && !confirmed) {
      const choice = await vscode.window.showWarningMessage(`Bake ${level.name} again?`, { modal: true, detail: `The game files of its last bake in ${projectName(dir)} are replaced. What you made in the level stays as it is.` }, "Bake");
      if (choice !== "Bake") return undefined;
    }
    const taken = others.filter((l) => l.level!.spot).map((l) => ({ name: l.level!.name, at: l.level!.spot!, range: loadRange(l.level!) }));

    const record = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Baking ${level.name}` }, async (progress) => {
      progress.report({ message: "waiting for REDbridge" });
      const call = await redbridge();
      const work = fs.mkdtempSync(path.join(os.tmpdir(), "edgespace-bake-"));
      try {
        const baked = await bakeLevel({
          level, taken, call, work,
          readModel: (model) => {
            const full = path.resolve(path.dirname(file), model);
            return fs.existsSync(full) ? new Uint8Array(fs.readFileSync(full)) : undefined;
          },
          progress: (message) => progress.report({ message }),
        });
        await keepSpot(file, baked.spot);
        return installBake(dir, file, level, baked);
      } finally {
        // Made just above, for this bake alone.
        fs.rmSync(work, { recursive: true, force: true });
      }
    });
    project.refresh();

    const words = channel();
    for (const line of told(record, dir)) words.appendLine(line);
    const show = "Show What to Know";
    void vscode.window.showInformationMessage(`${level.name} is baked into ${projectName(dir)}. Pack and install the project to have it in the game.`, show).then((c) => {
      if (c === show) words.show(true);
    });
    return record;
  }

  // What the last bake said, at any time: the bake's own message closes by itself. Answers the lines, for scripts.
  context.subscriptions.push(
    vscode.commands.registerCommand("edgespace.project.whatToKnow", (arg?: unknown) => {
      const entry = ProjectView.levelOf(arg), dir = project.where();
      if (!entry || !dir) return undefined;
      const record = readRecord(entry.file);
      if (!record) {
        void vscode.window.showInformationMessage("This level is not baked yet. Bake Level makes its game files, and then there is something to know.");
        return undefined;
      }
      const words = channel(), lines = told(record, dir);
      // This level's alone: the panel may hold other bakes.
      words.clear();
      for (const line of lines) words.appendLine(line);
      words.show(true);
      return lines;
    }),
  );

  // confirmed: for scripts, to skip the question.
  context.subscriptions.push(
    vscode.commands.registerCommand("edgespace.project.bake", async (arg?: unknown, confirmed?: unknown) => {
      if (baking) {
        void vscode.window.showInformationMessage("EDGEspace: a level is being baked. Try again when it is done.");
        return undefined;
      }
      baking = true;
      try {
        return await bake(arg, confirmed === true);
      } catch (e) {
        void vscode.window.showErrorMessage(`EDGEspace: ${e instanceof Error ? e.message : String(e)}`);
        return undefined;
      } finally {
        baking = false;
      }
    }),
  );
}
