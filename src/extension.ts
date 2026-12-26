// EDGEspace's extension: the level editor (a custom editor over `*.edgespace.json`), the side
// bar's views (Desk, Project, Library, Level, Models, Properties) and the commands that change the
// level in front. Design and phases: docs/design.md.
import { HeldRows } from "./filterText";
import { ViewFilter } from "./viewFilter";
import * as vscode from "vscode";
import * as path from "node:path";
import { DOCS_URL } from "./links";
import { EDITOR_VIEW_TYPE, LevelEditorProvider } from "./editor";
import { Hub, LevelSession } from "./session";
import { LevelNode, LevelView, ModelNode, ModelsView } from "./views";
import { PropertiesView } from "./properties";
import { DeskView, LibraryView, ProjectView } from "./storeViews";
import { registerStore } from "./storeCommands";
import { registerBake } from "./bakeCommand";
import { MARKER_KINDS, MARKER_NAMES, MarkerKind, Selection, itemName, patchItem } from "./model";
import { isLevelFile } from "./levelFiles";
import { savedInItem } from "./desk";

const MARKER_HINTS: Record<MarkerKind, string> = {
  arrival: "Where V appears",
  exit: "A spot where V may jack out",
  waypoint: "A named spot other tools can point at",
  link: "Takes V to an arrival in another level",
};

/** What a command was called on: a row of the Level view, a selection sent by a page, or the editor's selection. */
function selectionOf(arg: unknown, hub: Hub): Selection | undefined {
  const a = arg as { kind?: string; id?: string; part?: string } | undefined;
  if (a && typeof a === "object") {
    if ((a.kind === "object" || a.kind === "marker" || a.kind === "zip") && typeof a.id === "string") return { kind: a.kind, id: a.id };
    if (a.kind === "part" && typeof a.part === "string") return { kind: a.part as Selection["kind"], id: "" };
  }
  return hub.active?.selection;
}

const isItem = (sel: Selection | undefined): sel is Selection => !!sel && (sel.kind === "object" || sel.kind === "marker" || sel.kind === "zip");

