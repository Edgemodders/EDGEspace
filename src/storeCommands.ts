// The commands of the Desk, the Project view and the Library: New Level, Open, Duplicate, Remove,
// Add to Project, Add to Library, Copy to the Desk, Reveal in File Explorer, Copy Path, Refresh.
// A level travels with its models folder wherever it is copied. Ported from EDGEhack's
// libraryCommands.ts and its Desk commands; the files' logic is in desk.ts, library.ts and
// projectFiles.ts.
import * as path from "node:path";
import * as vscode from "vscode";
import type { Hub } from "./session";
import { EDITOR_VIEW_TYPE } from "./editor";
import { DeskView, LibraryView, ProjectView, fileOfRow } from "./storeViews";
import { copyName, deskCopy, deskNameProblem, deskRoot, duplicateDeskLevel, newDeskLevel } from "./desk";
import { AddSource, addToLibrary, itemById, libraryFolders, noteLevel, noteOfLevel, readLibraryRoot, safeFolder, suggestedLibraryRoot, writeLibraryRoot } from "./library";
import { addToProject, projectLevelFolder, projectName, projectPlace } from "./projectFiles";
import { fileIdOf, isInside, readLevelFile } from "./levelFiles";
import { readRecord, removeBake } from "./bake/install";

const LastFolder = "edgespace.library.lastFolder";

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));
const openWith = (file: string) => vscode.commands.executeCommand("vscode.openWith", vscode.Uri.file(file), EDITOR_VIEW_TYPE);

/** Where the Library is, asking the first time, as the shared rules say the first tool to need it does. */
async function libraryRoot(): Promise<string | undefined> {
  const known = readLibraryRoot();
  if (known) return known;
  const suggested = suggestedLibraryRoot();
  const choice = await vscode.window.showQuickPick(
    [
      { label: suggested, description: "Suggested" },
      { label: "$(folder-opened) Choose a Folder...", choose: true },
    ],
    { title: "Where should the EDGE Library go?", placeHolder: "One folder that every EDGE tool shares, for work you keep. It can move later." },
  );
  if (!choice) return undefined;
  let root = choice.label;
  if ("choose" in choice) {
    const picked = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: "Use for the EDGE Library", title: "Where should the EDGE Library go?" });
    if (!picked?.[0]) return undefined;
    root = picked[0].fsPath;
  }
  return writeLibraryRoot(root);
}

interface FolderItem extends vscode.QuickPickItem {
  folder?: string;
  action?: "new";
}

/** Picks a Library folder, offering the last one first, and New Folder... (the folders are the modder's). */
function pickFolder(context: vscode.ExtensionContext, root: string, name: string): Promise<string | undefined> {
  const last = context.globalState.get<string>(LastFolder);
  const folders = libraryFolders(root);
  const order = ["", ...folders].sort((a, b) => Number(b === last) - Number(a === last));
  const qp = vscode.window.createQuickPick<FolderItem>();
  qp.title = `Add to Library: ${name}: which folder?`;
  qp.placeholder = "Pick a folder in the Library for it, or make one with New Folder...";
  qp.items = [
    ...order.map((folder): FolderItem => ({ label: folder ? `$(folder) ${folder}` : "$(root-folder) The Library's top folder", description: folder === last ? "Last used" : folder ? undefined : "no folder of its own", folder })),
    { label: "$(new-folder) New Folder...", action: "new", alwaysShow: true },
  ];
  // Only the folder last used is picked out: the first time, no row is, so nothing is taken by a stray Enter.
  const first = last === undefined ? undefined : qp.items.find((i) => i.folder === last);
  if (first) qp.activeItems = [first];
  // The picker opens where the Library's place question was, at once: the click or Enter that
  // answered that question must not answer this one.
  const shownAt = Date.now();
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: string | undefined): void => {
      done = true;
      resolve(r);
      qp.dispose();
    };
    qp.onDidAccept(async () => {
      if (Date.now() - shownAt < 500) return;
      const item = qp.activeItems[0];
      if (!item) return;
      if (item.action === "new") {
        done = true;
        qp.hide();
        const typed = await vscode.window.showInputBox({
          title: "New Library folder",
          prompt: `Under ${root}. Use / for folders inside folders, as in Levels/Vaults.`,
          validateInput: (v) => {
            try {
              return safeFolder(v) ? undefined : "Type a folder name.";
            } catch (e) {
              return message(e);
            }
          },
        });
        finish(typed === undefined ? undefined : safeFolder(typed));
      } else finish(item.folder ?? "");
    });
    qp.onDidHide(() => {
      if (!done) finish(undefined);
    });
    qp.show();
  });
}

