// The side bar's views of the level in front: Level (its ground, boundary, sky and sun, its
// objects, markers and zip lines) and Models (the GLB files beside it, to place). A click selects
// in the editor and fills Properties. Ported from EDGEmap's views.ts.
import * as vscode from "vscode";
import * as path from "node:path";
import { Hub } from "./session";
import { MARKER_NAMES, MarkerKind, PartKind, Selection, zipLength } from "./model";
import { modelFiles, modelsDir } from "./levelFiles";
import { distanceText } from "./points";
import type { ViewFilter } from "./viewFilter";
import { filterPath, holderRow } from "./filterText";

export type LevelNode =
  | { kind: "part"; part: "level" | "ground" | "boundary" | "sky" | "sun" }
  | { kind: "group"; group: "objects" | "markers" | "zips" }
  | { kind: "object"; id: string }
  | { kind: "marker"; id: string }
  | { kind: "zip"; id: string };

export type ModelNode = { kind: "modelFile"; model: string };

/** Each marker kind's icon in the Level view. */
export const MARKER_ICONS: Record<MarkerKind, string> = { arrival: "debug-step-into", exit: "sign-out", waypoint: "location", link: "link" };

const selectCommand = (selection: Selection): vscode.Command => ({ command: "edgespace.select", title: "Select", arguments: [selection] });

const PART_ICONS: Record<string, string> = { level: "globe", ground: "layout-panel", boundary: "shield", sky: "cloud", sun: "lightbulb" };
const GROUPS = { objects: "Objects", markers: "Markers", zips: "Zip lines" } as const;

/** The selection a Level view row stands for. */
export function selectionOfNode(node: LevelNode): Selection | undefined {
  if (node.kind === "part") return { kind: node.part, id: "" };
  if (node.kind === "group") return undefined;
  return { kind: node.kind, id: node.id };
}