export function activate(context: vscode.ExtensionContext): void {
  const hub = new Hub(context);
  const desk = new DeskView();
  const project = new ProjectView(hub);
  const library = new LibraryView();
  const level = new LevelView(hub);
  const models = new ModelsView(hub);

  const deskTree = vscode.window.createTreeView("edgespace.desk", { treeDataProvider: desk });
  const projectTree = vscode.window.createTreeView("edgespace.project", { treeDataProvider: project });
  project.view = projectTree;
  const libraryTree = vscode.window.createTreeView("edgespace.library", { treeDataProvider: library });
  const levelTree = vscode.window.createTreeView("edgespace.level", { treeDataProvider: level });
  const modelsTree = vscode.window.createTreeView("edgespace.models", { treeDataProvider: models });

  // Each browsing view's Filter: the funnel in its header, and Clear the Filter while it is on.
  // Models has none: it lists a few files, where a funnel is clutter (CLAUDE.md, the views' filters).
  const filters: [ViewFilter, { filter?: ViewFilter; rows?: HeldRows }, { message?: string }][] = [
    [new ViewFilter("desk", "levels", () => desk.refresh(), context.workspaceState), desk, deskTree],
    [new ViewFilter("project", "levels", () => project.refresh(), context.workspaceState), project, projectTree],
    [new ViewFilter("library", "levels", () => library.refresh(), context.workspaceState), library, libraryTree],
    [new ViewFilter("level", "rows", () => level.refresh(), context.workspaceState), level, levelTree],
  ];
  // What the modder opened or folded, kept by the views themselves (see their notes).
  context.subscriptions.push(
    projectTree.onDidExpandElement((e) => project.noteOpen(e.element, true)),
    projectTree.onDidCollapseElement((e) => project.noteOpen(e.element, false)),
    libraryTree.onDidExpandElement((e) => library.noteOpen(e.element, true)),
    libraryTree.onDidCollapseElement((e) => library.noteOpen(e.element, false)),
    levelTree.onDidExpandElement((e) => level.noteOpen(e.element, true)),
    levelTree.onDidCollapseElement((e) => level.noteOpen(e.element, false)),
  );
  for (const [filter, provider, tree] of filters) {
    filter.view = tree;
    provider.filter = filter;
    filter.onClear = () => provider.rows?.cleared();
    context.subscriptions.push(
      vscode.commands.registerCommand(`edgespace.${filter.id}.filter`, () => filter.ask()),
      // The same, with the funnel filled: in the header while the filter is on.
      vscode.commands.registerCommand(`edgespace.${filter.id}.filterChange`, () => filter.ask()),
      vscode.commands.registerCommand(`edgespace.${filter.id}.clearFilter`, () => filter.clear()),
    );
  }

  // A pick in the editor shows in the Level view too.
  let shown = "";
  hub.onChange(() => {
    const sel = hub.active?.selection;
    const key = sel ? `${sel.kind}:${sel.id}` : "";
    levelTree.description = hub.active?.level.name;
    if (key === shown) return;
    shown = key;
    if (!sel || !levelTree.visible) return;
    const node: LevelNode =
      sel.kind === "object" || sel.kind === "marker" || sel.kind === "zip" ? { kind: sel.kind, id: sel.id } : { kind: "part", part: sel.kind };
    if (!level.shows(node)) return;
    void levelTree.reveal(node, { select: true, focus: false }).then(undefined, () => {});
  });

  /** The level in front, or a message saying there is none. */
  const need = (): LevelSession | undefined => {
    if (!hub.active) void vscode.window.showInformationMessage("Open a level first: EDGEspace: New Level, or a level on the Desk.");
    return hub.active;
  };

  const register = (id: string, fn: (...args: any[]) => unknown) => context.subscriptions.push(vscode.commands.registerCommand(id, fn));
  const failed = (err: unknown): void => void vscode.window.showErrorMessage(`EDGEspace: ${err instanceof Error ? err.message : String(err)}`);

  // The books open their page in a tab of the editor's own browser (the owner's word, 2026-12-22,
  // passed on by EDGEweb); the system browser where there is none (an older VS Code, or EDGEkit in a
  // web browser). The tab has its own Open in External Browser.
  // Then VS Code's Simple Browser (EDGEhack's middle step, 2026-12-22), so an editor without the
  // integrated browser (an older VS Code, VSCodium) still opens the page in a tab.
  const openPage = async (url: string): Promise<void> => {
    for (const command of ["workbench.action.browser.open", "simpleBrowser.show"]) {
      try {
        await vscode.commands.executeCommand(command, url);
        return;
      } catch {
        // not in this editor: the next way
      }
    }
    await vscode.env.openExternal(vscode.Uri.parse(url));
  };
  register("edgespace.openDocs", () => openPage(DOCS_URL));
  // The book in the tool's top side bar header (viewContainer/title, in EDGEkit's copy only: tools/package-edgekit.mjs): the
  // tool's front page. EDGEspace has no wiki section yet, so its docs front page.
  register("edgespace.openWiki", () => openPage(DOCS_URL));

  registerStore(context, hub, desk, project, library);
  registerBake(context, project);

  register("edgespace.select", (selection: Selection) => hub.active?.select(selection, { focus: true }));

  /** Asks for GLB files and makes them the level's own, in its models folder. Answers their paths in the level. */
  const pickModels = async (s: LevelSession, title: string): Promise<string[]> => {
    if (!s.file) {
      void vscode.window.showInformationMessage("EDGEspace: save the level first. Its models are kept in a folder beside its file.");
      return [];
    }
    const picked = await vscode.window.showOpenDialog({ title, filters: { "GLB models": ["glb"] }, canSelectMany: true });
    const out: string[] = [];
    for (const uri of picked ?? []) {
      try {
        out.push(s.storedModel(uri.fsPath));
      } catch (e) {
        failed(e);
      }
    }
    models.refresh();
    return out;
  };

  // Add a Model: a GLB file, copied into the level's models folder, and placed in the level.
  register("edgespace.addModel", async () => {
    const s = need();
    if (!s) return;
    for (const model of await pickModels(s, "Add a model to the level")) await s.placeModel(model);
  });

  register("edgespace.models.addFile", async () => {
    const s = need();
    if (s) await pickModels(s, "Add a model file to the level's models folder");
  });

  register("edgespace.models.place", async (arg?: ModelNode) => {
    const s = need();
    if (!s || arg?.kind !== "modelFile") return;
    return s.placeModel(arg.model);
  });

  register("edgespace.models.reveal", (arg?: ModelNode) => {
    const s = hub.active;
    if (s && arg?.kind === "modelFile") return vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(path.resolve(s.resolve(arg.model))));
  });

  register("edgespace.models.refresh", () => models.refresh());

  register("edgespace.addMarker", async (kindGiven?: unknown) => {
    const s = need();
    if (!s) return;
    let kind = MARKER_KINDS.find((k) => k === kindGiven);
    if (!kind) {
      const pick = await vscode.window.showQuickPick(
        MARKER_KINDS.map((k) => ({ label: MARKER_NAMES[k], description: MARKER_HINTS[k], marker: k })),
        { title: "Add a marker", placeHolder: "The kind of marker. It lands at the middle of the editor's view, on the ground" },
      );
      kind = pick?.marker;
    }
    if (kind) return s.placeMarker(kind);
  });

  register("edgespace.addZip", () => need()?.placeZip());

  register("edgespace.rename", async (arg?: unknown) => {
    const s = need();
    const sel = selectionOf(arg, hub);
    if (!s || !isItem(sel)) return;
    const name = await vscode.window.showInputBox({ title: "Rename", prompt: "Its name. Its id stays as it is, so links and quests still find it.", value: itemName(s.level, sel) });
    if (name === undefined) return;
    await s.update((l) => patchItem(l, sel, { name: name.trim() }));
  });

  register("edgespace.duplicate", async (arg?: unknown) => {
    const s = need();
    const sel = selectionOf(arg, hub);
    if (s && isItem(sel)) await s.duplicate(sel);
  });

  register("edgespace.remove", async (arg?: unknown) => {
    const s = need();
    const sel = selectionOf(arg, hub);
    if (s && isItem(sel)) await s.remove(sel);
  });

  register("edgespace.frameAll", () => need()?.post({ type: "frameAll" }));

  context.subscriptions.push(
    deskTree, projectTree, libraryTree, levelTree, modelsTree,
    desk.watch(),
    library.watch(),
    // A save of a level on the Desk or in the Library raises its item's version, as the shared rules ask.
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.uri.scheme !== "file" || !isLevelFile(doc.uri.fsPath)) return;
      const session = [...hub.sessions].find((x) => x.document === doc);
      savedInItem(doc.uri.fsPath, session?.level.name);
      desk.refresh();
      library.refresh();
      project.refresh();
    }),
    vscode.window.registerCustomEditorProvider(EDITOR_VIEW_TYPE, new LevelEditorProvider(hub), {
      webviewOptions: { retainContextWhenHidden: true },
      supportsMultipleEditorsPerDocument: false,
    }),
    vscode.window.registerWebviewViewProvider("edgespace.properties", new PropertiesView(hub)),
  );
  void vscode.commands.executeCommand("setContext", "edgespace.hasLevel", false);
}

export function deactivate(): void {}
