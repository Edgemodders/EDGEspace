// The Desk, Project and Library views: where levels are kept. The Desk holds levels worked on
// outside any project, newest first; the Project view the open WolvenKit project's levels, each
// with its model files; the Library the EDGE Library's levels in the modder's own folders. A click
// opens the level editor. Ported from EDGEhack's deskView.ts, projectView.ts and libraryView.ts;
// the project is found as EDGEmap's Project view finds it. What is listed is in desk.ts,
// projectFiles.ts and library.ts.
import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import type { Hub } from "./session";
import { DeskItem, deskItems, deskRoot } from "./desk";
import { LibraryItem, itemOfFile, libraryConfigFile, libraryItems, readLibraryRoot } from "./library";
import { ProjectLevel, findProject, projectLevels, projectName } from "./projectFiles";
import type { LevelFile } from "./model";
import type { ViewFilter } from "./viewFilter";
import { filterPath, holderRow } from "./filterText";

const OPEN = "edgespace.openLevel";

/** A level's row: its name, what it holds, and a click that opens it. */
function levelRow(id: string, file: string, level: LevelFile | undefined, error: string | undefined, context: string): vscode.TreeItem {
  const item = new vscode.TreeItem(level?.name || path.basename(file));
  item.id = id;
  if (level) {
    const parts = [`${level.objects.length} object${level.objects.length === 1 ? "" : "s"}`];
    if (level.zips.length) parts.push(`${level.zips.length} zip line${level.zips.length === 1 ? "" : "s"}`);
    item.description = parts.join(", ");
    item.tooltip = `${level.name} (${level.id})\n${file}`;
    item.iconPath = new vscode.ThemeIcon("globe");
  } else {
    item.description = "cannot be read";
    item.tooltip = `${file}\n${error ?? ""}`;
    item.iconPath = new vscode.ThemeIcon("warning", new vscode.ThemeColor("list.warningForeground"));
  }
  item.resourceUri = vscode.Uri.file(file);
  item.contextValue = context;
  item.command = { command: OPEN, title: "Open", arguments: [vscode.Uri.file(file)] };
  return item;
}

const fileArg = (arg: unknown): string | undefined => (typeof arg === "string" ? arg : arg instanceof vscode.Uri ? arg.fsPath : undefined);

// ---- the Desk

type DeskNode = { kind: "desk"; item: DeskItem };

export class DeskView implements vscode.TreeDataProvider<DeskNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  /** The view's Filter, set once at activation. */
  filter?: ViewFilter;

  refresh(): void {
    this.changed.fire();
  }

  /** Follows the Desk's folder. */
  watch(): vscode.Disposable {
    const root = deskRoot();
    fs.mkdirSync(root, { recursive: true });
    const fire = (): void => this.refresh();
    const desk = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(root), "**/{asset.json,*.edgespace.json}"));
    desk.onDidCreate(fire);
    desk.onDidChange(fire);
    desk.onDidDelete(fire);
    return desk;
  }

  getChildren(node?: DeskNode): DeskNode[] {
    // Empty, the view shows its welcome text.
    if (node) return [];
    const all = deskItems();
    const kept = all.filter((i) => !this.filter || this.filter.keeps(i.level?.name, filterPath(path.basename(i.folder))));
    this.filter?.count(kept.length, all.length);
    return kept.map((item) => ({ kind: "desk", item }));
  }

  getTreeItem(node: DeskNode): vscode.TreeItem {
    const row = levelRow(`desk:${node.item.folder}`, node.item.file, node.item.level, node.item.error, node.item.level ? "edgespace.desk.level" : "edgespace.desk.broken");
    row.tooltip = `${row.tooltip ?? ""}\nOn the Desk: in no project yet.`;
    return row;
  }

  /** The Desk item a row or a level's file stands for. */
  static itemOf(arg: unknown): DeskItem | undefined {
    const node = arg as DeskNode | undefined;
    if (node && typeof node === "object" && node.kind === "desk") return node.item;
    const file = fileArg(arg);
    if (!file) return undefined;
    return deskItems().find((i) => path.resolve(i.file).toLowerCase() === path.resolve(file).toLowerCase());
  }
}