/** Saves the level's document when it is open with changes, so the copy is the level as the modder sees it. */
export async function saveIfOpen(file: string): Promise<void> {
  const open = vscode.workspace.textDocuments.find((d) => d.uri.scheme === "file" && path.resolve(d.uri.fsPath).toLowerCase() === path.resolve(file).toLowerCase());
  if (open?.isDirty) await open.save();
}

/** Closes the tabs of files inside a folder, before the folder goes. */
async function closeTabsIn(folder: string): Promise<void> {
  for (const tab of vscode.window.tabGroups.all.flatMap((g) => g.tabs)) {
    const uri = (tab.input as { uri?: vscode.Uri } | undefined)?.uri;
    if (uri?.scheme === "file" && isInside(uri.fsPath, folder)) await vscode.window.tabGroups.close(tab);
  }
}

export function registerStore(context: vscode.ExtensionContext, hub: Hub, desk: DeskView, project: ProjectView, library: LibraryView): void {
  const failed = (err: unknown): void => void vscode.window.showErrorMessage(`EDGEspace: ${message(err)}`);
  const changed = (): void => {
    desk.refresh();
    project.refresh();
    library.refresh();
  };
  const register = (id: string, fn: (...args: any[]) => unknown) =>
    context.subscriptions.push(
      vscode.commands.registerCommand(id, async (...args: unknown[]) => {
        try {
          return await fn(...args);
        } catch (err) {
          failed(err);
          return undefined;
        }
      }),
    );

  /** The level file a row of the Desk or the Project view stands for, with what Add to Library needs. */
  function sourceOf(arg: unknown): { source: AddSource; projectDir?: string } | undefined {
    const onDesk = DeskView.itemOf(arg);
    if (onDesk) return { source: { file: onDesk.file, assetId: onDesk.asset.id, name: onDesk.level?.name ?? onDesk.asset.name } };
    const entry = ProjectView.levelOf(arg);
    const dir = project.where();
    if (!entry || !dir || !isInside(entry.file, dir)) return undefined;
    return { source: { file: entry.file, assetId: noteOfLevel(dir, entry.file)?.id }, projectDir: dir };
  }

  /** Copies a level into the open project, asking before it replaces one. Answers the project's file. */
  async function intoProject(file: string, name: string, confirmed: boolean): Promise<string | undefined> {
    const dir = project.where();
    if (!dir) {
      void vscode.window.showWarningMessage("EDGEspace: open a WolvenKit project first (a folder with a .cpmodproj file, or a project in REDcode), then Add to Project again.");
      return undefined;
    }
    await saveIfOpen(file);
    const place = projectPlace(dir, file);
    if (place.replaces && !confirmed) {
      const choice = await vscode.window.showWarningMessage(
        `${projectName(dir)} already has a level named ${fileIdOf(file)}. Replace it with this one?`,
        { modal: true, detail: "The project's copy and its models folder are replaced. Changes made to it in the project are lost." },
        "Replace",
      );
      if (choice !== "Replace") return undefined;
    }
    const r = addToProject(dir, file, { replace: true });
    changed();
    if (!r.added) {
      void vscode.window.showInformationMessage(`EDGEspace: ${name} is already in ${projectName(dir)}.`);
      return r.file;
    }
    void vscode.window.showInformationMessage(`${name} is in ${projectName(dir)}, with its models: ${path.relative(dir, r.file).split(path.sep).join("/")}. It is a copy of the level's file. Bake Level on its row there makes its game files.`, "Open").then((c) => {
      if (c === "Open") void openWith(r.file);
    });
    return r.file;
  }

  // name: for scripts, to skip the question.
  register("edgespace.newLevel", async (name?: unknown) => {
    const root = deskRoot();
    const typed =
      typeof name === "string"
        ? name
        : await vscode.window.showInputBox({
            title: "New level",
            prompt: "The level's name. It starts on the Desk; Add to Project copies it into a project later.",
            value: "New Level",
            validateInput: (v) => deskNameProblem(root, v),
          });
    if (!typed?.trim()) return undefined;
    const item = newDeskLevel(root, typed);
    // Written where an old level's folder was, the new level must not open in the old one's kept view.
    await hub.forgetView(item.file);
    desk.refresh();
    await openWith(item.file);
    return item.file;
  });

  register("edgespace.openLevel", async (arg?: unknown) => {
    let file = fileOfRow(arg);
    if (!file) {
      const picked = await vscode.window.showOpenDialog({ title: "Open a level", filters: { "EDGEspace level": ["json"] }, canSelectMany: false });
      if (!picked?.length) return;
      file = picked[0].fsPath;
    }
    return openWith(file);
  });

  // Open, on a row of the Desk, the Project view or the Library.
  register("edgespace.openItem", (arg?: unknown) => {
    const file = fileOfRow(arg);
    if (file) return openWith(file);
  });

  register("edgespace.desk.duplicate", async (arg?: unknown, nameGiven?: unknown) => {
    const item = DeskView.itemOf(arg);
    if (!item?.level) return undefined;
    await saveIfOpen(item.file);
    const root = deskRoot();
    const name =
      typeof nameGiven === "string"
        ? nameGiven
        : await vscode.window.showInputBox({ title: `Duplicate ${item.level.name}`, prompt: "The copy's name", value: copyName(root, item.level.name), validateInput: (v) => deskNameProblem(root, v) });
    if (!name?.trim()) return undefined;
    const copy = duplicateDeskLevel(root, DeskView.itemOf(item.file) ?? item, name);
    desk.refresh();
    await openWith(copy.file);
    return copy.file;
  });

  // To the Recycle Bin, not deleted for good, after asking.
  register("edgespace.desk.remove", async (arg?: unknown, confirmed?: unknown) => {
    const item = DeskView.itemOf(arg);
    if (!item) return false;
    const name = item.level?.name ?? item.asset.name;
    if (confirmed !== true) {
      const choice = await vscode.window.showWarningMessage(`Move ${name} off the Desk, to the Recycle Bin?`, { modal: true, detail: "The level and its models folder go. Copies in a project or the Library stay." }, "Move to Recycle Bin");
      if (choice !== "Move to Recycle Bin") return false;
    }
    await closeTabsIn(item.folder);
    await vscode.workspace.fs.delete(vscode.Uri.file(item.folder), { recursive: true, useTrash: true });
    changed();
    return true;
  });

  register("edgespace.desk.addToProject", async (arg?: unknown, confirmed?: unknown) => {
    const item = DeskView.itemOf(arg);
    if (!item) return undefined;
    return intoProject(item.file, item.level?.name ?? item.asset.name, confirmed === true);
  });

  register("edgespace.desk.refresh", () => desk.refresh());

  // folder and confirmed are for scripts: a folder skips the picker, confirmed the question.
  register("edgespace.library.add", async (arg?: unknown, folderGiven?: unknown, confirmed?: unknown) => {
    const from = sourceOf(arg);
    if (!from) return undefined;
    await saveIfOpen(from.source.file);
    const { level, error } = readLevelFile(from.source.file);
    if (!level) throw new Error(`This level cannot be read: ${error}`);
    const root = await libraryRoot();
    if (!root) return undefined;
    const name = from.source.name ?? level.name;
    const existing = from.source.assetId ? itemById(root, from.source.assetId) : undefined;
    let folder = "";
    if (existing && confirmed !== true) {
      const choice = await vscode.window.showWarningMessage(
        `The EDGE Library already has ${existing.asset.name} (version ${existing.asset.version}, in ${existing.place || "its root"}). Replace it with this one?`,
        { modal: true, detail: "It stays where it is, with its version raised. What was changed in the Library's copy since is lost." },
        "Replace",
      );
      if (choice !== "Replace") return undefined;
    } else if (!existing) {
      const picked = typeof folderGiven === "string" ? safeFolder(folderGiven) : await pickFolder(context, root, name);
      if (picked === undefined) return undefined;
      folder = picked;
      await context.globalState.update(LastFolder, folder);
    }
    const { item } = addToLibrary(root, folder, { ...from.source, name }, { replace: !!existing });
    // A project's level is now that item's: the came-from note says so.
    if (from.projectDir) noteLevel(from.projectDir, from.source.file, item, root);
    changed();
    void vscode.window.showInformationMessage(`${item.asset.name} is in the EDGE Library${item.place ? `, in ${item.place}` : ""}${existing ? `, version ${item.asset.version}` : ""}, with its models.`, "Reveal").then((c) => {
      if (c === "Reveal") void vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(item.file));
    });
    return item.file;
  });

  register("edgespace.library.addToProject", async (arg?: unknown, confirmed?: unknown) => {
    const item = LibraryView.itemOf(arg);
    const root = readLibraryRoot();
    if (!item || !root) return undefined;
    const file = await intoProject(item.file, item.asset.name, confirmed === true);
    const dir = project.where();
    if (file && dir && isInside(file, dir)) noteLevel(dir, file, item, root);
    return file;
  });

  register("edgespace.library.copyToDesk", async (arg?: unknown, confirmed?: unknown) => {
    const lib = LibraryView.itemOf(arg);
    const entry = lib ? undefined : ProjectView.levelOf(arg);
    const file = lib?.file ?? entry?.file;
    if (!file) return undefined;
    await saveIfOpen(file);
    const { level, error } = readLevelFile(file);
    if (!level) throw new Error(`This level cannot be read: ${error}`);
    const from = { file, asset: lib?.asset };
    const name = lib?.asset.name ?? level.name;
    let r = deskCopy(deskRoot(), from, fileIdOf(file));
    if (r.exists) {
      if (confirmed !== true) {
        const choice = await vscode.window.showWarningMessage(`The Desk already has ${r.exists.level?.name ?? name}. Replace it with this one?`, { modal: true, detail: "Changes made to it on the Desk are lost." }, "Replace");
        if (choice !== "Replace") return undefined;
      }
      await closeTabsIn(r.exists.folder);
      r = deskCopy(deskRoot(), from, fileIdOf(file), { replace: true });
    }
    desk.refresh();
    if (r.item) await openWith(r.item.file);
    return r.item?.file;
  });

  register("edgespace.library.remove", async (arg?: unknown, confirmed?: unknown) => {
    const item = LibraryView.itemOf(arg);
    if (!item) return false;
    if (confirmed !== true) {
      const choice = await vscode.window.showWarningMessage(`Move ${item.asset.name} out of the EDGE Library, to the Recycle Bin?`, { modal: true, detail: "Projects that took it keep their copy." }, "Move to Recycle Bin");
      if (choice !== "Move to Recycle Bin") return false;
    }
    await closeTabsIn(item.folder);
    await vscode.workspace.fs.delete(vscode.Uri.file(item.folder), { recursive: true, useTrash: true });
    changed();
    return true;
  });

  register("edgespace.library.refresh", () => changed());

  register("edgespace.project.remove", async (arg?: unknown, confirmed?: unknown) => {
    const entry = ProjectView.levelOf(arg);
    const dir = project.where();
    if (!entry || !dir || !isInside(entry.file, dir)) return false;
    const { target, folder } = projectLevelFolder(dir, entry.file);
    const name = readLevelFile(entry.file).level?.name ?? path.basename(entry.file);
    const baked = readRecord(entry.file) ? " The game files of its bake are deleted: they can be baked again." : "";
    if (confirmed !== true) {
      const choice = await vscode.window.showWarningMessage(
        `Move ${name} out of ${projectName(dir)}, to the Recycle Bin?`,
        { modal: true, detail: (folder ? "The level's folder goes, with its models. Copies on the Desk or in the Library stay." : "The level's file goes. The models folder beside it stays: other levels there may use it.") + baked },
        "Move to Recycle Bin",
      );
      if (choice !== "Move to Recycle Bin") return false;
    }
    await closeTabsIn(target);
    removeBake(dir, entry.file);
    await vscode.workspace.fs.delete(vscode.Uri.file(target), { recursive: folder, useTrash: true });
    changed();
    return true;
  });

  register("edgespace.project.refresh", () => project.refresh());

  register("edgespace.revealFile", (arg?: unknown) => {
    const file = fileOfRow(arg) ?? hub.active?.file;
    if (file) return vscode.commands.executeCommand("revealFileInOS", vscode.Uri.file(file));
  });

  register("edgespace.copyPath", (arg?: unknown) => {
    const file = fileOfRow(arg) ?? hub.active?.file;
    // The project's folder may come with a small drive letter; Windows shows it large.
    if (file) return vscode.env.clipboard.writeText(file.replace(/^[a-z](?=:)/, (c) => c.toUpperCase()));
  });
}