export class LevelView implements vscode.TreeDataProvider<LevelNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  /** The view's Filter, set once at activation. */
  filter?: ViewFilter;
  // VS Code forgets whether a row was open once a filter has hidden it, and draws it again at
  // its first state (found by EDGEfx, 2026-12-20). So the view keeps what the modder opened or
  // folded itself and gives it back to a row that returns.
  private readonly folded = new Set<string>();

  constructor(private readonly hub: Hub) {
    hub.onChange(() => this.changed.fire());
  }

  /** A group's row was opened or folded by hand. */
  noteOpen(node: LevelNode, open: boolean): void {
    if (node.kind !== "group") return;
    if (this.holder(node.group).forMatch) return; // the filter opened it, not the modder
    if (open) this.folded.delete(node.group);
    else this.folded.add(node.group);
  }

  refresh(): void {
    this.changed.fire();
  }

  private holder(group: keyof typeof GROUPS): ReturnType<typeof holderRow> {
    return holderRow(`group:${group}`, this.filter?.words ?? [], GROUPS[group], this.folded.has(group));
  }

  /** The texts a row is filtered by: its name, and what it is made from. */
  private textsOf(node: LevelNode): (string | undefined)[] {
    const level = this.hub.active?.level;
    if (!level) return [];
    if (node.kind === "part") return [node.part === "level" ? level.name || "Level" : { ground: "Ground", boundary: "Boundary", sky: "Sky", sun: "Sun" }[node.part], node.part === "level" ? level.id : undefined, node.part === "sky" && level.sky.image ? filterPath(path.basename(level.sky.image)) : undefined];
    if (node.kind === "group") return [GROUPS[node.group]];
    if (node.kind === "object") {
      const o = level.objects.find((x) => x.id === node.id);
      return [o?.name, node.id, o?.model ? filterPath(path.basename(o.model)) : undefined];
    }
    if (node.kind === "marker") {
      const m = level.markers.find((x) => x.id === node.id);
      return [m?.name, MARKER_NAMES[m?.kind ?? "waypoint"], node.id];
    }
    const z = level.zips.find((x) => x.id === node.id);
    return [z?.name || "Zip line", node.id];
  }

  /** True when the filter leaves this row in the view: a selection in the editor is shown only then. */
  shows(node: LevelNode): boolean {
    const f = this.filter;
    if (!f?.on) return true;
    if (node.kind === "part") return f.keeps(...this.textsOf(node));
    if (node.kind === "group") return f.keeps(GROUPS[node.group]) || this.rowsOf(node.group).length > 0;
    const group = node.kind === "object" ? "objects" : node.kind === "marker" ? "markers" : "zips";
    return this.rowsOf(group).some((n) => n.kind !== "part" && n.kind !== "group" && n.id === node.id);
  }

  /** A group's rows the filter keeps: all of them when the group's own name matches. */
  private rowsOf(group: "objects" | "markers" | "zips"): LevelNode[] {
    const level = this.hub.active?.level;
    if (!level) return [];
    const all: LevelNode[] = group === "objects" ? level.objects.map((o) => ({ kind: "object", id: o.id })) : group === "markers" ? level.markers.map((m) => ({ kind: "marker", id: m.id })) : level.zips.map((z) => ({ kind: "zip", id: z.id }));
    const f = this.filter;
    if (!f?.on || f.keeps(GROUPS[group])) return all;
    return all.filter((n) => f.keeps(...this.textsOf(n)));
  }

  getChildren(node?: LevelNode): LevelNode[] {
    const level = this.hub.active?.level;
    if (!level) return [];
    const f = this.filter;
    if (!node) {
      const parts: LevelNode[] = (["level", "ground", "boundary", "sky", "sun"] as const).map((part) => ({ kind: "part", part }));
      const groups = ["objects", "markers", "zips"] as const;
      if (!f?.on) {
        f?.count(0, 0);
        return [...parts, ...groups.map((group): LevelNode => ({ kind: "group", group }))];
      }
      // The tree stays: a group shows when its own name matches or one of its rows does.
      const keptParts = parts.filter((n) => f.keeps(...this.textsOf(n)));
      const keptGroups = groups.filter((group) => f.keeps(GROUPS[group]) || this.rowsOf(group).length > 0);
      const rows = groups.reduce((n, group) => n + this.rowsOf(group).length, 0);
      f.count(keptParts.length + rows, parts.length + level.objects.length + level.markers.length + level.zips.length);
      return [...keptParts, ...keptGroups.map((group): LevelNode => ({ kind: "group", group }))];
    }
    if (node.kind !== "group") return [];
    return this.rowsOf(node.group);
  }

  getParent(node: LevelNode): LevelNode | undefined {
    if (node.kind === "object") return { kind: "group", group: "objects" };
    if (node.kind === "marker") return { kind: "group", group: "markers" };
    if (node.kind === "zip") return { kind: "group", group: "zips" };
    return undefined;
  }

  getTreeItem(node: LevelNode): vscode.TreeItem {
    const s = this.hub.active;
    const level = s?.level;
    if (!s || !level) return new vscode.TreeItem("");
    if (node.kind === "part") {
      const labels: Record<string, string> = { level: level.name || "Level", ground: "Ground", boundary: "Boundary", sky: "Sky", sun: "Sun" };
      const item = new vscode.TreeItem(labels[node.part]);
      item.id = `part:${node.part}`;
      item.iconPath = new vscode.ThemeIcon(PART_ICONS[node.part]);
      item.contextValue = `edgespace.part.${node.part}`;
      item.command = selectCommand({ kind: node.part as PartKind, id: "" });
      if (node.part === "level") item.description = level.id;
      if (node.part === "ground") item.description = `${level.ground.size[0]} x ${level.ground.size[1]} m${level.ground.show === "none" ? ", not shown" : ""}`;
      if (node.part === "boundary") item.description = level.boundary.kind === "blackwall" ? "Blackwall" : "None";
      if (node.part === "sky") item.description = level.sky.image ? path.basename(level.sky.image) : undefined;
      if (node.part === "sun") item.description = !level.sun.shown ? "not shown" : level.sun.elevation < 0 ? `${-level.sun.elevation}° below the horizon` : `${level.sun.elevation}° up`;
      return item;
    }
    if (node.kind === "group") {
      const count = node.group === "objects" ? level.objects.length : node.group === "markers" ? level.markers.length : level.zips.length;
      const row = this.holder(node.group);
      const item = new vscode.TreeItem(GROUPS[node.group], count && row.open ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed);
      item.id = row.id;
      const kept = this.filter?.on ? this.rowsOf(node.group).length : count;
      item.description = !count ? undefined : kept === count ? String(count) : `${kept} of ${count}`;
      item.contextValue = `edgespace.group.${node.group}`;
      return item;
    }
    if (node.kind === "object") {
      const o = level.objects.find((x) => x.id === node.id);
      const item = new vscode.TreeItem(o?.name || node.id);
      item.id = `object:${node.id}`;
      const points = s.counts.objects[node.id];
      item.description = [o?.model ? path.basename(o.model) : "no model", o?.show, o?.motion?.kind].filter(Boolean).join(" · ");
      item.tooltip = [o?.name || node.id, `id ${node.id}`, o?.model ? s.resolve(o.model) : "No model", points ? `${points.count.toLocaleString("en-US")} points${points.capped ? " (the most one object gets)" : ""}` : ""].filter(Boolean).join("\n");
      item.iconPath = new vscode.ThemeIcon(o?.show === "solid" ? "symbol-method" : "symbol-color");
      item.contextValue = "edgespace.item.object";
      item.command = selectCommand({ kind: "object", id: node.id });
      return item;
    }
    if (node.kind === "marker") {
      const m = level.markers.find((x) => x.id === node.id);
      const kind = m?.kind ?? "waypoint";
      const item = new vscode.TreeItem(m?.name || MARKER_NAMES[kind]);
      item.id = `marker:${node.id}`;
      item.description = kind === "link" ? `Link to ${s.linkNames()[node.id] ?? "no target"}` : MARKER_NAMES[kind];
      item.tooltip = `${m?.name || MARKER_NAMES[kind]}\n${MARKER_NAMES[kind]}, id ${node.id}`;
      item.iconPath = new vscode.ThemeIcon(MARKER_ICONS[kind]);
      item.contextValue = "edgespace.item.marker";
      item.command = selectCommand({ kind: "marker", id: node.id });
      return item;
    }
    const z = level.zips.find((x) => x.id === node.id);
    const item = new vscode.TreeItem(z?.name || "Zip line");
    item.id = `zip:${node.id}`;
    item.description = z ? `${distanceText(zipLength(z))}${z.twoWay ? "" : ", one way"}` : undefined;
    item.tooltip = `${z?.name || "Zip line"}\nid ${node.id}`;
    item.iconPath = new vscode.ThemeIcon("arrow-both");
    item.contextValue = "edgespace.item.zip";
    item.command = selectCommand({ kind: "zip", id: node.id });
    return item;
  }
}