// ---- the Project

export const REDcodeId = "edgemodders.redcode-cyberpunk";

/** The part of REDcode's API (version 1) this view reads: the open project and its changes. */
interface REDcodeProjects {
  apiVersion?: number;
  project?(): { dir?: string } | undefined;
  onDidChangeProject?: vscode.Event<{ dir?: string } | undefined>;
}

type ProjectNode = { kind: "projectLevel"; entry: ProjectLevel } | { kind: "projectModel"; file: string; parent: string };

export class ProjectView implements vscode.TreeDataProvider<ProjectNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private redcodeDir: string | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private watcher: vscode.FileSystemWatcher | undefined;
  private watched = "";
  private levelInFront = "";
  view?: vscode.TreeView<ProjectNode>;
  /** The view's Filter, set once at activation. */
  filter?: ViewFilter;
  /** The levels the filter kept by their own name or path: all their models show. */
  private keptWhole = new Set<string>();
  // VS Code forgets whether a row was open once a filter has hidden it, and draws it again at
  // its first state (found by EDGEfx, 2026-12-20). So the view keeps what the modder opened or
  // folded itself and gives it back to a row that returns.
  private readonly opened = new Set<string>();

  /** A level's row was opened or folded by hand. One shown opened for a model under a filter is not counted. */
  noteOpen(node: ProjectNode, open: boolean): void {
    if (node.kind !== "projectLevel") return;
    if (this.filter?.on && !this.keptWhole.has(node.entry.file)) return;
    if (open) this.opened.add(node.entry.file);
    else this.opened.delete(node.entry.file);
  }

  constructor(private readonly hub: Hub) {
    const subs = hub.context.subscriptions;
    subs.push(vscode.workspace.onDidChangeWorkspaceFolders(() => this.refresh()), this.changed, { dispose: () => this.watcher?.dispose() });
    // Another level in front may lie in another project.
    hub.onChange(() => {
      const now = hub.active?.document.uri.toString() ?? "";
      if (now === this.levelInFront) return;
      this.levelInFront = now;
      this.refresh();
    });
    // REDcode's open project, when REDcode is installed: EDGEspace runs without it too.
    const ext = vscode.extensions.getExtension<REDcodeProjects | undefined>(REDcodeId);
    if (ext) {
      Promise.resolve(ext.isActive ? ext.exports : ext.activate()).then(
        (api) => {
          if (!api || api.apiVersion !== 1 || typeof api.project !== "function") return;
          this.redcodeDir = api.project()?.dir;
          this.refresh();
          if (api.onDidChangeProject) subs.push(api.onDidChangeProject((p) => ((this.redcodeDir = p?.dir), this.refresh())));
        },
        () => undefined,
      );
    }
    this.refresh();
  }

  /** One refresh for a burst of changes, such as a copy writing several files. */
  refresh(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.follow();
      this.changed.fire();
    }, 250);
  }

  private follow(): void {
    const dir = this.where();
    void vscode.commands.executeCommand("setContext", "edgespace.projectOpen", !!dir);
    if (this.view) this.view.description = dir ? projectName(dir) : undefined;
    // Drive letters differ in case between sources, so the folder is compared without it.
    const key = (dir ?? "").toLowerCase();
    if (key === this.watched) return;
    this.watched = key;
    this.watcher?.dispose();
    this.watcher = undefined;
    if (dir) {
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(dir), "source/raw/edgespace/**"));
      const fire = (): void => this.refresh();
      w.onDidCreate(fire);
      w.onDidChange(fire);
      w.onDidDelete(fire);
      this.watcher = w;
    }
  }

  /**
   * The project's folder, or undefined when none is open: REDcode's open project when REDcode is
   * installed and has one; else the project round the level in front; else the open folder's.
   */
  where(): string | undefined {
    if (this.redcodeDir && fs.existsSync(this.redcodeDir)) return this.redcodeDir;
    const front = this.hub.active?.file;
    if (front) {
      const own = findProject(front);
      if (own) return own;
    }
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const found = findProject(folder.uri.fsPath);
      if (found) return found;
    }
    return undefined;
  }

  getChildren(node?: ProjectNode): ProjectNode[] {
    const f = this.filter;
    if (node?.kind === "projectLevel") {
      // A level kept for one of its models shows only the models that match.
      const whole = !f || this.keptWhole.has(node.entry.file);
      return node.entry.models.filter((file) => whole || f.keeps(filterPath(path.basename(file)))).map((file) => ({ kind: "projectModel", file, parent: node.entry.file }));
    }
    if (node) return [];
    const dir = this.where();
    // Empty, the view's welcome text says the project has no level and where they are looked for.
    const all = dir ? projectLevels(dir) : [];
    this.keptWhole = new Set(all.filter((e) => !f || f.keeps(e.level?.name, path.basename(path.dirname(e.file)))).map((e) => e.file));
    const kept = all.filter((e) => this.keptWhole.has(e.file) || e.models.some((file) => f!.keeps(filterPath(path.basename(file)))));
    f?.count(kept.length, all.length);
    return kept.map((entry) => ({ kind: "projectLevel", entry }));
  }

  getTreeItem(node: ProjectNode): vscode.TreeItem {
    if (node.kind === "projectModel") {
      const item = new vscode.TreeItem(path.basename(node.file));
      item.id = `project-model:${node.parent}:${node.file}`;
      item.description = "model";
      item.tooltip = node.file;
      item.resourceUri = vscode.Uri.file(node.file);
      item.iconPath = vscode.ThemeIcon.File;
      item.contextValue = "edgespace.project.file";
      return item;
    }
    const e = node.entry;
    const forModel = !!this.filter?.on && !this.keptWhole.has(e.file);
    const row = levelRow(forModel ? `project:${e.file}:for:${this.filter!.key}` : `project:${e.file}`, e.file, e.level, e.error, e.level ? "edgespace.project.level" : "edgespace.project.broken");
    if (e.models.length) row.collapsibleState = forModel || this.opened.has(e.file) ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed;
    row.tooltip = `${row.tooltip ?? ""}\nIn the project: ${e.rel}`;
    return row;
  }

  /** The project level a row or a file names. */
  static levelOf(arg: unknown): { file: string } | undefined {
    const node = arg as ProjectNode | undefined;
    if (node && typeof node === "object" && node.kind === "projectLevel") return { file: node.entry.file };
    return undefined;
  }
}

// ---- the Library

type LibraryNode = { kind: "folder"; rel: string } | { kind: "item"; item: LibraryItem };

export class LibraryView implements vscode.TreeDataProvider<LibraryNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private items: LibraryItem[] = [];
  private watcher: vscode.FileSystemWatcher | undefined;
  private watchedRoot: string | undefined;
  /** The view's Filter, set once at activation. */
  filter?: ViewFilter;
  // VS Code forgets whether a row was open once a filter has hidden it, and draws it again at
  // its first state (found by EDGEfx, 2026-12-20). So the view keeps what the modder opened or
  // folded itself and gives it back to a row that returns.
  private readonly folded = new Set<string>();

  private holder(rel: string): ReturnType<typeof holderRow> {
    return holderRow(`lib-folder:${rel}`, this.filter?.words ?? [], rel, this.folded.has(rel));
  }

  /** A folder's row was opened or folded by hand. */
  noteOpen(node: LibraryNode, open: boolean): void {
    if (node.kind !== "folder") return;
    if (this.holder(node.rel).forMatch) return; // the filter opened it, not the modder
    if (open) this.folded.delete(node.rel);
    else this.folded.add(node.rel);
  }

  refresh(): void {
    this.follow();
    this.changed.fire();
  }

  /** Follows the root's file, so a root set by any EDGE tool shows here, and the root's levels. */
  watch(): vscode.Disposable {
    const file = libraryConfigFile();
    const config = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), path.basename(file)));
    const fire = (): void => this.refresh();
    config.onDidCreate(fire);
    config.onDidChange(fire);
    config.onDidDelete(fire);
    this.follow();
    return new vscode.Disposable(() => {
      config.dispose();
      this.watcher?.dispose();
    });
  }

  private follow(): void {
    const root = readLibraryRoot();
    if (root === this.watchedRoot) return;
    this.watcher?.dispose();
    this.watcher = undefined;
    this.watchedRoot = root;
    if (!root) return;
    const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(root), "**/{asset.json,*.edgespace.json}"));
    const fire = (): void => this.changed.fire();
    w.onDidCreate(fire);
    w.onDidChange(fire);
    w.onDidDelete(fire);
    this.watcher = w;
  }

  getChildren(node?: LibraryNode): LibraryNode[] {
    const root = readLibraryRoot();
    if (!root) return [];
    if (!node) {
      // The folders are drawn from the levels kept, so the tree stays and empty folders go.
      const all = libraryItems(root);
      this.items = all.filter((i) => !this.filter || this.filter.keeps(i.asset.name, i.level?.name, i.place, filterPath(path.basename(i.folder))));
      this.filter?.count(this.items.length, all.length);
    }
    if (node?.kind === "item") return [];
    const at = node?.kind === "folder" ? node.rel : "";
    const under = (place: string) => at === "" || place === at || place.startsWith(`${at}/`);
    const folders = new Set<string>();
    for (const i of this.items) {
      if (!under(i.place) || i.place === at) continue;
      const rest = at ? i.place.slice(at.length + 1) : i.place;
      folders.add(at ? `${at}/${rest.split("/")[0]}` : rest.split("/")[0]);
    }
    return [
      ...[...folders].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })).map((rel): LibraryNode => ({ kind: "folder", rel })),
      ...this.items.filter((i) => i.place === at).map((item): LibraryNode => ({ kind: "item", item })),
    ];
  }

  getTreeItem(node: LibraryNode): vscode.TreeItem {
    if (node.kind === "folder") {
      const row = this.holder(node.rel);
      const item = new vscode.TreeItem(node.rel.split("/").pop()!, row.open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
      item.id = row.id;
      item.iconPath = vscode.ThemeIcon.Folder;
      item.contextValue = "edgespace.library.folder";
      return item;
    }
    const lib = node.item;
    const row = levelRow(`lib:${lib.folder}`, lib.file, lib.level, lib.error, lib.level ? "edgespace.library.level" : "edgespace.library.broken");
    if (lib.level) {
      row.label = lib.asset.name || lib.level.name;
      row.description = `${row.description ?? ""} · v${lib.asset.version}`;
    }
    row.tooltip = `${row.tooltip ?? ""}\nIn the EDGE Library${lib.place ? `, ${lib.place}` : ""}, version ${lib.asset.version}. Add to Project copies it into a project.`;
    return row;
  }

  /** The Library item a row, a level's path or a URI names. */
  static itemOf(arg: unknown): LibraryItem | undefined {
    const node = arg as LibraryNode | undefined;
    if (node && typeof node === "object" && node.kind === "item") return node.item;
    const file = fileArg(arg);
    return file ? itemOfFile(readLibraryRoot(), file) : undefined;
  }
}

/** The file a row of any of the three views stands for, for Reveal in File Explorer and Copy Path. */
export function fileOfRow(arg: unknown): string | undefined {
  const node = arg as { kind?: string; item?: { file?: string }; entry?: { file?: string }; file?: string } | undefined;
  if (node && typeof node === "object" && !(arg instanceof vscode.Uri)) {
    if ((node.kind === "desk" || node.kind === "item") && node.item?.file) return node.item.file;
    if (node.kind === "projectLevel" && node.entry?.file) return node.entry.file;
    if (node.kind === "projectModel" && node.file) return node.file;
  }
  return fileArg(arg);
}