/** The GLB files in the models folder beside the level in front. */
export class ModelsView implements vscode.TreeDataProvider<ModelNode> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private watcher: vscode.FileSystemWatcher | undefined;
  private watched = "";
  /** The view's Filter, set once at activation. */
  filter?: ViewFilter;

  constructor(private readonly hub: Hub) {
    hub.onChange(() => this.refresh());
    hub.context.subscriptions.push({ dispose: () => this.watcher?.dispose() });
  }

  refresh(): void {
    const file = this.hub.active?.file;
    const dir = file ? modelsDir(file) : "";
    if (dir.toLowerCase() !== this.watched) {
      this.watched = dir.toLowerCase();
      this.watcher?.dispose();
      this.watcher = undefined;
      if (file) {
        // The folder may not be there yet: its parent is watched for it.
        const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(path.dirname(file)), "models/*"));
        const fire = () => this.changed.fire();
        w.onDidCreate(fire);
        w.onDidDelete(fire);
        this.watcher = w;
      }
    }
    this.changed.fire();
  }

  getChildren(node?: ModelNode): ModelNode[] {
    const file = this.hub.active?.file;
    if (node || !file) return [];
    const all = modelFiles(file);
    const kept = all.filter((model) => !this.filter || this.filter.keeps(filterPath(path.basename(model))));
    this.filter?.count(kept.length, all.length);
    return kept.map((model) => ({ kind: "modelFile", model }));
  }

  getTreeItem(node: ModelNode): vscode.TreeItem {
    const s = this.hub.active;
    const item = new vscode.TreeItem(path.basename(node.model));
    item.id = `modelFile:${node.model}`;
    const used = s?.level.objects.filter((o) => o.model === node.model).length ?? 0;
    item.description = used ? `placed ${used === 1 ? "once" : `${used} times`}` : undefined;
    item.tooltip = `${s ? s.resolve(node.model) : node.model}\nA click places it in the level, at the middle of the editor's view, on the ground.`;
    item.iconPath = new vscode.ThemeIcon("symbol-method");
    item.contextValue = "edgespace.modelFile";
    item.command = { command: "edgespace.models.place", title: "Place in the Level", arguments: [node] };
    return item;
  }
}
